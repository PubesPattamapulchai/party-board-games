import {
  firebaseAuth,
  firebaseDatabase,
  get,
  onDisconnect,
  onValue,
  ref,
  runTransaction,
  set,
  signInAnonymously,
  update,
  type Unsubscribe,
  type User,
} from '../../lib/firebase';
import { GAME_PLAYER_LIMITS } from '../config/gameLimits';
import type {
  GameRoom,
  GameType,
  InsiderLobbyState,
  InsiderPrivateState,
  InsiderResultState,
  InsiderRevealState,
  InsiderRoom,
  InsiderState,
  InsiderVote,
  InsiderVotingState,
  Player,
  PlayerId,
  RoomCode,
  SpyfallAccusationState,
  SpyfallGuess,
  SpyfallHostSecret,
  SpyfallPlayingState,
  SpyfallPrivateState,
  SpyfallResultState,
  SpyfallRoom,
  SpyfallState,
  SpyfallVote,
  WerewolfAction,
  WerewolfConfirmChoice,
  WerewolfFirstBallot,
  WerewolfNightActionStep,
  WerewolfNightResolution,
  WerewolfPlayer,
  WerewolfPrivateState,
  WerewolfRoom,
  WerewolfTeamMessage,
  WerewolfTeamSignal,
} from '../types/room';
import {
  assignWerewolfRoles,
  buildWerewolfNightSequence,
  checkWerewolfWin,
  processWerewolfNightStep,
  resolveWerewolfExecution,
  resolveWerewolfNight,
  tallyWerewolfConfirmations,
  tallyWerewolfNominations,
  transitionWerewolfPhase,
} from '../../games/werewolf/logic';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '../utils/roomCode';
import { getServerNow } from './serverClockService';

const MAX_ROOM_CODE_ATTEMPTS = 24;
const DEFAULT_SPYFALL_DURATION_SECONDS = 8 * 60;

type ActiveSpyfallState = Exclude<SpyfallState, { status: 'lobby' }>;
type ActiveInsiderState = Exclude<InsiderState, InsiderLobbyState>;

export type CreateRoomOptions =
  | {
      gameType: 'spyfall';
      hostName: string;
      durationSeconds?: number;
    }
  | {
      gameType: 'insider';
      hostName: string;
    }
  | {
      gameType: 'werewolf';
      hostName: string;
    };

export type StartGameOptions =
  | {
      gameType: 'spyfall';
      state: ActiveSpyfallState;
      privateState: Record<PlayerId, SpyfallPrivateState>;
      hostSecret: SpyfallHostSecret;
    }
  | {
      gameType: 'insider';
      state: ActiveInsiderState;
      privateState: Record<PlayerId, InsiderPrivateState>;
    };

export type EndGameState = SpyfallResultState | InsiderLobbyState;

export type RoomSubscriber = (room: GameRoom | null) => void;
export type RoomSubscriptionErrorHandler = (error: Error) => void;

function roomPath(roomCode: RoomCode, childPath?: string): string {
  const code = normalizeAndValidateRoomCode(roomCode);
  return `rooms/${code}${childPath ? `/${childPath}` : ''}`;
}

function normalizeAndValidateRoomCode(roomCode: string): RoomCode {
  const code = normalizeRoomCode(roomCode);

  if (!isValidRoomCode(code)) {
    throw new Error('Room code must contain exactly four unambiguous characters');
  }

  return code;
}

function normalizeName(name: string): string {
  const normalized = name.trim();

  if (normalized.length === 0) {
    throw new Error('Player name is required');
  }

  if (normalized.length > 40) {
    throw new Error('Player name must not exceed 40 characters');
  }

  return normalized;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isGameType(value: unknown): value is GameType {
  return value === 'spyfall' || value === 'insider' || value === 'werewolf';
}

function parseRoom(roomCode: RoomCode, value: unknown): GameRoom {
  if (!isRecord(value)) {
    throw new Error(`Room ${roomCode} has an invalid data shape`);
  }

  const { gameType, hostUid, createdAt, players, state, private: privateState } = value;

  if (
    !isGameType(gameType) ||
    typeof hostUid !== 'string' ||
    typeof createdAt !== 'number' ||
    !isRecord(players) ||
    !isRecord(state) ||
    (privateState !== undefined && !isRecord(privateState))
  ) {
    throw new Error(`Room ${roomCode} is missing required fields`);
  }

  const candidate: unknown = {
    ...value,
    code: roomCode,
    gameType,
    private: isRecord(privateState) ? privateState : {},
  };

  switch (gameType) {
    case 'spyfall':
      return candidate as SpyfallRoom;
    case 'insider':
      return candidate as InsiderRoom;
    case 'werewolf':
      return candidate as WerewolfRoom;
  }
}

function serializeRoom(room: GameRoom): Record<string, unknown> {
  const storedRoom: Record<string, unknown> = { ...room };
  delete storedRoom.code;
  return storedRoom;
}

async function ensureAnonymousUser(): Promise<User> {
  if (firebaseAuth.currentUser) {
    return firebaseAuth.currentUser;
  }

  return (await signInAnonymously(firebaseAuth)).user;
}

function createHostPlayer(
  hostName: string,
  createdAt: number,
  gameType: GameType,
): Player | WerewolfPlayer {
  const player: Player = {
    name: normalizeName(hostName),
    isHost: true,
    connected: true,
    joinedAt: createdAt,
    assigned: false,
  };

  return gameType === 'werewolf'
    ? { ...player, life: 'alive', alive: true, revealed: false }
    : player;
}

function createInitialRoom(
  code: RoomCode,
  hostUid: PlayerId,
  createdAt: number,
  options: CreateRoomOptions,
): GameRoom {
  const host = createHostPlayer(options.hostName, createdAt, options.gameType);

  switch (options.gameType) {
    case 'spyfall': {
      const durationSeconds = options.durationSeconds ?? DEFAULT_SPYFALL_DURATION_SECONDS;

      if (!Number.isSafeInteger(durationSeconds) || durationSeconds <= 0) {
        throw new Error('Spyfall duration must be a positive whole number of seconds');
      }

      return {
        code,
        gameType: 'spyfall',
        hostUid,
        createdAt,
        players: { [hostUid]: host },
        state: { status: 'lobby', roundNumber: 0, durationSeconds },
        private: {},
      };
    }
    case 'insider':
      return {
        code,
        gameType: 'insider',
        hostUid,
        createdAt,
        players: { [hostUid]: host },
        state: { status: 'lobby', roundNumber: 0 },
        private: {},
      };
    case 'werewolf':
      return {
        code,
        gameType: 'werewolf',
        hostUid,
        createdAt,
        players: { [hostUid]: host as WerewolfPlayer },
        state: { status: 'lobby', phase: 'lobby', night: 1 },
        private: {},
      };
  }
}

async function readCompleteRoom(roomCode: RoomCode): Promise<GameRoom | null> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const snapshot = await get(ref(firebaseDatabase, roomPath(code)));

  if (!snapshot.exists()) {
    return null;
  }

  const value: unknown = snapshot.val();
  return parseRoom(code, value);
}

async function readSpyfallRoomForPlayer(
  roomCode: RoomCode,
  playerId: PlayerId,
): Promise<SpyfallRoom | null> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const [gameType, hostUid, createdAt, players, state, ownPrivate, spyGuess] = await Promise.all([
    get(ref(firebaseDatabase, roomPath(code, 'gameType'))),
    get(ref(firebaseDatabase, roomPath(code, 'hostUid'))),
    get(ref(firebaseDatabase, roomPath(code, 'createdAt'))),
    get(ref(firebaseDatabase, roomPath(code, 'players'))),
    get(ref(firebaseDatabase, roomPath(code, 'state'))),
    get(ref(firebaseDatabase, roomPath(code, `private/${playerId}`))),
    get(ref(firebaseDatabase, roomPath(code, 'spyGuess'))),
  ]);
  if (!hostUid.exists()) return null;
  const candidate: Record<string, unknown> = {
    gameType: gameType.val(), hostUid: hostUid.val(), createdAt: createdAt.val(),
    players: players.val(), state: state.val(), spyGuess: spyGuess.val(),
    private: isRecord(ownPrivate.val()) ? { [playerId]: ownPrivate.val() } : {},
  };
  if (hostUid.val() === playerId) {
    const [hostSecret, spyVotes] = await Promise.all([
      get(ref(firebaseDatabase, roomPath(code, 'hostSecret'))),
      get(ref(firebaseDatabase, roomPath(code, 'spyVotes'))),
    ]);
    candidate.hostSecret = hostSecret.val();
    candidate.spyVotes = spyVotes.val();
  }
  const room = parseRoom(code, candidate);
  if (room.gameType !== 'spyfall') throw new Error(`Room ${code} is not a Spyfall room`);
  return room;
}

async function readInsiderRoomForPlayer(
  roomCode: RoomCode,
  playerId: PlayerId,
): Promise<InsiderRoom | null> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const [gameTypeSnapshot, hostSnapshot, createdSnapshot, playersSnapshot, stateSnapshot, privateSnapshot, receiptsSnapshot] =
    await Promise.all([
      get(ref(firebaseDatabase, roomPath(code, 'gameType'))),
      get(ref(firebaseDatabase, roomPath(code, 'hostUid'))),
      get(ref(firebaseDatabase, roomPath(code, 'createdAt'))),
      get(ref(firebaseDatabase, roomPath(code, 'players'))),
      get(ref(firebaseDatabase, roomPath(code, 'state'))),
      get(ref(firebaseDatabase, roomPath(code, `private/${playerId}`))),
      get(ref(firebaseDatabase, roomPath(code, 'insiderVoteReceipts'))),
    ]);

  if (!hostSnapshot.exists()) {
    return null;
  }

  const ownPrivate: unknown = privateSnapshot.val();
  const receipts: unknown = receiptsSnapshot.val();
  const value: Record<string, unknown> = {
    gameType: gameTypeSnapshot.val(),
    hostUid: hostSnapshot.val(),
    createdAt: createdSnapshot.val(),
    players: playersSnapshot.val(),
    state: stateSnapshot.val(),
    private: isRecord(ownPrivate) ? { [playerId]: ownPrivate } : {},
  };

  if (isRecord(receipts)) {
    value.insiderVoteReceipts = receipts;
  }

  const room = parseRoom(code, value);
  if (room.gameType !== 'insider') {
    throw new Error(`Room ${code} is not an Insider room`);
  }
  return room;
}

async function readWerewolfRoomForPlayer(
  roomCode: RoomCode,
  playerId: PlayerId,
): Promise<WerewolfRoom | null> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const snapshots = await Promise.all([
    get(ref(firebaseDatabase, roomPath(code, 'gameType'))),
    get(ref(firebaseDatabase, roomPath(code, 'hostUid'))),
    get(ref(firebaseDatabase, roomPath(code, 'createdAt'))),
    get(ref(firebaseDatabase, roomPath(code, 'players'))),
    get(ref(firebaseDatabase, roomPath(code, 'state'))),
    get(ref(firebaseDatabase, roomPath(code, `private/${playerId}`))),
  ]);
  if (!snapshots[1].exists()) return null;
  const ownPrivate: unknown = snapshots[5].val();
  const candidate: Record<string, unknown> = {
    gameType: snapshots[0].val(),
    hostUid: snapshots[1].val(),
    createdAt: snapshots[2].val(),
    players: snapshots[3].val(),
    state: snapshots[4].val(),
    private: isRecord(ownPrivate) ? { [playerId]: ownPrivate } : {},
  };
  if (snapshots[1].val() === playerId) {
    const [voteReceiptsSnapshot, confirmReceiptsSnapshot] = await Promise.all([
      get(ref(firebaseDatabase, roomPath(code, 'voteReceipts'))),
      get(ref(firebaseDatabase, roomPath(code, 'confirmReceipts'))),
    ]);
    const voteReceipts: unknown = voteReceiptsSnapshot.val();
    const confirmReceipts: unknown = confirmReceiptsSnapshot.val();
    if (isRecord(voteReceipts)) candidate.voteReceipts = voteReceipts;
    if (isRecord(confirmReceipts)) candidate.confirmReceipts = confirmReceipts;
  }
  const room = parseRoom(code, candidate);
  if (room.gameType !== 'werewolf') throw new Error(`Room ${code} is not a Werewolf room`);
  return room;
}

async function readRoomForPlayer(roomCode: RoomCode, playerId: PlayerId): Promise<GameRoom | null> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const gameTypeSnapshot = await get(ref(firebaseDatabase, roomPath(code, 'gameType')));
  if (!gameTypeSnapshot.exists()) {
    return null;
  }
  if (gameTypeSnapshot.val() === 'spyfall') return readSpyfallRoomForPlayer(code, playerId);
  if (gameTypeSnapshot.val() === 'insider') return readInsiderRoomForPlayer(code, playerId);
  if (gameTypeSnapshot.val() === 'werewolf') return readWerewolfRoomForPlayer(code, playerId);
  return readCompleteRoom(code);
}

async function requireHost(roomCode: RoomCode): Promise<GameRoom> {
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(roomCode, user.uid);

  if (!room) {
    throw new Error('Room does not exist');
  }

  if (room.hostUid !== user.uid) {
    throw new Error('Only the room host can perform this operation');
  }

  return room;
}

async function requireCompleteWerewolfHost(roomCode: RoomCode): Promise<WerewolfRoom> {
  const user = await ensureAnonymousUser();
  const room = await readCompleteRoom(roomCode);
  if (!room) throw new Error('Room does not exist');
  if (room.gameType !== 'werewolf') throw new Error('Room is not a Werewolf room');
  if (room.hostUid !== user.uid) throw new Error('Only the room host can perform this operation');
  return room;
}

function secureRandom(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return (values[0] ?? 0) / 0x1_0000_0000;
}

export async function createRoom(options: CreateRoomOptions): Promise<GameRoom> {
  const user = await ensureAnonymousUser();
  const createdAt = Date.now();

  for (let attempt = 0; attempt < MAX_ROOM_CODE_ATTEMPTS; attempt += 1) {
    const code = generateRoomCode();
    const room = createInitialRoom(code, user.uid, createdAt, options);

    try {
      // A transaction must be allowed to read the room first.  New rooms have no
      // host yet, so our privacy-preserving rules rightly deny that read.  A plain
      // write only needs the creation rule, which verifies the host UID and game.
      await set(ref(firebaseDatabase, roomPath(code)), serializeRoom(room));
      await onDisconnect(
        ref(firebaseDatabase, roomPath(code, `players/${user.uid}/connected`)),
      ).set(false);
      return room;
    } catch (error: unknown) {
      // A code collision is denied by the rules because another host owns that
      // room. Try another generated code, but preserve the final useful error.
      if (attempt === MAX_ROOM_CODE_ATTEMPTS - 1) {
        throw error;
      }
    }
  }

  throw new Error('Unable to reserve a unique room code');
}

export async function joinRoom(roomCode: RoomCode, playerName: string): Promise<GameRoom> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(code, user.uid);

  if (!room) {
    throw new Error('Room does not exist');
  }

  const playerLimit = GAME_PLAYER_LIMITS[room.gameType];
  if (!room.players[user.uid] && Object.keys(room.players).length >= playerLimit.maximum) {
    throw new Error(`This room supports at most ${String(playerLimit.maximum)} players`);
  }

  const currentPlayer = room.players[user.uid];
  const rosterIsLocked = room.state.status !== 'lobby' && room.state.status !== 'result';

  if (!currentPlayer && rosterIsLocked) {
    throw new Error('New players cannot join after the game has started');
  }

  const basePlayer: Player = {
    name: normalizeName(playerName),
    isHost: user.uid === room.hostUid,
    connected: true,
    joinedAt: currentPlayer?.joinedAt ?? Date.now(),
    assigned: currentPlayer?.assigned ?? false,
  };
  const player: Player | WerewolfPlayer =
    room.gameType === 'werewolf'
      ? {
          ...basePlayer,
          life: currentPlayer?.alive === false ? 'dead' : 'alive',
          alive: currentPlayer?.alive ?? true,
          revealed: false,
          ...(currentPlayer?.eliminatedBy
            ? { eliminatedBy: currentPlayer.eliminatedBy }
            : {}),
          ...(currentPlayer?.eliminatedAt ? { eliminatedAt: currentPlayer.eliminatedAt } : {}),
        }
      : basePlayer;
  const playerReference = ref(firebaseDatabase, roomPath(code, `players/${user.uid}`));

  await update(playerReference, player);
  await onDisconnect(
    ref(firebaseDatabase, roomPath(code, `players/${user.uid}/connected`)),
  ).set(false);

  const refreshedRoom = await readRoomForPlayer(code, user.uid);

  if (!refreshedRoom) {
    throw new Error('Room disappeared while joining');
  }

  return refreshedRoom;
}

export async function leaveRoom(roomCode: RoomCode, playerId?: PlayerId): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const uid = playerId ?? user.uid;

  if (uid !== user.uid) {
    const room = await requireHost(code);
    if (room.hostUid !== user.uid) {
      throw new Error('Only the host can disconnect another player');
    }
  }

  const connectedReference = ref(firebaseDatabase, roomPath(code, `players/${uid}/connected`));
  await onDisconnect(connectedReference).cancel();
  await set(connectedReference, false);
}

export async function startGame(
  roomCode: RoomCode,
  options: StartGameOptions,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireHost(code);

  if (room.gameType !== options.gameType) {
    throw new Error(`Cannot start ${options.gameType} in a ${room.gameType} room`);
  }

  const updates: Record<string, unknown> = {
    state: options.state,
    private: options.privateState,
  };

  for (const playerId of Object.keys(room.players)) {
    updates[`players/${playerId}/assigned`] = true;
  }

  if (options.gameType === 'spyfall') {
    updates.hostSecret = options.hostSecret;
    updates.spyVotes = null;
    updates.spyGuess = null;
  }


  if (options.gameType === 'insider') {
    updates.insiderVotes = null;
    updates.insiderVoteReceipts = null;
  }

  await update(ref(firebaseDatabase, roomPath(code)), updates);
}

export async function endGame(roomCode: RoomCode, state: EndGameState): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireHost(code);

  const validEndState =
    (room.gameType === 'spyfall' && state.status === 'result') ||
    (room.gameType === 'insider' && state.status === 'lobby');

  if (!validEndState) {
    throw new Error(`End state does not match room game type: ${room.gameType}`);
  }

  await update(ref(firebaseDatabase, roomPath(code)), { state });
}

export async function beginSpyfallAccusation(
  roomCode: RoomCode,
  state: SpyfallAccusationState,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireHost(code);

  if (room.gameType !== 'spyfall') {
    throw new Error('Cannot begin a Spyfall accusation in another game type');
  }

  if (room.state.status !== 'playing' || room.state.roundId !== state.roundId) {
    throw new Error('The Spyfall round changed before the accusation began');
  }

  if (!room.players[state.suspectUid]) {
    throw new Error('The accused player is not in this room');
  }

  await update(ref(firebaseDatabase, roomPath(code)), {
    state,
    spyVotes: null,
  });
}

export async function resumeSpyfallPlaying(
  roomCode: RoomCode,
  accusationId: string,
  state: SpyfallPlayingState,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireHost(code);

  if (room.gameType !== 'spyfall') {
    throw new Error('Cannot resume Spyfall in another game type');
  }

  if (
    room.state.status !== 'accusation' ||
    room.state.accusationId !== accusationId ||
    room.state.roundId !== state.roundId
  ) {
    throw new Error('The Spyfall accusation changed before it was closed');
  }

  await update(ref(firebaseDatabase, roomPath(code)), {
    state,
    spyVotes: null,
  });
}

export async function finishSpyfallRound(
  roomCode: RoomCode,
  roundId: string,
  state: SpyfallResultState,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireHost(code);

  if (room.gameType !== 'spyfall') {
    throw new Error('Cannot finish Spyfall in another game type');
  }

  if (room.state.status === 'lobby' || room.state.roundId !== roundId) {
    throw new Error('The Spyfall round changed before the result was saved');
  }

  if (room.state.status === 'result') {
    return;
  }

  await update(ref(firebaseDatabase, roomPath(code)), { state });
}

export async function submitSpyfallVote(
  roomCode: RoomCode,
  accusationId: string,
  choice: SpyfallVote['choice'],
  submittedAt: number,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(code, user.uid);

  if (!room || room.gameType !== 'spyfall') {
    throw new Error('Spyfall room does not exist');
  }

  if (room.state.status !== 'accusation' || room.state.accusationId !== accusationId) {
    throw new Error('The Spyfall accusation is no longer active');
  }

  if (room.state.suspectUid === user.uid) {
    throw new Error('The accused player cannot vote');
  }

  if (!Number.isFinite(submittedAt) || submittedAt < 0) {
    throw new RangeError('Vote timestamp must be a non-negative finite number');
  }

  const vote: SpyfallVote = { choice, submittedAt };
  const transaction = await runTransaction(
    ref(firebaseDatabase, roomPath(code, `spyVotes/${accusationId}/${user.uid}`)),
    (currentValue: unknown) => (currentValue === null ? vote : undefined),
    { applyLocally: false },
  );

  if (!transaction.committed) {
    throw new Error('The vote for this accusation is already locked');
  }

  await update(
    ref(firebaseDatabase, roomPath(code, `private/${user.uid}/voteLocks`)),
    { [accusationId]: true },
  );
}

export async function submitSpyfallGuess(
  roomCode: RoomCode,
  guessedLocation: string,
  roundId: string,
  submittedAt: number,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(code, user.uid);

  if (!room || room.gameType !== 'spyfall') {
    throw new Error('Spyfall room does not exist');
  }

  const privateState = room.private[user.uid];
  if (
    room.state.status !== 'playing' ||
    room.state.roundId !== roundId ||
    !privateState?.isSpy ||
    privateState.roundId !== roundId
  ) {
    throw new Error('Only the active Spy can guess this round');
  }

  const location = guessedLocation.trim();
  if (!location) {
    throw new Error('A location guess is required');
  }

  if (!Number.isFinite(submittedAt) || submittedAt < 0) {
    throw new RangeError('Guess timestamp must be a non-negative finite number');
  }

  const guess: SpyfallGuess = { uid: user.uid, location, roundId, submittedAt };
  const transaction = await runTransaction(
    ref(firebaseDatabase, roomPath(code, 'spyGuess')),
    (currentValue: unknown) => (currentValue === null ? guess : undefined),
    { applyLocally: false },
  );

  if (!transaction.committed) {
    throw new Error('The Spy already guessed this round');
  }
}

function assertClientTimestamp(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative finite server timestamp`);
  }
}

export async function revealInsiderWord(
  roomCode: RoomCode,
  roundId: string,
  state: InsiderRevealState,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(code, user.uid);

  if (!room || room.gameType !== 'insider') {
    throw new Error('Insider room does not exist');
  }
  if (room.state.status !== 'questioning' || room.state.roundId !== roundId) {
    throw new Error('The Insider questioning phase is no longer active');
  }

  const privateState = room.private[user.uid];
  if (
    privateState?.role !== 'MASTER' ||
    privateState.roundId !== roundId ||
    privateState.secretWord !== state.secretWord
  ) {
    throw new Error('Only the active Master can reveal the secret word');
  }
  if (state.roundId !== roundId) {
    throw new Error('Reveal state does not match the active round');
  }

  assertClientTimestamp(state.revealedAt, 'Reveal time');
  await update(ref(firebaseDatabase, roomPath(code)), { state });
}

export async function beginInsiderVoting(
  roomCode: RoomCode,
  state: InsiderVotingState,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireHost(code);

  if (room.gameType !== 'insider' || room.state.status !== 'reveal') {
    throw new Error('Insider voting can only begin after the reveal');
  }
  if (room.state.roundId !== state.roundId || room.state.secretWord !== state.secretWord) {
    throw new Error('The Insider round changed before voting began');
  }

  assertClientTimestamp(state.startedAt, 'Vote start time');
  assertClientTimestamp(state.endsAt, 'Vote end time');
  await update(ref(firebaseDatabase, roomPath(code)), {
    state,
    insiderVotes: null,
    insiderVoteReceipts: null,
  });
}

export async function submitInsiderVote(
  roomCode: RoomCode,
  voteId: string,
  suspectUid: PlayerId,
  submittedAt: number,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(code, user.uid);

  if (!room || room.gameType !== 'insider') {
    throw new Error('Insider room does not exist');
  }
  if (room.state.status !== 'voting' || room.state.voteId !== voteId) {
    throw new Error('The Insider vote is no longer active');
  }
  if (!room.players[suspectUid]) {
    throw new Error('The selected suspect is not in this room');
  }
  const privateState = room.private[user.uid];
  if (
    !room.state.playerIds.includes(user.uid) ||
    !room.state.playerIds.includes(suspectUid) ||
    !privateState ||
    privateState.roundId !== room.state.roundId
  ) {
    throw new Error('Only assigned players can vote for an active-round player');
  }

  assertClientTimestamp(submittedAt, 'Vote time');
  const vote: InsiderVote = { suspectUid, submittedAt };
  const transaction = await runTransaction(
    ref(firebaseDatabase, roomPath(code, `insiderVotes/${voteId}/${user.uid}`)),
    (currentValue: unknown) => (currentValue === null ? vote : undefined),
    { applyLocally: false },
  );

  if (!transaction.committed) {
    throw new Error('The vote for this round is already locked');
  }

  await update(ref(firebaseDatabase, roomPath(code)), {
    [`insiderVoteReceipts/${voteId}/${user.uid}`]: true,
    [`private/${user.uid}/voteLocks/${voteId}`]: true,
  });
}

function parseInsiderRoundVotes(value: unknown): Record<PlayerId, InsiderVote> {
  if (value === null || value === undefined) {
    return {};
  }
  if (!isRecord(value)) {
    throw new Error('Insider vote payload is invalid');
  }

  const votes: Record<PlayerId, InsiderVote> = {};
  for (const [playerId, candidate] of Object.entries(value)) {
    if (
      !isRecord(candidate) ||
      typeof candidate.suspectUid !== 'string' ||
      typeof candidate.submittedAt !== 'number'
    ) {
      throw new Error(`Insider vote from ${playerId} is invalid`);
    }
    votes[playerId] = {
      suspectUid: candidate.suspectUid,
      submittedAt: candidate.submittedAt,
    };
  }
  return votes;
}

export async function getInsiderVotesForResolution(
  roomCode: RoomCode,
  voteId: string,
): Promise<Record<PlayerId, InsiderVote>> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(code, user.uid);

  if (!room || room.gameType !== 'insider' || room.state.status !== 'voting') {
    throw new Error('Insider voting is not active');
  }
  const privateState = room.private[user.uid];
  if (
    privateState?.role !== 'INSIDER' ||
    privateState.roundId !== room.state.roundId ||
    room.state.voteId !== voteId
  ) {
    throw new Error('Only the active Insider can resolve the vote');
  }

  const snapshot = await get(ref(firebaseDatabase, roomPath(code, `insiderVotes/${voteId}`)));
  return parseInsiderRoundVotes(snapshot.val());
}

export async function finishInsiderRound(
  roomCode: RoomCode,
  state: InsiderResultState,
): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readRoomForPlayer(code, user.uid);

  if (!room || room.gameType !== 'insider' || room.state.status !== 'voting') {
    throw new Error('Insider voting is not active');
  }
  const privateState = room.private[user.uid];
  if (
    privateState?.role !== 'INSIDER' ||
    privateState.roundId !== state.roundId ||
    state.insiderUid !== user.uid ||
    state.voteId !== room.state.voteId
  ) {
    throw new Error('Only the active Insider can publish the result');
  }

  const receiptIds = Object.keys(room.insiderVoteReceipts?.[room.state.voteId] ?? {});
  const allVotesSubmitted = room.state.playerIds.every((playerId) =>
    receiptIds.includes(playerId),
  );
  const serverNow = await getServerNow();
  if (!allVotesSubmitted && serverNow < room.state.endsAt) {
    throw new Error('The Insider vote cannot close before all ballots arrive or time expires');
  }

  assertClientTimestamp(state.endedAt, 'Result time');
  await update(ref(firebaseDatabase, roomPath(code)), { state });
}

function createWerewolfId(prefix: string, now: number): string {
  return `${prefix}_${now.toString(36)}_${Math.floor(secureRandom() * 0x1_0000_0000).toString(36)}`;
}

function emptyNightResolution(night: number): WerewolfNightResolution {
  return {
    night,
    protectedPlayerIds: [],
    witchSaved: false,
    witchKillIds: [],
    extraKillIds: [],
  };
}

function setWerewolfTurnsForStep(
  privateState: Record<PlayerId, WerewolfPrivateState>,
  players: Record<PlayerId, WerewolfPlayer>,
  step: WerewolfNightActionStep,
  night: number,
  resolution: WerewolfNightResolution,
): Record<PlayerId, WerewolfPrivateState> {
  const next: Record<PlayerId, WerewolfPrivateState> = {};
  Object.entries(privateState).forEach(([playerId, secret]) => {
    if (players[playerId]?.alive !== true || secret.life === 'dead') {
      next[playerId] = { ...secret, turn: { active: false, state: 'eliminated' } };
      return;
    }
    if (!step.actorIds.includes(playerId)) {
      next[playerId] = { ...secret, turn: { active: false, state: 'sleep', night, phaseId: step.phaseId } };
      return;
    }
    next[playerId] = {
      ...secret,
      turn: {
        active: true,
        state: 'act',
        night,
        phaseId: step.phaseId,
        role: secret.role,
        action: step.action,
        ability: secret.role.ability,
        behavior: step.behavior,
        context: resolution.wolfTarget
          ? {
              wolfTarget: resolution.wolfTarget,
              wolfTargetName: players[resolution.wolfTarget]?.name,
            }
          : {},
        resources: secret.resources,
        excludedTargets: secret.resources.lastProtected ? [secret.resources.lastProtected] : [],
      },
    };
  });
  return next;
}

function setWerewolfDayTurns(
  privateState: Record<PlayerId, WerewolfPrivateState>,
  players: Record<PlayerId, WerewolfPlayer>,
  night: number,
): Record<PlayerId, WerewolfPrivateState> {
  return Object.fromEntries(Object.entries(privateState).map(([playerId, secret]) => [
    playerId,
    players[playerId]?.alive === true && secret.life === 'alive'
      ? { ...secret, turn: { active: false as const, state: 'day' as const, night } }
      : { ...secret, turn: { active: false as const, state: 'eliminated' as const } },
  ]));
}

export async function assignWerewolfRolesInRoom(
  roomCode: RoomCode,
  roleKeys: readonly string[],
  assignedAt: number,
): Promise<void> {
  assertClientTimestamp(assignedAt, 'Assignment time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  const plan = assignWerewolfRoles(room.players, roleKeys, assignedAt, secureRandom);
  const state = transitionWerewolfPhase(room.state, {
    type: 'ASSIGN_ROLES', roleKeys: plan.roleKeys, now: assignedAt,
  });
  await update(ref(firebaseDatabase, roomPath(code)), {
    players: plan.players,
    private: plan.privateState,
    state,
    actions: null,
    votes: null,
    voteReceipts: null,
    confirmVotes: null,
    confirmReceipts: null,
    teamSignals: null,
    teamChat: null,
    engine: {
      roleKeys: plan.roleKeys,
      nightResolution: emptyNightResolution(1),
      firstNightNoElimination: true,
    },
  });
}

export async function startWerewolfNight(
  roomCode: RoomCode,
  night: number,
  durationSeconds: number,
  firstNightNoElimination: boolean,
  manualActiveRoleKeys: readonly string[],
  startedAt: number,
): Promise<void> {
  assertClientTimestamp(startedAt, 'Night start time');
  if (!Number.isSafeInteger(durationSeconds) || durationSeconds < 5 || durationSeconds > 180) {
    throw new Error('Night action duration must be between 5 and 180 seconds');
  }
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  const roleKeys = room.engine?.roleKeys ?? (
    room.state.phase === 'assigned' ? room.state.roleKeys : undefined
  );
  if (!roleKeys) throw new Error('Roles have not been assigned');
  const sequence = buildWerewolfNightSequence(roleKeys, room.private, room.players, {
    night, firstNightNoElimination, manualActiveRoleKeys, now: startedAt, random: secureRandom,
  });
  const resolution = emptyNightResolution(night);
  const state = transitionWerewolfPhase(room.state, {
    type: 'START_NIGHT', night, durationSeconds, actionSequence: sequence,
    firstNightNoElimination, now: startedAt,
  });
  const firstStep = sequence[0];
  const privateState = firstStep
    ? setWerewolfTurnsForStep(room.private, room.players, firstStep, night, resolution)
    : setWerewolfDayTurns(room.private, room.players, night);
  await update(ref(firebaseDatabase, roomPath(code)), {
    state,
    private: privateState,
    engine: { roleKeys, actionSequence: sequence, nightResolution: resolution, firstNightNoElimination },
  });
}

export async function submitWerewolfAction(
  roomCode: RoomCode,
  phaseId: string,
  action: WerewolfAction,
): Promise<void> {
  assertClientTimestamp(action.submittedAt, 'Action time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readWerewolfRoomForPlayer(code, user.uid);
  if (!room || room.state.status !== 'night' || room.state.phase !== 'night' || room.state.phaseId !== phaseId) {
    throw new Error('This night action is no longer active');
  }
  const player = room.players[user.uid];
  const secret = room.private[user.uid];
  if (player?.alive !== true || !secret || !secret.turn.active || secret.turn.phaseId !== phaseId) {
    throw new Error('Dead or inactive players cannot use an ability');
  }
  const { behavior } = secret.turn;
  if (!action.skipped && action.selected.length !== behavior.targetCount) {
    throw new Error(`This role must select ${String(behavior.targetCount)} player(s)`);
  }
  if (action.skipped && !behavior.optional && behavior.targetCount > 0) {
    throw new Error('This action cannot be skipped');
  }
  if (new Set(action.selected).size !== action.selected.length) {
    throw new Error('The same player cannot be selected twice');
  }
  action.selected.forEach((targetId) => {
    if (room.players[targetId]?.alive !== true) throw new Error('Targets must be alive');
    if (!behavior.allowSelf && targetId === user.uid) throw new Error('This role cannot target itself');
    if (secret.turn.active && secret.turn.excludedTargets.includes(targetId)) {
      throw new Error('This target is excluded for the current action');
    }
  });
  const transaction = await runTransaction(
    ref(firebaseDatabase, roomPath(code, `actions/${String(room.state.night)}/${phaseId}/${user.uid}`)),
    (currentValue: unknown) => currentValue === null ? action : undefined,
    { applyLocally: false },
  );
  if (!transaction.committed) throw new Error('This night action is already locked');
}

export interface WerewolfPackChannelSnapshot {
  signals: Record<PlayerId, WerewolfTeamSignal>;
  messages: Record<string, WerewolfTeamMessage>;
}

async function requireActiveWerewolfPackTurn(
  roomCode: RoomCode,
  phaseId: string,
): Promise<{ code: RoomCode; room: WerewolfRoom; user: User }> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readWerewolfRoomForPlayer(code, user.uid);
  const secret = room?.private[user.uid];
  if (
    !room || room.state.status !== 'night' || room.state.phase !== 'night' ||
    room.state.phaseId !== phaseId || room.players[user.uid]?.alive !== true ||
    !secret?.turn.active || secret.turn.behavior.kind !== 'werewolf'
  ) {
    throw new Error('Werewolf pack channel is available only during your active pack turn');
  }
  return { code, room, user };
}

export async function sendWerewolfPackSignal(
  roomCode: RoomCode,
  phaseId: string,
  target: PlayerId,
  updatedAt: number,
): Promise<void> {
  assertClientTimestamp(updatedAt, 'Signal time');
  const { code, room, user } = await requireActiveWerewolfPackTurn(roomCode, phaseId);
  if (room.players[target]?.alive !== true || target === user.uid) {
    throw new Error('Pack target must be another living player');
  }
  await set(
    ref(firebaseDatabase, roomPath(code, `teamSignals/${String(room.state.night)}/${phaseId}/werewolves/${user.uid}`)),
    { target, updatedAt } satisfies WerewolfTeamSignal,
  );
}

export async function sendWerewolfPackMessage(
  roomCode: RoomCode,
  phaseId: string,
  text: string,
  createdAt: number,
): Promise<void> {
  assertClientTimestamp(createdAt, 'Message time');
  const { code, room, user } = await requireActiveWerewolfPackTurn(roomCode, phaseId);
  const messageText = text.trim();
  if (!messageText || messageText.length > 180) {
    throw new Error('Pack message must contain 1–180 characters');
  }
  const messageId = createWerewolfId('m', createdAt);
  await set(
    ref(firebaseDatabase, roomPath(code, `teamChat/${String(room.state.night)}/${phaseId}/werewolves/${messageId}`)),
    { senderUid: user.uid, text: messageText, createdAt } satisfies WerewolfTeamMessage,
  );
}

export async function subscribeWerewolfPackChannel(
  roomCode: RoomCode,
  phaseId: string,
  onChannel: (channel: WerewolfPackChannelSnapshot) => void,
  onError?: RoomSubscriptionErrorHandler,
): Promise<Unsubscribe> {
  const { code, room } = await requireActiveWerewolfPackTurn(roomCode, phaseId);
  let signals: Record<PlayerId, WerewolfTeamSignal> = {};
  let messages: Record<string, WerewolfTeamMessage> = {};
  const emit = (): void => { onChannel({ signals, messages }); };
  const signalUnsubscribe = onValue(
    ref(firebaseDatabase, roomPath(code, `teamSignals/${String(room.state.night)}/${phaseId}/werewolves`)),
    (snapshot) => {
      const value: unknown = snapshot.val();
      signals = isRecord(value) ? value as Record<PlayerId, WerewolfTeamSignal> : {};
      emit();
    },
    (error) => onError?.(error),
  );
  const chatUnsubscribe = onValue(
    ref(firebaseDatabase, roomPath(code, `teamChat/${String(room.state.night)}/${phaseId}/werewolves`)),
    (snapshot) => {
      const value: unknown = snapshot.val();
      messages = isRecord(value) ? value as Record<string, WerewolfTeamMessage> : {};
      emit();
    },
    (error) => onError?.(error),
  );
  return () => { signalUnsubscribe(); chatUnsubscribe(); };
}

export async function advanceWerewolfNight(roomCode: RoomCode, advancedAt: number): Promise<void> {
  assertClientTimestamp(advancedAt, 'Night transition time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  if (room.state.status !== 'night' || room.state.phase !== 'night') {
    throw new Error('Werewolf is not in an actionable night phase');
  }
  const index = room.state.actionIndex ?? 0;
  const engine = room.engine;
  const step = engine?.actionSequence?.[index];
  if (!step) throw new Error('Night engine state is missing');
  const actions = room.actions?.[room.state.night]?.[step.phaseId] ?? {};
  const processed = processWerewolfNightStep(step, actions, engine.nightResolution, room.private);
  const nextStep = engine.actionSequence?.[index + 1];
  if (nextStep) {
    const state = transitionWerewolfPhase(room.state, { type: 'ADVANCE_NIGHT', now: advancedAt });
    await update(ref(firebaseDatabase, roomPath(code)), {
      state,
      private: setWerewolfTurnsForStep(processed.privateState, room.players, nextStep, room.state.night, processed.resolution),
      engine: { ...engine, nightResolution: processed.resolution },
    });
    return;
  }
  const nightResult = resolveWerewolfNight(room.players, processed.privateState, processed.resolution, advancedAt);
  const state = transitionWerewolfPhase(room.state, {
    type: 'FINISH_NIGHT', morningDeathIds: nightResult.deadPlayerIds,
    firstNightNoElimination: engine.firstNightNoElimination, now: advancedAt,
  });
  await update(ref(firebaseDatabase, roomPath(code)), {
    state,
    players: nightResult.players,
    private: setWerewolfDayTurns(nightResult.privateState, nightResult.players, room.state.night),
    engine: { ...engine, nightResolution: processed.resolution },
  });
}

export async function startWerewolfVoting(roomCode: RoomCode, startedAt: number): Promise<void> {
  assertClientTimestamp(startedAt, 'Vote start time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  const voteId = createWerewolfId('v', startedAt);
  const alivePlayerIds = Object.keys(room.players).filter((id) => room.players[id]?.alive === true);
  const state = transitionWerewolfPhase(room.state, {
    type: 'START_VOTING', voteId, alivePlayerIds, now: startedAt,
  });
  await update(ref(firebaseDatabase, roomPath(code)), {
    state, votes: null, voteReceipts: null, confirmVotes: null, confirmReceipts: null,
  });
}

export async function submitWerewolfNomination(
  roomCode: RoomCode,
  voteId: string,
  target: PlayerId,
  submittedAt: number,
): Promise<void> {
  assertClientTimestamp(submittedAt, 'Vote time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readWerewolfRoomForPlayer(code, user.uid);
  if (!room || room.state.status !== 'voting' || room.state.stage !== 'nomination' || room.state.voteId !== voteId) {
    throw new Error('Nomination is no longer active');
  }
  if (room.players[user.uid]?.alive !== true || room.players[target]?.alive !== true || user.uid === target) {
    throw new Error('Only living players may nominate another living player');
  }
  const transaction = await runTransaction(
    ref(firebaseDatabase, roomPath(code, `votes/${voteId}/${user.uid}`)),
    (currentValue: unknown) => currentValue === null ? { target, submittedAt } : undefined,
    { applyLocally: false },
  );
  if (!transaction.committed) throw new Error('Nomination is already locked');
  await set(ref(firebaseDatabase, roomPath(code, `voteReceipts/${voteId}/${user.uid}`)), true);
}

export async function closeWerewolfNominations(
  roomCode: RoomCode,
  defenseDurationSeconds: number,
  closedAt: number,
): Promise<void> {
  assertClientTimestamp(closedAt, 'Nomination close time');
  if (!Number.isSafeInteger(defenseDurationSeconds) || defenseDurationSeconds <= 0) {
    throw new Error('Defense duration must be a positive whole number of seconds');
  }
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  if (room.state.status !== 'voting' || room.state.stage !== 'nomination') {
    throw new Error('Nomination is not active');
  }
  const rawBallots = room.votes?.[room.state.voteId] ?? {};
  const firstBallots: Record<PlayerId, WerewolfFirstBallot> = Object.fromEntries(
    Object.entries(rawBallots).map(([id, ballot]) => [id, { target: ballot.target }]),
  );
  const tally = tallyWerewolfNominations(room.players, room.private, firstBallots);
  const state = transitionWerewolfPhase(room.state, {
    type: 'CLOSE_NOMINATION', tally, firstBallots: tally.acceptedBallots,
    defenseDurationSeconds, now: closedAt,
  });
  await update(ref(firebaseDatabase, roomPath(code)), { state });
}

export async function startWerewolfConfirmation(roomCode: RoomCode, startedAt: number): Promise<void> {
  assertClientTimestamp(startedAt, 'Confirmation start time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  if (room.state.status === 'voting' && room.state.stage === 'defense' && startedAt < room.state.defenseEndsAt) {
    throw new Error('The defense timer has not expired');
  }
  const state = transitionWerewolfPhase(room.state, {
    type: 'START_CONFIRMATION', confirmId: createWerewolfId('c', startedAt), now: startedAt,
  });
  await update(ref(firebaseDatabase, roomPath(code)), { state, confirmVotes: null, confirmReceipts: null });
}

export async function submitWerewolfConfirmation(
  roomCode: RoomCode,
  confirmId: string,
  choice: WerewolfConfirmChoice,
  submittedAt: number,
): Promise<void> {
  assertClientTimestamp(submittedAt, 'Confirmation time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const room = await readWerewolfRoomForPlayer(code, user.uid);
  if (!room || room.state.status !== 'voting' || room.state.stage !== 'confirmation' || room.state.confirmId !== confirmId) {
    throw new Error('Confirmation vote is no longer active');
  }
  const secret = room.private[user.uid];
  if (room.players[user.uid]?.alive !== true || !secret) throw new Error('Dead players cannot vote');
  const forcedChoice = secret.role.name === 'Pacifist'
    ? 'pardon'
    : secret.role.name === 'Villager Idiot' ? 'eliminate' : choice;
  const transaction = await runTransaction(
    ref(firebaseDatabase, roomPath(code, `confirmVotes/${confirmId}/${user.uid}`)),
    (currentValue: unknown) => currentValue === null ? { choice: forcedChoice, submittedAt } : undefined,
    { applyLocally: false },
  );
  if (!transaction.committed) throw new Error('Confirmation vote is already locked');
  await set(ref(firebaseDatabase, roomPath(code, `confirmReceipts/${confirmId}/${user.uid}`)), true);
}

export async function closeWerewolfConfirmation(roomCode: RoomCode, closedAt: number): Promise<void> {
  assertClientTimestamp(closedAt, 'Confirmation close time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  if (room.state.status !== 'voting' || room.state.stage !== 'confirmation') {
    throw new Error('Confirmation vote is not active');
  }
  const rawBallots = room.confirmVotes?.[room.state.confirmId] ?? {};
  const ballots: Record<PlayerId, { choice: WerewolfConfirmChoice }> = Object.fromEntries(
    Object.entries(rawBallots).map(([id, ballot]) => [id, { choice: ballot.choice }]),
  );
  const tally = tallyWerewolfConfirmations(room.players, room.private, ballots);
  const execution = resolveWerewolfExecution(
    room.state.candidateUid, tally, room.players, room.private, closedAt,
  );
  let state = transitionWerewolfPhase(room.state, {
    type: 'CLOSE_CONFIRMATION', tally, eliminatedPlayerIds: execution.eliminatedPlayerIds,
    princeProtected: execution.princeProtected, now: closedAt,
  });
  if (execution.specialWinner) {
    state = transitionWerewolfPhase(state, {
      type: 'DECLARE_SPECIAL_WIN', winnerLabel: 'Tanner', now: closedAt,
    });
  }
  await update(ref(firebaseDatabase, roomPath(code)), {
    state, players: execution.players,
    private: setWerewolfDayTurns(execution.privateState, execution.players, room.state.night),
  });
}

export async function continueWerewolfGame(
  roomCode: RoomCode,
  durationSeconds: number,
  manualActiveRoleKeys: readonly string[],
  continuedAt: number,
): Promise<void> {
  assertClientTimestamp(continuedAt, 'Continue time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  if (room.state.phase !== 'execution' && room.state.phase !== 'dayDiscussion') {
    throw new Error('The game cannot continue from this phase');
  }
  const winCheck = checkWerewolfWin(room.players, room.private);
  if (winCheck.ended) {
    const state = transitionWerewolfPhase(room.state, { type: 'CONTINUE', winCheck, now: continuedAt });
    await update(ref(firebaseDatabase, roomPath(code)), { state });
    return;
  }
  // Legacy only warns for special-role win conditions; the Host may review them and continue.
  const nextNight = room.state.night + 1;
  await startWerewolfNight(code, nextNight, durationSeconds, false, manualActiveRoleKeys, continuedAt);
}

export async function declareWerewolfSpecialWinner(
  roomCode: RoomCode,
  winnerLabel: string,
  endedAt: number,
): Promise<void> {
  assertClientTimestamp(endedAt, 'Result time');
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  const label = winnerLabel.trim();
  if (!label) throw new Error('A special winner label is required');
  const state = transitionWerewolfPhase(room.state, {
    type: 'DECLARE_SPECIAL_WIN', winnerLabel: label, now: endedAt,
  });
  await update(ref(firebaseDatabase, roomPath(code)), { state });
}

export async function resetWerewolfGame(roomCode: RoomCode): Promise<void> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const room = await requireCompleteWerewolfHost(code);
  const state = transitionWerewolfPhase(room.state, { type: 'RESET_GAME' });
  const players: Record<PlayerId, WerewolfPlayer> = Object.fromEntries(
    Object.entries(room.players).map(([playerId, player]) => [playerId, {
      name: player.name,
      isHost: player.isHost,
      connected: player.connected,
      joinedAt: player.joinedAt,
      assigned: false,
      life: 'alive' as const,
      alive: true as const,
      revealed: false as const,
    }]),
  );
  await update(ref(firebaseDatabase, roomPath(code)), {
    state, players, private: null, engine: null, actions: null,
    teamSignals: null, teamChat: null, votes: null, voteReceipts: null,
    confirmVotes: null, confirmReceipts: null,
  });
}

type SpyfallSnapshotKey =
  | 'gameType' | 'hostUid' | 'createdAt' | 'players' | 'state'
  | 'privateState' | 'spyGuess' | 'hostSecret' | 'spyVotes';

export function subscribeSpyfallRoom(
  roomCode: RoomCode,
  currentPlayerId: PlayerId,
  onRoom: (room: SpyfallRoom | null) => void,
  onError?: RoomSubscriptionErrorHandler,
): Unsubscribe {
  const code = normalizeAndValidateRoomCode(roomCode);
  const values: Partial<Record<SpyfallSnapshotKey, unknown>> = {};
  const initialized = new Set<SpyfallSnapshotKey>();
  let hostUnsubscribers: Unsubscribe[] = [];
  const emit = (): void => {
    const required: SpyfallSnapshotKey[] = ['gameType', 'hostUid', 'createdAt', 'players', 'state', 'privateState', 'spyGuess', 'hostSecret', 'spyVotes'];
    if (!required.every((key) => initialized.has(key))) return;
    if (values.hostUid === null || values.hostUid === undefined) return onRoom(null);
    try {
      const candidate: Record<string, unknown> = {
        gameType: values.gameType, hostUid: values.hostUid, createdAt: values.createdAt,
        players: values.players, state: values.state, spyGuess: values.spyGuess,
        private: isRecord(values.privateState) ? { [currentPlayerId]: values.privateState } : {},
      };
      if (values.hostUid === currentPlayerId) {
        candidate.hostSecret = values.hostSecret;
        candidate.spyVotes = values.spyVotes;
      }
      const room = parseRoom(code, candidate);
      if (room.gameType !== 'spyfall') throw new Error(`Room ${code} is not a Spyfall room`);
      onRoom(room);
    } catch (error: unknown) { onError?.(error instanceof Error ? error : new Error('Unable to parse Spyfall room')); }
  };
  const listen = (key: SpyfallSnapshotKey, childPath: string): Unsubscribe => onValue(
    ref(firebaseDatabase, roomPath(code, childPath)),
    (snapshot) => { values[key] = snapshot.val(); initialized.add(key); emit(); },
    (error) => onError?.(error),
  );
  const hostListener = onValue(ref(firebaseDatabase, roomPath(code, 'hostUid')), (snapshot) => {
    values.hostUid = snapshot.val(); initialized.add('hostUid');
    hostUnsubscribers.forEach((unsubscribe) => { unsubscribe(); }); hostUnsubscribers = [];
    if (snapshot.val() === currentPlayerId) {
      hostUnsubscribers = [listen('hostSecret', 'hostSecret'), listen('spyVotes', 'spyVotes')];
    } else {
      values.hostSecret = null; values.spyVotes = null;
      initialized.add('hostSecret'); initialized.add('spyVotes');
    }
    emit();
  }, (error) => onError?.(error));
  const unsubscribers = [
    listen('gameType', 'gameType'), hostListener, listen('createdAt', 'createdAt'),
    listen('players', 'players'), listen('state', 'state'),
    listen('privateState', `private/${currentPlayerId}`), listen('spyGuess', 'spyGuess'),
  ];
  return () => { unsubscribers.forEach((unsubscribe) => { unsubscribe(); }); hostUnsubscribers.forEach((unsubscribe) => { unsubscribe(); }); };
}

type InsiderSnapshotKey =
  | 'gameType'
  | 'hostUid'
  | 'createdAt'
  | 'players'
  | 'state'
  | 'privateState'
  | 'insiderVoteReceipts';

const REQUIRED_INSIDER_SNAPSHOTS: readonly InsiderSnapshotKey[] = [
  'gameType',
  'hostUid',
  'createdAt',
  'players',
  'state',
  'privateState',
  'insiderVoteReceipts',
];

export function subscribeInsiderRoom(
  roomCode: RoomCode,
  currentPlayerId: PlayerId,
  onRoom: (room: InsiderRoom | null) => void,
  onError?: RoomSubscriptionErrorHandler,
): Unsubscribe {
  const code = normalizeAndValidateRoomCode(roomCode);
  const values: Partial<Record<InsiderSnapshotKey, unknown>> = {};
  const initialized = new Set<InsiderSnapshotKey>();

  const emitRoom = (): void => {
    if (!REQUIRED_INSIDER_SNAPSHOTS.every((key) => initialized.has(key))) {
      return;
    }
    if (values.hostUid === null || values.hostUid === undefined) {
      onRoom(null);
      return;
    }

    try {
      const ownPrivate = values.privateState;
      const candidate: Record<string, unknown> = {
        gameType: values.gameType,
        hostUid: values.hostUid,
        createdAt: values.createdAt,
        players: values.players,
        state: values.state,
        private: isRecord(ownPrivate) ? { [currentPlayerId]: ownPrivate } : {},
      };
      if (isRecord(values.insiderVoteReceipts)) {
        candidate.insiderVoteReceipts = values.insiderVoteReceipts;
      }

      const room = parseRoom(code, candidate);
      if (room.gameType !== 'insider') {
        throw new Error(`Room ${code} is not an Insider room`);
      }
      onRoom(room);
    } catch (error: unknown) {
      onError?.(error instanceof Error ? error : new Error('Unable to parse Insider room'));
    }
  };

  const listen = (key: InsiderSnapshotKey, childPath: string): Unsubscribe =>
    onValue(
      ref(firebaseDatabase, roomPath(code, childPath)),
      (snapshot) => {
        values[key] = snapshot.val();
        initialized.add(key);
        emitRoom();
      },
      (error) => onError?.(error),
    );

  const unsubscribers = [
    listen('gameType', 'gameType'),
    listen('hostUid', 'hostUid'),
    listen('createdAt', 'createdAt'),
    listen('players', 'players'),
    listen('state', 'state'),
    listen('privateState', `private/${currentPlayerId}`),
    listen('insiderVoteReceipts', 'insiderVoteReceipts'),
  ];

  return () => {
    for (const unsubscribe of unsubscribers) {
      unsubscribe();
    }
  };
}

type WerewolfSnapshotKey =
  | 'gameType'
  | 'hostUid'
  | 'createdAt'
  | 'players'
  | 'state'
  | 'privateState'
  | 'voteReceipts'
  | 'confirmReceipts';

const REQUIRED_WEREWOLF_SNAPSHOTS: readonly WerewolfSnapshotKey[] = [
  'gameType', 'hostUid', 'createdAt', 'players', 'state', 'privateState',
  'voteReceipts', 'confirmReceipts',
];

export function subscribeWerewolfRoom(
  roomCode: RoomCode,
  currentPlayerId: PlayerId,
  onRoom: (room: WerewolfRoom | null) => void,
  onError?: RoomSubscriptionErrorHandler,
): Unsubscribe {
  const code = normalizeAndValidateRoomCode(roomCode);
  const values: Partial<Record<WerewolfSnapshotKey, unknown>> = {};
  const initialized = new Set<WerewolfSnapshotKey>();
  let receiptUnsubscribers: Unsubscribe[] = [];
  const emitRoom = (): void => {
    if (!REQUIRED_WEREWOLF_SNAPSHOTS.every((key) => initialized.has(key))) return;
    if (values.hostUid === null || values.hostUid === undefined) {
      onRoom(null);
      return;
    }
    try {
      const ownPrivate = values.privateState;
      const candidate: Record<string, unknown> = {
        gameType: values.gameType,
        hostUid: values.hostUid,
        createdAt: values.createdAt,
        players: values.players,
        state: values.state,
        private: isRecord(ownPrivate) ? { [currentPlayerId]: ownPrivate } : {},
      };
      if (isRecord(values.voteReceipts)) candidate.voteReceipts = values.voteReceipts;
      if (isRecord(values.confirmReceipts)) candidate.confirmReceipts = values.confirmReceipts;
      const room = parseRoom(code, candidate);
      if (room.gameType !== 'werewolf') throw new Error(`Room ${code} is not a Werewolf room`);
      onRoom(room);
    } catch (error: unknown) {
      onError?.(error instanceof Error ? error : new Error('Unable to parse Werewolf room'));
    }
  };
  const listen = (key: WerewolfSnapshotKey, childPath: string): Unsubscribe =>
    onValue(
      ref(firebaseDatabase, roomPath(code, childPath)),
      (snapshot) => {
        values[key] = snapshot.val();
        initialized.add(key);
        emitRoom();
      },
      (error) => onError?.(error),
    );
  const hostUnsubscribe = onValue(
    ref(firebaseDatabase, roomPath(code, 'hostUid')),
    (snapshot) => {
      values.hostUid = snapshot.val();
      initialized.add('hostUid');
      receiptUnsubscribers.forEach((unsubscribe) => { unsubscribe(); });
      receiptUnsubscribers = [];
      if (snapshot.val() === currentPlayerId) {
        receiptUnsubscribers = [
          listen('voteReceipts', 'voteReceipts'),
          listen('confirmReceipts', 'confirmReceipts'),
        ];
      } else {
        values.voteReceipts = null;
        values.confirmReceipts = null;
        initialized.add('voteReceipts');
        initialized.add('confirmReceipts');
      }
      emitRoom();
    },
    (error) => onError?.(error),
  );
  const unsubscribers = [
    listen('gameType', 'gameType'),
    hostUnsubscribe,
    listen('createdAt', 'createdAt'),
    listen('players', 'players'),
    listen('state', 'state'),
    listen('privateState', `private/${currentPlayerId}`),
  ];
  return () => {
    unsubscribers.forEach((unsubscribe) => { unsubscribe(); });
    receiptUnsubscribers.forEach((unsubscribe) => { unsubscribe(); });
  };
}

export function subscribeRoom(
  roomCode: RoomCode,
  onRoom: RoomSubscriber,
  onError?: RoomSubscriptionErrorHandler,
): Unsubscribe {
  const code = normalizeAndValidateRoomCode(roomCode);
  let innerUnsubscribe: Unsubscribe | undefined;
  let activeGameType: unknown;

  const gameTypeUnsubscribe = onValue(
    ref(firebaseDatabase, roomPath(code, 'gameType')),
    (gameTypeSnapshot) => {
      const gameType: unknown = gameTypeSnapshot.val();
      if (gameType === activeGameType) {
        return;
      }
      innerUnsubscribe?.();
      innerUnsubscribe = undefined;
      activeGameType = gameType;

      if (gameType === null) {
        onRoom(null);
        return;
      }

      if (gameType === 'spyfall') {
        const currentPlayerId = firebaseAuth.currentUser?.uid;
        if (!currentPlayerId) {
          onError?.(new Error('Anonymous sign-in is required before subscribing to Spyfall'));
          return;
        }
        innerUnsubscribe = subscribeSpyfallRoom(code, currentPlayerId, onRoom, onError);
        return;
      }

      if (gameType === 'insider') {
        const currentPlayerId = firebaseAuth.currentUser?.uid;
        if (!currentPlayerId) {
          onError?.(new Error('Anonymous sign-in is required before subscribing to Insider'));
          return;
        }
        innerUnsubscribe = subscribeInsiderRoom(code, currentPlayerId, onRoom, onError);
        return;
      }

      if (gameType === 'werewolf') {
        const currentPlayerId = firebaseAuth.currentUser?.uid;
        if (!currentPlayerId) {
          onError?.(new Error('Anonymous sign-in is required before subscribing to Werewolf'));
          return;
        }
        innerUnsubscribe = subscribeWerewolfRoom(code, currentPlayerId, onRoom, onError);
        return;
      }

      innerUnsubscribe = onValue(
        ref(firebaseDatabase, roomPath(code)),
        (snapshot) => {
          if (!snapshot.exists()) {
            onRoom(null);
            return;
          }
          try {
            const value: unknown = snapshot.val();
            onRoom(parseRoom(code, value));
          } catch (error: unknown) {
            onError?.(
              error instanceof Error ? error : new Error('Unable to parse room snapshot'),
            );
          }
        },
        (error) => onError?.(error),
      );
    },
    (error) => onError?.(error),
  );

  return () => {
    gameTypeUnsubscribe();
    innerUnsubscribe?.();
  };
}
