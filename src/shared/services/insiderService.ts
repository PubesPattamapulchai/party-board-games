import {
  beginInsiderVoting,
  createInsiderId,
  createInsiderMatch,
  createInsiderRound,
  eligibleVoterIds,
  finishInsiderMatch,
  judgeInsider,
  skipInsiderRound,
  type InsiderEvidence,
} from '../../games/insider/match';
import {
  firebaseDatabase,
  get,
  onValue,
  ref,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from '../../lib/firebase';
import type {
  InsiderHostSecret,
  InsiderMatch,
  InsiderPrivateState,
  InsiderRoom,
  InsiderRoundState,
  InsiderState,
} from '../types/insider';
import type { PlayerId, RoomCode, RoomId, VoteReceipts } from '../types/room';
import { secureRandom } from '../utils/random';
import {
  ensureAnonymousUser,
  HOST_ONLY_MESSAGE,
  isPermissionDenied,
  isRecord,
  namedPlayers,
  normalizeAndValidateRoomCode,
  ROOM_NOT_FOUND_MESSAGE,
  roomPath,
} from './roomCore';
import { getServerNow } from './serverClockService';

const TOO_LATE_MESSAGE = 'ส่งไปแล้ว หรือหมดเวลาแล้ว';
const OLD_ROOM_MESSAGE = 'ห้องนี้สร้างจากเวอร์ชันเก่า กรุณาสร้างห้องใหม่';

/** Removed at the start of every round and when the room returns to the lobby. */
const NO_ANSWERS = { insiderSignals: null, insiderVotes: null, insiderVoteReceipts: null };

// --- Reading -------------------------------------------------------------------------------

export function parseInsiderState(value: unknown): InsiderState {
  if (!isRecord(value)) throw new Error(ROOM_NOT_FOUND_MESSAGE);
  if (value.status === 'lobby') return { status: 'lobby', roundNumber: 0 };
  if (!isRecord(value.match)) throw new Error(OLD_ROOM_MESSAGE);
  // Firebase does not store {}, so a round without votes comes back without this field.
  const candidate: unknown =
    value.status === 'roundResult' ? { ...value, votes: isRecord(value.votes) ? value.votes : {} } : value;
  return candidate as InsiderState;
}

/** Keeps only what a player's screen may use, so Host data never reaches the interface. */
export function parseInsiderRoom(code: RoomCode, raw: Record<string, unknown>): InsiderRoom {
  if (raw.gameType !== 'insider' || typeof raw.hostUid !== 'string' || typeof raw.createdAt !== 'number') {
    throw new Error(ROOM_NOT_FOUND_MESSAGE);
  }
  return {
    code,
    gameType: 'insider',
    hostUid: raw.hostUid,
    createdAt: raw.createdAt,
    players: namedPlayers(raw.players),
    state: parseInsiderState(raw.state),
    private: isRecord(raw.private) ? (raw.private as Record<PlayerId, InsiderPrivateState>) : {},
    ...(isRecord(raw.insiderSignals)
      ? { insiderSignals: raw.insiderSignals as Record<RoomId, boolean> }
      : {}),
    ...(isRecord(raw.insiderVoteReceipts)
      ? { insiderVoteReceipts: raw.insiderVoteReceipts as VoteReceipts }
      : {}),
  };
}

const PLAYER_VISIBLE_PATHS = [
  'gameType', 'hostUid', 'createdAt', 'players', 'state', 'insiderSignals', 'insiderVoteReceipts',
] as const;

function playerPaths(playerId: PlayerId): [key: string, childPath: string][] {
  return [
    ...PLAYER_VISIBLE_PATHS.map((path): [string, string] => [path, path]),
    ['ownPrivate', `private/${playerId}`],
  ];
}

function assembleRoom(
  code: RoomCode,
  playerId: PlayerId,
  values: Record<string, unknown>,
): InsiderRoom | null {
  if (typeof values.hostUid !== 'string') return null;
  const { ownPrivate, ...rest } = values;
  return parseInsiderRoom(code, {
    ...rest,
    private: isRecord(ownPrivate) ? { [playerId]: ownPrivate } : {},
  });
}

export async function readInsiderRoomForPlayer(
  roomCode: RoomCode,
  playerId: PlayerId,
): Promise<InsiderRoom | null> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const entries = await Promise.all(
    playerPaths(playerId).map(async ([key, path]): Promise<[string, unknown]> => {
      const snapshot = await get(ref(firebaseDatabase, roomPath(code, path)));
      return [key, snapshot.val()];
    }),
  );
  return assembleRoom(code, playerId, Object.fromEntries(entries));
}

export function subscribeInsiderRoom(
  roomCode: RoomCode,
  playerId: PlayerId,
  onRoom: (room: InsiderRoom | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const code = normalizeAndValidateRoomCode(roomCode);
  const paths = playerPaths(playerId);
  const values: Record<string, unknown> = {};

  const emit = (): void => {
    if (!paths.every(([key]) => key in values)) return;
    try {
      onRoom(assembleRoom(code, playerId, values));
    } catch (error: unknown) {
      onError?.(error instanceof Error ? error : new Error(ROOM_NOT_FOUND_MESSAGE));
    }
  };

  const unsubscribers = paths.map(([key, path]) =>
    onValue(
      ref(firebaseDatabase, roomPath(code, path)),
      (snapshot) => {
        values[key] = snapshot.val();
        emit();
      },
      (error) => onError?.(error),
    ),
  );
  return () => {
    unsubscribers.forEach((unsubscribe) => { unsubscribe(); });
  };
}

// --- Host only -----------------------------------------------------------------------------

interface HostView {
  code: RoomCode;
  room: InsiderRoom;
  secret: InsiderHostSecret | null;
  votes: Record<RoomId, Record<PlayerId, PlayerId>>;
}

async function requireHostView(roomCode: RoomCode): Promise<HostView> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const user = await ensureAnonymousUser();
  const hostUid: unknown = (await get(ref(firebaseDatabase, roomPath(code, 'hostUid')))).val();
  if (hostUid === null) throw new Error(ROOM_NOT_FOUND_MESSAGE);
  if (hostUid !== user.uid) throw new Error(HOST_ONLY_MESSAGE);

  const raw: unknown = (await get(ref(firebaseDatabase, roomPath(code)))).val();
  if (!isRecord(raw)) throw new Error(ROOM_NOT_FOUND_MESSAGE);
  return {
    code,
    room: parseInsiderRoom(code, raw),
    secret: isRecord(raw.hostSecret) ? (raw.hostSecret as unknown as InsiderHostSecret) : null,
    votes: isRecord(raw.insiderVotes) ? (raw.insiderVotes as HostView['votes']) : {},
  };
}

function evidenceFor({ room, secret, votes }: HostView, state: InsiderRoundState): InsiderEvidence {
  const secretWord = secret?.words[state.roundNumber - 1];
  if (!secret || secret.roundId !== state.roundId || !secretWord) {
    throw new Error('ข้อมูลลับของรอบนี้หายไป กรุณาสร้างห้องใหม่');
  }
  const signal = room.insiderSignals?.[state.roundId];
  return {
    secretWord,
    insiderUid: secret.insiderUid,
    votes: state.status === 'voting' ? (votes[state.voteId] ?? {}) : {},
    ...(signal === undefined ? {} : { signal }),
  };
}

/**
 * Changes the state only if the round is still the expected one. The result of a round and the
 * total scores live in the same node, so they change together and can only be added once.
 */
async function transition(
  code: RoomCode,
  roundId: RoomId,
  advance: (state: InsiderRoundState) => InsiderState | null,
): Promise<boolean> {
  const result = await runTransaction(
    ref(firebaseDatabase, roomPath(code, 'state')),
    (current: unknown) => {
      // Null means "not cached yet": returning null makes the server retry with the real value.
      if (current === null) return null;
      const state = parseInsiderState(current);
      if (state.status === 'lobby' || state.status === 'result' || state.roundId !== roundId) {
        return undefined;
      }
      return advance(state) ?? undefined;
    },
    { applyLocally: false },
  );
  return result.committed;
}

async function writeRound(
  code: RoomCode,
  match: InsiderMatch,
  roundNumber: number,
  words: string[],
  now: number,
): Promise<void> {
  const plan = createInsiderRound(match, roundNumber, words[roundNumber - 1] ?? '', now, secureRandom);
  const hostSecret: InsiderHostSecret = {
    words,
    roundId: plan.state.roundId,
    insiderUid: plan.insiderUid,
  };
  await update(ref(firebaseDatabase, roomPath(code)), {
    state: plan.state,
    private: plan.privateState,
    hostSecret,
    ...NO_ANSWERS,
  });
}

export async function startInsiderMatch(
  roomCode: RoomCode,
  loops: number,
  words: readonly string[],
): Promise<void> {
  const { code, room } = await requireHostView(roomCode);
  if (room.state.status !== 'lobby') throw new Error('แมตช์เริ่มไปแล้ว');
  const now = await getServerNow();
  const plan = createInsiderMatch(Object.keys(room.players), loops, words, now, secureRandom);
  await writeRound(code, plan.match, 1, plan.words, now);
}

export async function startNextInsiderRound(roomCode: RoomCode): Promise<void> {
  const { code, room, secret } = await requireHostView(roomCode);
  const { state } = room;
  if (state.status !== 'roundResult' || !secret) throw new Error('ยังเริ่มรอบถัดไปไม่ได้');
  await writeRound(code, state.match, state.roundNumber + 1, secret.words, await getServerNow());
}

/** Lets the Host device decide the round if it is ready. Safe to call again at any time. */
export async function settleInsiderRound(roomCode: RoomCode): Promise<boolean> {
  const view = await requireHostView(roomCode);
  const { state } = view.room;
  if (state.status !== 'questioning' && state.status !== 'voting') return false;
  const evidence = evidenceFor(view, state);
  const now = await getServerNow();
  return transition(view.code, state.roundId, (current) => judgeInsider(current, evidence, now));
}

export async function openInsiderVoting(roomCode: RoomCode, roundId: RoomId): Promise<void> {
  const { code } = await requireHostView(roomCode);
  const now = await getServerNow();
  const voteId = createInsiderId('vote', now, secureRandom);
  const opened = await transition(code, roundId, (state) =>
    state.status === 'reveal' ? beginInsiderVoting(state, voteId, now) : null,
  );
  if (!opened) throw new Error('เปิดโหวตได้หลังเจอคำแล้วเท่านั้น');
}

export async function skipInsiderRoundNow(roomCode: RoomCode, roundId: RoomId): Promise<void> {
  const view = await requireHostView(roomCode);
  const { state } = view.room;
  const now = await getServerNow();
  const skipped =
    state.status === 'questioning' &&
    state.roundId === roundId &&
    // The Host must not cancel a round after the word was found.
    view.room.insiderSignals?.[roundId] !== true &&
    (await transition(view.code, roundId, (current) =>
      current.status === 'questioning'
        ? skipInsiderRound(current, evidenceFor(view, current), now)
        : null,
    ));
  if (!skipped) throw new Error('ข้ามได้เฉพาะช่วงถาม');
}

export async function finishInsiderMatchNow(roomCode: RoomCode): Promise<void> {
  const { code, room } = await requireHostView(roomCode);
  const now = await getServerNow();
  const finished =
    room.state.status === 'roundResult' &&
    (await transition(code, room.state.roundId, (state) =>
      state.status === 'roundResult' ? finishInsiderMatch(state, now) : null,
    ));
  if (!finished) throw new Error('จบแมตช์ได้เฉพาะตอนดูผลรอบ');
}

export async function resetInsiderRoom(roomCode: RoomCode): Promise<void> {
  const { code, room } = await requireHostView(roomCode);
  if (room.state.status !== 'result') throw new Error('เริ่มแมตช์ใหม่ได้หลังจบแมตช์เท่านั้น');
  const state: InsiderState = { status: 'lobby', roundNumber: 0 };
  await update(ref(firebaseDatabase, roomPath(code)), {
    state,
    private: null,
    hostSecret: null,
    ...NO_ANSWERS,
  });
}

// --- Every player --------------------------------------------------------------------------

async function requirePlayerView(roomCode: RoomCode): Promise<{ code: RoomCode; uid: PlayerId; room: InsiderRoom }> {
  const code = normalizeAndValidateRoomCode(roomCode);
  const { uid } = await ensureAnonymousUser();
  const room = await readInsiderRoomForPlayer(code, uid);
  if (!room) throw new Error(ROOM_NOT_FOUND_MESSAGE);
  return { code, uid, room };
}

/** The rules refuse late and repeated writes; this turns that refusal into plain words. */
async function sendOnce(write: Promise<void>): Promise<void> {
  try {
    await write;
  } catch (error: unknown) {
    throw isPermissionDenied(error) ? new Error(TOO_LATE_MESSAGE) : error;
  }
}

// The checks below repeat the database rules because the rules do not restrict the Host.

export async function submitInsiderSignal(
  roomCode: RoomCode,
  roundId: RoomId,
  found: boolean,
): Promise<void> {
  const { code, uid, room } = await requirePlayerView(roomCode);
  const { state } = room;
  if (state.status !== 'questioning' || state.roundId !== roundId) throw new Error(TOO_LATE_MESSAGE);
  if (state.masterUid !== uid) throw new Error('เฉพาะ Master ของรอบนี้ที่ทำได้');
  if (room.insiderSignals?.[roundId] !== undefined || (await getServerNow()) >= state.endsAt) {
    throw new Error(TOO_LATE_MESSAGE);
  }
  await sendOnce(set(ref(firebaseDatabase, roomPath(code, `insiderSignals/${roundId}`)), found));
}

export async function submitInsiderVote(
  roomCode: RoomCode,
  voteId: RoomId,
  suspectUid: PlayerId,
): Promise<void> {
  const { code, uid, room } = await requirePlayerView(roomCode);
  const { state } = room;
  if (state.status !== 'voting' || state.voteId !== voteId) throw new Error(TOO_LATE_MESSAGE);
  if (state.masterUid === uid) throw new Error('รอบนี้คุณเป็น Master ไม่ได้โหวต');
  const voters = eligibleVoterIds(state.match, state.masterUid);
  if (!voters.includes(uid)) throw new Error('คุณไม่ได้อยู่ในแมตช์นี้');
  if (suspectUid === uid || !voters.includes(suspectUid)) throw new Error('เลือกผู้เล่นคนนี้ไม่ได้');
  if (room.insiderVoteReceipts?.[voteId]?.[uid] || (await getServerNow()) >= state.endsAt) {
    throw new Error(TOO_LATE_MESSAGE);
  }
  await sendOnce(
    update(ref(firebaseDatabase, roomPath(code)), {
      [`insiderVotes/${voteId}/${uid}`]: suspectUid,
      [`insiderVoteReceipts/${voteId}/${uid}`]: true,
    }),
  );
}
