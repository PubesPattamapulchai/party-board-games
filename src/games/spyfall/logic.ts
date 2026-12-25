import { shuffle, type RandomSource } from '../../shared/utils/shuffle';
import { SPYFALL_MINIMUM_PLAYERS } from './data/config';
import type {
  PlayerId,
  SpyfallAccusationState,
  SpyfallPlayingState,
  SpyfallPrivateState,
  SpyfallRoom,
  SpyfallVote,
} from '../../shared/types/room';
import type {
  SpyfallEndEvent,
  SpyfallLocation,
  SpyfallResolution,
  SpyfallResultPlan,
  SpyfallRoundPlan,
  SpyfallVoteTally,
} from './types';

const ROUND_ID_RADIX = 36;
const ROUND_ID_RANDOM_SPACE = ROUND_ID_RADIX ** 4;

function randomIndex(length: number, random: RandomSource): number {
  if (!Number.isSafeInteger(length) || length <= 0) {
    throw new RangeError('A random selection requires at least one item');
  }

  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError('Random source must return a value from 0 (inclusive) to 1 (exclusive)');
  }

  return Math.floor(value * length);
}

function createRoundId(now: number, random: RandomSource): string {
  if (!Number.isFinite(now) || now < 0) {
    throw new RangeError('Round timestamp must be a non-negative finite number');
  }

  const randomPart = randomIndex(ROUND_ID_RANDOM_SPACE, random)
    .toString(ROUND_ID_RADIX)
    .padStart(4, '0');
  return `r_${Math.floor(now).toString(ROUND_ID_RADIX)}_${randomPart}`;
}

export function selectSpyfallLocation(
  locations: readonly SpyfallLocation[],
  random: RandomSource,
): SpyfallLocation {
  const location = locations[randomIndex(locations.length, random)];

  if (!location) {
    throw new Error('Selected Spyfall location does not exist');
  }

  if (location.roles.length === 0) {
    throw new Error(`Spyfall location has no roles: ${location.name}`);
  }

  return location;
}

export function assignSpyfallRoles(
  playerIds: readonly PlayerId[],
  location: SpyfallLocation,
  roundId: string,
  roundNumber: number,
  random: RandomSource,
): { spyUid: PlayerId; privateState: Record<PlayerId, SpyfallPrivateState> } {
  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error('Player IDs must be unique');
  }

  if (location.roles.length === 0) {
    throw new Error('The selected location must contain at least one role');
  }

  const shuffledPlayers = shuffle(playerIds, random);
  const shuffledRoles = shuffle(location.roles, random);
  const spyUid = shuffledPlayers[0];

  if (!spyUid) {
    throw new Error('Unable to select a Spy');
  }

  const privateState: Record<PlayerId, SpyfallPrivateState> = {};
  let roleIndex = 0;

  for (const playerId of shuffledPlayers) {
    if (playerId === spyUid) {
      privateState[playerId] = {
        isSpy: true,
        role: 'SPY',
        location: null,
        roundId,
        roundNumber,
      };
      continue;
    }

    const role = shuffledRoles[roleIndex % shuffledRoles.length];
    if (!role) {
      throw new Error('Unable to assign a location role');
    }

    privateState[playerId] = {
      isSpy: false,
      role,
      location: location.name,
      roundId,
      roundNumber,
    };
    roleIndex += 1;
  }

  return { spyUid, privateState };
}

export function createSpyfallRound(
  room: SpyfallRoom,
  locations: readonly SpyfallLocation[],
  now: number,
  random: RandomSource,
  durationSeconds = room.state.durationSeconds,
): SpyfallRoundPlan {
  const playerIds = Object.keys(room.players);
  if (playerIds.length < SPYFALL_MINIMUM_PLAYERS) {
    throw new RangeError(`ต้องมีผู้เล่นอย่างน้อย ${String(SPYFALL_MINIMUM_PLAYERS)} คน`);
  }

  const location = selectSpyfallLocation(locations, random);
  const roundNumber = room.state.roundNumber + 1;
  const roundId = createRoundId(now, random);
  const { spyUid, privateState } = assignSpyfallRoles(
    playerIds,
    location,
    roundId,
    roundNumber,
    random,
  );

  return {
    state: {
      status: 'playing',
      roundId,
      roundNumber,
      durationSeconds,
      startedAt: now,
      endsAt: now + durationSeconds * 1_000,
    },
    privateState,
    hostSecret: { roundId, spyUid, location: location.name },
  };
}

export function createSpyfallAccusation(
  state: SpyfallPlayingState,
  suspectUid: PlayerId,
  accusationId: string,
  now: number,
): SpyfallAccusationState {
  if (!suspectUid) {
    throw new Error('An accusation requires a suspect');
  }

  if (!accusationId) {
    throw new Error('An accusation requires an ID');
  }

  return {
    ...state,
    status: 'accusation',
    accusationId,
    suspectUid,
    accusedAt: now,
  };
}

export function createSpyfallAccusationId(now: number): string {
  if (!Number.isFinite(now) || now < 0) {
    throw new RangeError('Accusation timestamp must be a non-negative finite number');
  }

  return `a_${Math.floor(now).toString(ROUND_ID_RADIX)}`;
}

export function tallySpyfallVotes(
  playerIds: readonly PlayerId[],
  suspectUid: PlayerId,
  votes: Readonly<Record<PlayerId, SpyfallVote>>,
): SpyfallVoteTally {
  const eligibleVoterIds = playerIds.filter((playerId) => playerId !== suspectUid);
  const missingVoterIds = eligibleVoterIds.filter((playerId) => votes[playerId] === undefined);
  let yes = 0;
  let no = 0;

  for (const playerId of eligibleVoterIds) {
    const vote = votes[playerId];
    if (vote?.choice === 'yes') {
      yes += 1;
    } else if (vote?.choice === 'no') {
      no += 1;
    }
  }

  return {
    yes,
    no,
    eligibleVoterIds,
    missingVoterIds,
    unanimous: eligibleVoterIds.length > 0 && yes === eligibleVoterIds.length,
  };
}

export function checkSpyfallEndCondition(
  room: SpyfallRoom,
  event: SpyfallEndEvent,
): SpyfallResolution | null {
  const secret = room.hostSecret;

  switch (event.kind) {
    case 'timer':
      return room.state.status === 'playing' && event.now >= room.state.endsAt
        ? { winner: 'spy', reason: 'timeout' }
        : null;
    case 'host-ended':
      return { winner: 'spy', reason: 'host-ended' };
    case 'spy-guess':
      if (!secret) {
        throw new Error('Host secret is required to resolve a Spy guess');
      }
      return event.guessedLocation === secret.location
        ? { winner: 'spy', reason: 'spy-guessed-correctly' }
        : { winner: 'citizens', reason: 'spy-guessed-incorrectly' };
    case 'accusation':
      if (!event.tally.unanimous) {
        return null;
      }
      if (!secret) {
        throw new Error('Host secret is required to resolve an accusation');
      }
      return event.suspectUid === secret.spyUid
        ? { winner: 'citizens', reason: 'spy-accused' }
        : { winner: 'spy', reason: 'citizen-accused' };
  }
}

export function resumeSpyfallRound(
  state: SpyfallAccusationState,
  summary: { yes: number; no: number },
): SpyfallPlayingState {
  return {
    status: 'playing',
    roundId: state.roundId,
    roundNumber: state.roundNumber,
    durationSeconds: state.durationSeconds,
    startedAt: state.startedAt,
    endsAt: state.endsAt,
    lastVoteSummary: summary,
  };
}

export function formatSpyfallResult(room: SpyfallRoom, resolution: SpyfallResolution): string {
  const secret = room.hostSecret;
  const spyName = secret ? (room.players[secret.spyUid]?.name ?? 'ผู้เล่น') : 'ผู้เล่น';
  const location = secret?.location ?? '—';
  const guessedLocation = room.spyGuess?.location;

  switch (resolution.reason) {
    case 'timeout':
      return `หมดเวลา — Spy ชนะ • Spy คือ ${spyName} • สถานที่: ${location}`;
    case 'host-ended':
      return `Host จบรอบ • Spy คือ ${spyName} • สถานที่: ${location}`;
    case 'spy-guessed-correctly':
      return `Spy เดาถูก: ${location} — Spy ชนะ`;
    case 'spy-guessed-incorrectly':
      return `Spy เดาผิด (${guessedLocation ?? '—'}) • สถานที่คือ ${location} — ฝ่ายผู้เล่นชนะ`;
    case 'spy-accused': {
      const suspectName =
        room.state.status === 'accusation'
          ? (room.players[room.state.suspectUid]?.name ?? 'Spy')
          : spyName;
      return `จับ Spy สำเร็จ • ${suspectName} คือ Spy • สถานที่: ${location}`;
    }
    case 'citizen-accused':
      return `กล่าวหาผิดคน • Spy ชนะ • Spy คือ ${spyName} • สถานที่: ${location}`;
  }
}

export function createSpyfallResult(
  room: SpyfallRoom,
  resolution: SpyfallResolution,
  now: number,
): SpyfallResultPlan {
  if (room.state.status === 'lobby') {
    throw new Error('A Spyfall lobby cannot be resolved');
  }

  return {
    resolution,
    state: {
      ...room.state,
      status: 'result',
      winner: resolution.winner,
      resultText: formatSpyfallResult(room, resolution),
      endedAt: now,
    },
  };
}
