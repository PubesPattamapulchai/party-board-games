import type {
  InsiderMatch,
  InsiderOutcome,
  InsiderPrivateState,
  InsiderQuestioningState,
  InsiderResultState,
  InsiderRevealState,
  InsiderRoom,
  InsiderRoundResultState,
  InsiderRoundState,
  InsiderState,
  InsiderVotingState,
} from '../../shared/types/insider';
import type { PlayerId, RoomId } from '../../shared/types/room';
import { shuffle, type RandomSource } from '../../shared/utils/shuffle';
import {
  INSIDER_LOOP_LIMITS,
  INSIDER_MATCH_MINIMUM_PLAYERS,
  INSIDER_QUESTION_DURATION_SECONDS,
  INSIDER_SETTLE_GRACE_MS,
  INSIDER_VOTE_DURATION_SECONDS,
} from './data/config';

/** Everything the Host device knows about the current round. */
export interface InsiderEvidence {
  secretWord: string;
  insiderUid: PlayerId;
  signal?: boolean;
  votes: Record<PlayerId, PlayerId>;
}

export interface InsiderStanding {
  playerId: PlayerId;
  score: number;
  rank: number;
  isLoser: boolean;
}

export interface InsiderRoundPlan {
  state: InsiderQuestioningState;
  privateState: Record<PlayerId, InsiderPrivateState>;
  insiderUid: PlayerId;
}

export function normalizeInsiderWords(source: string): string[] {
  return [...new Set(source.split(/[\n,]/u).map((word) => word.trim()).filter(Boolean))];
}

export function createInsiderId(prefix: string, now: number, random: RandomSource): RoomId {
  const suffix = Math.floor(random() * 0x1_0000_0000).toString(36).padStart(7, '0');
  return `${prefix}_${Math.floor(now).toString(36)}_${suffix}`;
}

export function createInsiderMatch(
  playerIds: readonly PlayerId[],
  loops: number,
  words: readonly string[],
  now: number,
  random: RandomSource,
): { match: InsiderMatch; words: string[] } {
  if (playerIds.length < INSIDER_MATCH_MINIMUM_PLAYERS) {
    throw new RangeError(`ต้องมีผู้เล่นอย่างน้อย ${String(INSIDER_MATCH_MINIMUM_PLAYERS)} คน`);
  }
  if (new Set(playerIds).size !== playerIds.length) {
    throw new Error('รายชื่อผู้เล่นซ้ำกัน');
  }
  const { min, max } = INSIDER_LOOP_LIMITS;
  if (!Number.isSafeInteger(loops) || loops < min || loops > max) {
    throw new RangeError(`เลือกได้ ${String(min)} ถึง ${String(max)} วน`);
  }

  const totalRounds = playerIds.length * loops;
  const deck = normalizeInsiderWords(words.join('\n'));
  if (deck.length < totalRounds) {
    throw new Error(`คลังคำลับขาดอีก ${String(totalRounds - deck.length)} คำ`);
  }

  return {
    match: {
      matchId: createInsiderId('match', now, random),
      masterOrder: shuffle(playerIds, random),
      loops,
      totalRounds,
      scores: Object.fromEntries(playerIds.map((playerId) => [playerId, 0])),
    },
    words: shuffle(deck, random).slice(0, totalRounds),
  };
}

export function masterForRound(match: InsiderMatch, roundNumber: number): PlayerId {
  const masterUid = match.masterOrder[(roundNumber - 1) % match.masterOrder.length];
  if (!masterUid) throw new Error('ไม่พบ Master ของรอบนี้');
  return masterUid;
}

export function eligibleVoterIds(match: InsiderMatch, masterUid: PlayerId): PlayerId[] {
  return match.masterOrder.filter((playerId) => playerId !== masterUid);
}

export function createInsiderRound(
  match: InsiderMatch,
  roundNumber: number,
  secretWord: string,
  now: number,
  random: RandomSource,
): InsiderRoundPlan {
  if (roundNumber > match.totalRounds) throw new Error('เล่นครบทุกรอบแล้ว');

  const masterUid = masterForRound(match, roundNumber);
  const candidates = eligibleVoterIds(match, masterUid);
  const insiderUid = candidates[Math.floor(random() * candidates.length)];
  if (!insiderUid) throw new Error('สุ่ม Insider ไม่สำเร็จ');

  const roundId = createInsiderId('round', now, random);
  const privateState = Object.fromEntries(
    match.masterOrder.map((playerId): [PlayerId, InsiderPrivateState] => {
      if (playerId === masterUid) return [playerId, { roundId, roundNumber, role: 'MASTER', secretWord }];
      if (playerId === insiderUid) return [playerId, { roundId, roundNumber, role: 'INSIDER', secretWord }];
      return [playerId, { roundId, roundNumber, role: 'CITIZEN' }];
    }),
  );

  return {
    state: {
      status: 'questioning',
      match,
      roundId,
      roundNumber,
      masterUid,
      startedAt: now,
      endsAt: now + INSIDER_QUESTION_DURATION_SECONDS * 1_000,
    },
    privateState,
    insiderUid,
  };
}

/** Works out the round from the votes. Votes that break the rules are dropped, never counted. */
export function scoreInsiderRound(round: {
  match: InsiderMatch;
  masterUid: PlayerId;
  insiderUid: PlayerId;
  votes: Record<PlayerId, PlayerId>;
}): { outcome: InsiderOutcome; gained: Record<PlayerId, number>; votes: Record<PlayerId, PlayerId> } {
  const { match, masterUid, insiderUid } = round;
  const players = eligibleVoterIds(match, masterUid);
  const votes: Record<PlayerId, PlayerId> = {};
  const counts = new Map<PlayerId, number>();

  for (const voterId of players) {
    const suspectUid = round.votes[voterId];
    if (suspectUid === undefined || suspectUid === voterId || !players.includes(suspectUid)) continue;
    votes[voterId] = suspectUid;
    counts.set(suspectUid, (counts.get(suspectUid) ?? 0) + 1);
  }

  const highest = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, count]) => count === highest).map(([playerId]) => playerId);
  const outcome: InsiderOutcome =
    leaders.length !== 1
      ? 'vote-tied'
      : leaders[0] === insiderUid
        ? 'insider-identified'
        : 'insider-escaped';

  const earnsPoint = (playerId: PlayerId): boolean =>
    outcome === 'insider-identified' ? votes[playerId] === insiderUid : playerId === insiderUid;
  const gained = Object.fromEntries(
    match.masterOrder.map((playerId) => [playerId, earnsPoint(playerId) ? 1 : 0]),
  );
  return { outcome, gained, votes };
}

function endRound(
  state: InsiderRoundState,
  evidence: InsiderEvidence,
  now: number,
  score: { outcome: InsiderOutcome; gained?: Record<PlayerId, number>; votes?: Record<PlayerId, PlayerId> },
): InsiderRoundResultState {
  const { match, roundId, roundNumber, masterUid } = state;
  const gained = Object.fromEntries(
    match.masterOrder.map((playerId) => [playerId, score.gained?.[playerId] ?? 0]),
  );
  const scores = Object.fromEntries(
    match.masterOrder.map((playerId) => [playerId, (match.scores[playerId] ?? 0) + (gained[playerId] ?? 0)]),
  );
  return {
    status: 'roundResult',
    match: { ...match, scores },
    roundId,
    roundNumber,
    masterUid,
    secretWord: evidence.secretWord,
    insiderUid: evidence.insiderUid,
    outcome: score.outcome,
    votes: score.votes ?? {},
    gained,
    endedAt: now,
  };
}

/** The grace second lets votes that the server accepted in time reach the Host device. */
function isOverdue(endsAt: number, now: number): boolean {
  return now >= endsAt + INSIDER_SETTLE_GRACE_MS;
}

/** The only place that decides a round. Returns null when nothing should change yet. */
export function judgeInsider(
  state: InsiderState,
  evidence: InsiderEvidence,
  now: number,
): InsiderState | null {
  if (state.status === 'questioning') {
    if (evidence.signal === true) {
      const { match, roundId, roundNumber, masterUid } = state;
      return {
        status: 'reveal', match, roundId, roundNumber, masterUid,
        secretWord: evidence.secretWord, revealedAt: now,
      };
    }
    return evidence.signal === false || isOverdue(state.endsAt, now)
      ? endRound(state, evidence, now, { outcome: 'word-not-found' })
      : null;
  }

  if (state.status === 'voting') {
    const score = scoreInsiderRound({ ...state, ...evidence });
    const everyoneVoted = eligibleVoterIds(state.match, state.masterUid).every(
      (playerId) => score.votes[playerId] !== undefined,
    );
    return everyoneVoted || isOverdue(state.endsAt, now) ? endRound(state, evidence, now, score) : null;
  }

  return null;
}

/** True when the round can move on without anyone pressing a button. */
export function needsSettling(
  room: Pick<InsiderRoom, 'state' | 'insiderSignals' | 'insiderVoteReceipts'>,
  now: number,
): boolean {
  const { state } = room;
  if (state.status === 'questioning') {
    return room.insiderSignals?.[state.roundId] !== undefined || isOverdue(state.endsAt, now);
  }
  if (state.status === 'voting') {
    const receipts = room.insiderVoteReceipts?.[state.voteId] ?? {};
    return (
      eligibleVoterIds(state.match, state.masterUid).every((playerId) => receipts[playerId]) ||
      isOverdue(state.endsAt, now)
    );
  }
  return false;
}

export function skipInsiderRound(
  state: InsiderQuestioningState,
  evidence: InsiderEvidence,
  now: number,
): InsiderRoundResultState {
  return endRound(state, evidence, now, { outcome: 'round-skipped' });
}

export function beginInsiderVoting(
  state: InsiderRevealState,
  voteId: RoomId,
  now: number,
): InsiderVotingState {
  const { match, roundId, roundNumber, masterUid, secretWord } = state;
  return {
    status: 'voting', match, roundId, roundNumber, masterUid, secretWord, voteId,
    startedAt: now,
    endsAt: now + INSIDER_VOTE_DURATION_SECONDS * 1_000,
  };
}

export function finishInsiderMatch(state: InsiderRoundResultState, now: number): InsiderResultState {
  return { status: 'result', match: state.match, roundNumber: state.roundNumber, endedAt: now };
}

export function rankInsiderPlayers(match: InsiderMatch): InsiderStanding[] {
  const scoreOf = (playerId: PlayerId): number => match.scores[playerId] ?? 0;
  const scores = match.masterOrder.map(scoreOf);
  const lowest = Math.min(...scores);
  return [...match.masterOrder]
    .sort((left, right) => scoreOf(right) - scoreOf(left))
    .map((playerId) => {
      const score = scoreOf(playerId);
      return {
        playerId,
        score,
        rank: 1 + scores.filter((other) => other > score).length,
        isLoser: score === lowest,
      };
    });
}
