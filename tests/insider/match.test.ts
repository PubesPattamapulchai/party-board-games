import { describe, expect, it } from 'vitest';
import {
  beginInsiderVoting,
  createInsiderMatch,
  createInsiderRound,
  eligibleVoterIds,
  finishInsiderMatch,
  judgeInsider,
  masterForRound,
  needsSettling,
  normalizeInsiderWords,
  rankInsiderPlayers,
  scoreInsiderRound,
  skipInsiderRound,
  type InsiderEvidence,
} from '../../src/games/insider/match';
import type {
  InsiderMatch,
  InsiderQuestioningState,
  InsiderRevealState,
  InsiderRoundResultState,
  InsiderState,
  InsiderVotingState,
} from '../../src/shared/types/insider';

const T0 = 1_700_000_000_000;
const first = () => 0;
const last = () => 0.999;
const zero = { A: 0, B: 0, C: 0, D: 0 };
const match: InsiderMatch = {
  matchId: 'm',
  masterOrder: ['A', 'B', 'C', 'D'],
  loops: 1,
  totalRounds: 4,
  scores: zero,
};
const words = (count: number) => Array.from({ length: count }, (_, index) => `คำ${String(index)}`);

// Round 1 of the worked example: Master A, Insider B.
const questioning: InsiderQuestioningState = createInsiderRound(match, 1, 'ช้าง', T0, first).state;
const reveal: InsiderRevealState = {
  status: 'reveal', match, roundId: questioning.roundId, roundNumber: 1, masterUid: 'A',
  secretWord: 'ช้าง', revealedAt: T0 + 1_000,
};
const voting: InsiderVotingState = beginInsiderVoting(reveal, 'v1', T0 + 2_000);
const evidence = (changes: Partial<InsiderEvidence> = {}): InsiderEvidence => ({
  secretWord: 'ช้าง', insiderUid: 'B', votes: {}, ...changes,
});

describe('normalizeInsiderWords', () => {
  it('splits on lines and commas and drops blanks and duplicates', () => {
    expect(normalizeInsiderWords('ช้าง\n แมว ,ช้าง\n\n,หมา')).toEqual(['ช้าง', 'แมว', 'หมา']);
  });
});

describe('createInsiderMatch', () => {
  it('needs four different players', () => {
    expect(() => createInsiderMatch(['A', 'B', 'C'], 1, words(9), T0, first)).toThrow('ต้องมีผู้เล่นอย่างน้อย 4 คน');
    expect(() => createInsiderMatch(['A', 'B', 'C', 'C'], 1, words(9), T0, first)).toThrow();
  });

  it.each([0, 6, 1.5, Number.NaN])('refuses %s loops', (loops) => {
    expect(() => createInsiderMatch(['A', 'B', 'C', 'D'], loops, words(99), T0, first)).toThrow('1 ถึง 5 วน');
  });

  it('accepts five loops', () => {
    expect(createInsiderMatch(['A', 'B', 'C', 'D'], 5, words(20), T0, first).match.totalRounds).toBe(20);
  });

  it('says how many different words are missing', () => {
    const pasted = ['ช้าง', 'ช้าง', ' ช้าง ', '', 'แมว', 'หมา', 'นก', 'ปลา'];
    expect(() => createInsiderMatch(['A', 'B', 'C', 'D'], 2, pasted, T0, first)).toThrow('คลังคำลับขาดอีก 3 คำ');
  });

  it('makes everyone Master once per loop, in the same order each loop', () => {
    const plan = createInsiderMatch(['A', 'B', 'C', 'D', 'E'], 2, words(30), T0, () => 0.42);
    expect(plan.match.totalRounds).toBe(10);
    expect(plan.match.scores).toEqual({ A: 0, B: 0, C: 0, D: 0, E: 0 });
    const masters = Array.from({ length: 10 }, (_, index) => masterForRound(plan.match, index + 1));
    expect([...masters.slice(0, 5)].sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(masters.slice(5)).toEqual(masters.slice(0, 5));
  });

  it('draws one different word per round', () => {
    const plan = createInsiderMatch(['A', 'B', 'C', 'D', 'E'], 2, words(30), T0, () => 0.42);
    expect(plan.words).toHaveLength(10);
    expect(new Set(plan.words).size).toBe(10);
  });
});

describe('createInsiderRound', () => {
  it('gives the Master and Insider the word and never sends it to anyone else', () => {
    const plan = createInsiderRound(match, 2, 'แมว', T0, first);
    expect(plan.state).toMatchObject({ status: 'questioning', roundNumber: 2, masterUid: 'B', match });
    expect(plan.insiderUid).toBe('A');
    expect(plan.privateState.B).toMatchObject({ role: 'MASTER', secretWord: 'แมว' });
    expect(plan.privateState.A).toMatchObject({ role: 'INSIDER', secretWord: 'แมว' });
    expect(plan.privateState.C).toMatchObject({ role: 'CITIZEN', roundId: plan.state.roundId });
    expect(plan.privateState.C).not.toHaveProperty('secretWord');
    expect(plan.privateState.D).not.toHaveProperty('secretWord');
  });

  it('can pick any player except the Master as Insider', () => {
    expect(createInsiderRound(match, 1, 'แมว', T0, first).insiderUid).toBe('B');
    expect(createInsiderRound(match, 1, 'แมว', T0, last).insiderUid).toBe('D');
  });

  it('lasts five minutes', () => {
    expect(questioning.endsAt - questioning.startedAt).toBe(300_000);
  });

  it('refuses a round after the last one', () => {
    expect(() => createInsiderRound(match, 5, 'แมว', T0, first)).toThrow('เล่นครบทุกรอบแล้ว');
  });
});

describe('scoreInsiderRound', () => {
  it.each([
    ['caught', 'A', 'B', { C: 'B', D: 'B', B: 'C' }, 'insider-identified', { ...zero, C: 1, D: 1 }],
    ['wrong suspect', 'C', 'A', { B: 'A', D: 'B', A: 'B' }, 'insider-escaped', { ...zero, A: 1 }],
    ['tied', 'D', 'A', { B: 'A', A: 'B' }, 'vote-tied', { ...zero, A: 1 }],
    ['nobody voted', 'D', 'A', {}, 'vote-tied', { ...zero, A: 1 }],
  ])('%s', (_name, masterUid, insiderUid, votes, outcome, gained) => {
    expect(scoreInsiderRound({ match, masterUid, insiderUid, votes })).toEqual({ outcome, gained, votes });
  });

  it('ignores votes that break the rules', () => {
    // Master A votes, B votes for themselves, C votes for the Master, Z is not in the match.
    const votes = { A: 'B', B: 'B', C: 'A', D: 'B', Z: 'C' };
    expect(scoreInsiderRound({ match, masterUid: 'A', insiderUid: 'B', votes })).toEqual({
      outcome: 'insider-identified', gained: { ...zero, D: 1 }, votes: { D: 'B' },
    });
  });
});

describe('eligibleVoterIds', () => {
  it('is everyone but the Master', () => {
    expect(eligibleVoterIds(match, 'B')).toEqual(['A', 'C', 'D']);
  });
});

describe('judgeInsider while questioning', () => {
  it('reveals the word when the Master says it was found', () => {
    expect(judgeInsider(questioning, evidence({ signal: true }), T0 + 5_000)).toEqual({
      ...reveal, revealedAt: T0 + 5_000,
    });
  });

  it('ends the round with no points when the Master says it was not found', () => {
    expect(judgeInsider(questioning, evidence({ signal: false }), T0 + 5_000)).toMatchObject({
      status: 'roundResult', outcome: 'word-not-found', gained: zero, votes: {}, insiderUid: 'B',
      secretWord: 'ช้าง', match: { scores: zero },
    });
  });

  it('waits one extra second after time runs out, then counts it as not found', () => {
    expect(judgeInsider(questioning, evidence(), questioning.endsAt + 999)).toBeNull();
    expect(judgeInsider(questioning, evidence(), questioning.endsAt + 1_000)).toMatchObject({
      outcome: 'word-not-found',
    });
  });

  it('accepts a found word that arrived in time even when the Host returns late', () => {
    expect(judgeInsider(questioning, evidence({ signal: true }), questioning.endsAt + 600_000)).toMatchObject({
      status: 'reveal',
    });
  });
});

describe('judgeInsider while voting', () => {
  const all = { B: 'C', C: 'B', D: 'B' };

  it('lasts sixty seconds', () => {
    expect(voting.endsAt - voting.startedAt).toBe(60_000);
  });

  it('closes as soon as everyone has voted', () => {
    expect(judgeInsider(voting, evidence({ votes: all }), T0 + 3_000)).toMatchObject({
      status: 'roundResult', outcome: 'insider-identified', match: { scores: { ...zero, C: 1, D: 1 } },
    });
  });

  it('waits for a missing vote until time runs out', () => {
    const votes = { C: 'B', D: 'B' };
    expect(judgeInsider(voting, evidence({ votes }), voting.endsAt + 999)).toBeNull();
    expect(judgeInsider(voting, evidence({ votes }), voting.endsAt + 1_000)).toMatchObject({
      status: 'roundResult', gained: { ...zero, C: 1, D: 1 },
    });
  });

  it('adds the round to the points from earlier rounds', () => {
    const later = { ...voting, match: { ...match, scores: { A: 2, B: 1, C: 3, D: 0 } } };
    expect(judgeInsider(later, evidence({ votes: all }), T0 + 3_000)).toMatchObject({
      gained: { ...zero, C: 1, D: 1 }, match: { scores: { A: 2, B: 1, C: 4, D: 1 } },
    });
  });
});

describe('judgeInsider in other states', () => {
  const result = skipInsiderRound(questioning, evidence(), T0);
  it.each<InsiderState>([
    { status: 'lobby', roundNumber: 0 }, reveal, result, finishInsiderMatch(result, T0),
  ])('does nothing in $status', (state) => {
    expect(judgeInsider(state, evidence({ signal: true }), T0 + 10_000_000)).toBeNull();
  });
});

describe('a full match', () => {
  it('matches the worked example in the design: A 2, B 0, C 1, D 1 and B loses', () => {
    const rounds: { pick: () => number; insiderUid: string; found: boolean; votes: Record<string, string> }[] = [
      { pick: first, insiderUid: 'B', found: true, votes: { C: 'B', D: 'B', B: 'C' } },
      { pick: () => 0.4, insiderUid: 'C', found: false, votes: {} },
      { pick: first, insiderUid: 'A', found: true, votes: { B: 'A', D: 'B', A: 'B' } },
      { pick: first, insiderUid: 'A', found: true, votes: { B: 'A', A: 'B' } },
    ];
    let current = match;
    let ended: InsiderRoundResultState | undefined;
    rounds.forEach((round, index) => {
      const plan = createInsiderRound(current, index + 1, 'ช้าง', T0, round.pick);
      expect(plan.insiderUid).toBe(round.insiderUid);
      const proof: InsiderEvidence = {
        secretWord: 'ช้าง', insiderUid: plan.insiderUid, signal: round.found, votes: round.votes,
      };
      let state = judgeInsider(plan.state, proof, T0 + 1);
      if (state?.status === 'reveal') {
        const ballot = beginInsiderVoting(state, `v${String(index)}`, T0 + 2);
        state = judgeInsider(ballot, proof, ballot.endsAt + 1_000);
      }
      if (state?.status !== 'roundResult') throw new Error('round did not end');
      ended = state;
      current = state.match;
    });
    if (!ended) throw new Error('match did not end');
    const result = finishInsiderMatch(ended, T0 + 9);
    expect(result).toMatchObject({ status: 'result', roundNumber: 4, match: { scores: { A: 2, B: 0, C: 1, D: 1 } } });
    expect(rankInsiderPlayers(result.match)).toEqual([
      { playerId: 'A', score: 2, rank: 1, isLoser: false },
      { playerId: 'C', score: 1, rank: 2, isLoser: false },
      { playerId: 'D', score: 1, rank: 2, isLoser: false },
      { playerId: 'B', score: 0, rank: 4, isLoser: true },
    ]);
  });
});

describe('skipInsiderRound', () => {
  it('gives nobody points and keeps the totals', () => {
    const scores = { A: 1, B: 2, C: 0, D: 0 };
    expect(skipInsiderRound({ ...questioning, match: { ...match, scores } }, evidence({ signal: true }), T0)).toMatchObject({
      status: 'roundResult', outcome: 'round-skipped', gained: zero, match: { scores },
    });
  });
});

describe('rankInsiderPlayers', () => {
  const losers = (scores: Record<string, number>) =>
    rankInsiderPlayers({ ...match, scores }).filter((row) => row.isLoser).map((row) => [row.playerId, row.rank]);

  it('lets everyone on the lowest score lose together', () => {
    expect(losers({ A: 3, B: 1, C: 2, D: 1 })).toEqual([['B', 3], ['D', 3]]);
  });

  it('lets the whole room lose when every score is equal', () => {
    expect(losers({ A: 1, B: 1, C: 1, D: 1 })).toEqual([['A', 1], ['B', 1], ['C', 1], ['D', 1]]);
  });
});

describe('needsSettling', () => {
  const { roundId } = questioning;

  it('is true once the Master has answered this round, whatever the answer', () => {
    expect(needsSettling({ state: questioning }, T0)).toBe(false);
    expect(needsSettling({ state: questioning, insiderSignals: { [roundId]: false } }, T0)).toBe(true);
    expect(needsSettling({ state: questioning, insiderSignals: { other: true } }, T0)).toBe(false);
  });

  it('is true once every voter has a receipt', () => {
    const receipts = (ids: string[]) => ({ v1: Object.fromEntries(ids.map((id) => [id, true as const])) });
    expect(needsSettling({ state: voting, insiderVoteReceipts: receipts(['B', 'C']) }, T0)).toBe(false);
    expect(needsSettling({ state: voting, insiderVoteReceipts: receipts(['B', 'C', 'D']) }, T0)).toBe(true);
  });

  it('is true one second after time runs out', () => {
    expect(needsSettling({ state: voting }, voting.endsAt + 999)).toBe(false);
    expect(needsSettling({ state: voting }, voting.endsAt + 1_000)).toBe(true);
    expect(needsSettling({ state: questioning }, questioning.endsAt + 1_000)).toBe(true);
  });

  it('is false when the Host has to press something instead', () => {
    expect(needsSettling({ state: reveal }, T0 + 10_000_000)).toBe(false);
    expect(needsSettling({ state: { status: 'lobby', roundNumber: 0 } }, T0)).toBe(false);
  });
});
