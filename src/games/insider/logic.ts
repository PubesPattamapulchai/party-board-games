import type {
  InsiderPrivateState,
  InsiderQuestioningState,
  InsiderResultReason,
  InsiderRevealState,
  InsiderRole,
  InsiderRoom,
  InsiderVotingState,
  PlayerId,
} from '../../shared/types/room';
import { assignRoles } from '../../shared/utils/roleAssign';
import type { RandomSource } from '../../shared/utils/shuffle';
import {
  INSIDER_MAXIMUM_PLAYERS,
  INSIDER_MINIMUM_PLAYERS,
  INSIDER_QUESTION_DURATION_SECONDS,
  INSIDER_ROLE_META,
  INSIDER_VOTE_DURATION_SECONDS,
} from './data/config';
import type {
  InsiderResultPlan,
  InsiderRoleAssignments,
  InsiderRoundPlan,
  InsiderRoundVotes,
  InsiderVoteTally,
} from './types';

function assertTimestamp(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative finite timestamp`);
  }
}

function assertDuration(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive whole number of seconds`);
  }
}

function randomIndex(length: number, random: RandomSource): number {
  if (!Number.isSafeInteger(length) || length <= 0) {
    throw new RangeError('Cannot select from an empty collection');
  }

  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError('Random source must return a value from 0 (inclusive) to 1 (exclusive)');
  }

  return Math.floor(value * length);
}

function assertPlayerCount(playerIds: readonly PlayerId[]): void {
  if (
    playerIds.length < INSIDER_MINIMUM_PLAYERS ||
    playerIds.length > INSIDER_MAXIMUM_PLAYERS
  ) {
    throw new RangeError(
      `Insider requires ${String(INSIDER_MINIMUM_PLAYERS)}-${String(INSIDER_MAXIMUM_PLAYERS)} players`,
    );
  }

  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error('Player IDs must be unique');
  }
}

export function normalizeInsiderWords(source: string): string[] {
  return [...new Set(source.split(/[\n,]/u).map((word) => word.trim()).filter(Boolean))];
}

export function pickInsiderSecret(
  words: readonly string[],
  random: RandomSource,
): string {
  const normalizedWords = words.map((word) => word.trim()).filter(Boolean);
  const secretWord = normalizedWords[randomIndex(normalizedWords.length, random)];

  if (!secretWord) {
    throw new Error('A secret word could not be selected');
  }

  return secretWord;
}

export function assignInsiderRoles(
  playerIds: readonly PlayerId[],
  random: RandomSource,
): InsiderRoleAssignments {
  assertPlayerCount(playerIds);
  return assignRoles<InsiderRole>(
    playerIds,
    [
      { role: 'MASTER', count: 1 },
      { role: 'INSIDER', count: 1 },
      { role: 'CITIZEN', count: playerIds.length - 2 },
    ],
    random,
  );
}

export function createInsiderRoundId(now: number, random: RandomSource): string {
  assertTimestamp(now, 'Round time');
  const randomPart = randomIndex(0x1_0000_0000, random).toString(36).padStart(7, '0');
  return `insider_${Math.floor(now).toString(36)}_${randomPart}`;
}

export function createInsiderVoteId(now: number, random: RandomSource): string {
  assertTimestamp(now, 'Vote time');
  const randomPart = randomIndex(0x1_0000_0000, random).toString(36).padStart(7, '0');
  return `vote_${Math.floor(now).toString(36)}_${randomPart}`;
}

export function createInsiderRound(
  room: InsiderRoom,
  words: readonly string[],
  now: number,
  random: RandomSource,
  durationSeconds = INSIDER_QUESTION_DURATION_SECONDS,
): InsiderRoundPlan {
  assertTimestamp(now, 'Round start time');
  assertDuration(durationSeconds, 'Question duration');

  const playerIds = Object.keys(room.players);
  const assignments = assignInsiderRoles(playerIds, random);
  const secretWord = pickInsiderSecret(words, random);
  const roundNumber = room.state.roundNumber + 1;
  const roundId = createInsiderRoundId(now, random);
  const privateState: Record<PlayerId, InsiderPrivateState> = {};

  for (const playerId of playerIds) {
    const role = assignments[playerId];
    if (!role) {
      throw new Error(`Missing Insider role for player ${playerId}`);
    }

    const commonFields = {
      roleTh: INSIDER_ROLE_META[role].labelTh,
      roundId,
      roundNumber,
    };

    privateState[playerId] =
      role === 'CITIZEN'
        ? { ...commonFields, role, secretWord: null }
        : { ...commonFields, role, secretWord };
  }

  return {
    state: {
      status: 'questioning',
      roundId,
      roundNumber,
      assignedAt: now,
      playerIds,
      durationSeconds,
      startedAt: now,
      endsAt: now + durationSeconds * 1_000,
    },
    privateState,
    secretWord,
  };
}

export function createInsiderReveal(
  state: InsiderQuestioningState,
  secretWord: string,
  secretFound: boolean,
  now: number,
): InsiderRevealState {
  assertTimestamp(now, 'Reveal time');
  const normalizedWord = secretWord.trim();
  if (!normalizedWord) {
    throw new Error('Secret word is required for the reveal');
  }

  return {
    status: 'reveal',
    roundId: state.roundId,
    roundNumber: state.roundNumber,
    assignedAt: state.assignedAt,
    playerIds: state.playerIds,
    secretWord: normalizedWord,
    secretFound,
    revealedAt: now,
  };
}

export function createInsiderVoting(
  state: InsiderRevealState,
  voteId: string,
  now: number,
  durationSeconds = INSIDER_VOTE_DURATION_SECONDS,
): InsiderVotingState {
  assertTimestamp(now, 'Vote start time');
  assertDuration(durationSeconds, 'Vote duration');
  if (!voteId.trim()) {
    throw new Error('Vote ID is required');
  }

  return {
    ...state,
    status: 'voting',
    voteId,
    durationSeconds,
    startedAt: now,
    endsAt: now + durationSeconds * 1_000,
  };
}

export function tallyInsiderVotes(
  playerIds: readonly PlayerId[],
  votes: InsiderRoundVotes,
): InsiderVoteTally {
  const eligibleVoterIds = [...playerIds];
  const playerSet = new Set(playerIds);
  const counts: Record<PlayerId, number> = {};
  const missingVoterIds: PlayerId[] = [];

  for (const playerId of playerIds) {
    counts[playerId] = 0;
    const vote = votes[playerId];
    if (!vote) {
      missingVoterIds.push(playerId);
      continue;
    }
    if (!playerSet.has(vote.suspectUid)) {
      throw new Error(`Vote from ${playerId} targets a player outside the room`);
    }
    counts[vote.suspectUid] = (counts[vote.suspectUid] ?? 0) + 1;
  }

  const highestCount = Math.max(0, ...Object.values(counts));
  const tiedCandidateIds =
    highestCount === 0
      ? []
      : playerIds.filter((playerId) => counts[playerId] === highestCount);

  return {
    counts,
    eligibleVoterIds,
    missingVoterIds,
    tiedCandidateIds,
    ...(tiedCandidateIds.length === 1 ? { suspectedUid: tiedCandidateIds[0] } : {}),
  };
}

export function isInsiderVoteComplete(
  playerIds: readonly PlayerId[],
  receiptIds: readonly PlayerId[],
): boolean {
  const receipts = new Set(receiptIds);
  return playerIds.length > 0 && playerIds.every((playerId) => receipts.has(playerId));
}

export function shouldFinishInsiderVote(
  playerIds: readonly PlayerId[],
  receiptIds: readonly PlayerId[],
  endsAt: number,
  now: number,
): boolean {
  assertTimestamp(endsAt, 'Vote end time');
  assertTimestamp(now, 'Current time');
  return isInsiderVoteComplete(playerIds, receiptIds) || now >= endsAt;
}

function resolveInsiderReason(
  secretFound: boolean,
  insiderUid: PlayerId,
  tally: InsiderVoteTally,
): InsiderResultReason {
  if (!secretFound) {
    return 'word-not-found';
  }
  if (tally.tiedCandidateIds.length !== 1) {
    return 'vote-tied';
  }
  return tally.suspectedUid === insiderUid ? 'insider-identified' : 'insider-escaped';
}

export function createInsiderResult(
  state: InsiderVotingState,
  insiderUid: PlayerId,
  votes: InsiderRoundVotes,
  playerIds: readonly PlayerId[],
  now: number,
): InsiderResultPlan {
  assertTimestamp(now, 'Result time');
  if (!playerIds.includes(insiderUid)) {
    throw new Error('Insider must be an active room player');
  }

  const tally = tallyInsiderVotes(playerIds, votes);
  const reason = resolveInsiderReason(state.secretFound, insiderUid, tally);

  return {
    state: {
      status: 'result',
      roundId: state.roundId,
      roundNumber: state.roundNumber,
      assignedAt: state.assignedAt,
      playerIds: state.playerIds,
      secretWord: state.secretWord,
      secretFound: state.secretFound,
      revealedAt: state.revealedAt,
      voteId: state.voteId,
      winner: reason === 'insider-identified' ? 'commons' : 'insider',
      reason,
      insiderUid,
      ...(tally.suspectedUid ? { suspectedUid: tally.suspectedUid } : {}),
      tiedCandidateIds: tally.tiedCandidateIds,
      voteSummary: tally.counts,
      endedAt: now,
    },
  };
}
