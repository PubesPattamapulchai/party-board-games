import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInsiderRound } from '../../src/games/insider/match';
import {
  finishInsiderMatchNow,
  openInsiderVoting,
  parseInsiderRoom,
  resetInsiderRoom,
  settleInsiderRound,
  skipInsiderRoundNow,
  startInsiderMatch,
  startNextInsiderRound,
  submitInsiderSignal,
  submitInsiderVote,
  subscribeInsiderRoom,
} from '../../src/shared/services/insiderService';
import { createRoom, joinRoom, removePlayer } from '../../src/shared/services/roomService';
import type {
  InsiderMatch,
  InsiderRoom,
  InsiderRoundState,
  InsiderState,
} from '../../src/shared/types/insider';
import { asUser, fakeDb } from '../support/fakeFirebase';

const random = vi.hoisted(() => ({ next: [] as number[] }));
vi.mock('../../src/shared/utils/random', () => ({ secureRandom: () => random.next.shift() ?? 0 }));

const T0 = 1_700_000_000_000;
const WORDS = Array.from({ length: 30 }, (_, index) => `คำ${String(index)}`);
const PLAYERS = ['host', 'a', 'b', 'c'];
const DONE = 'ส่งไปแล้ว หรือหมดเวลาแล้ว';
const HOST_ONLY = 'เฉพาะ Host เท่านั้นที่ทำได้';

beforeEach(() => {
  fakeDb.reset();
  random.next = [];
  vi.useFakeTimers({ toFake: ['Date'], now: T0 });
});
afterEach(() => {
  vi.useRealTimers();
});

const later = (milliseconds: number) => vi.setSystemTime(Date.now() + milliseconds);
const stateOf = (code: string) => fakeDb.read(`rooms/${code}/state`) as InsiderState;
const asHost = <T>(task: () => Promise<T>) => asUser('host', task);

function roundOf(code: string): InsiderRoundState {
  const state = stateOf(code);
  if (state.status === 'lobby' || state.status === 'result') throw new Error(`no round in ${state.status}`);
  return state;
}

async function openLobby(uids: readonly string[] = PLAYERS): Promise<string> {
  const { code } = await asHost(() => createRoom({ gameType: 'insider', hostName: 'host' }));
  for (const uid of uids.slice(1)) await asUser(uid, () => joinRoom(code, uid));
  return code;
}

/** Puts a room in round 1 with the given Master and Insider. */
async function seedRound(master: string, insider: string, scores?: Record<string, number>) {
  const code = await openLobby();
  const others = PLAYERS.filter((uid) => uid !== master);
  const match: InsiderMatch = {
    matchId: 'm', masterOrder: [master, ...others], loops: 1, totalRounds: 4,
    scores: scores ?? { host: 0, a: 0, b: 0, c: 0 },
  };
  const plan = createInsiderRound(match, 1, 'คำ0', T0, () => (others.indexOf(insider) + 0.5) / others.length);
  expect(plan.insiderUid).toBe(insider);
  fakeDb.write(`rooms/${code}/state`, plan.state);
  fakeDb.write(`rooms/${code}/private`, plan.privateState);
  fakeDb.write(`rooms/${code}/hostSecret`, { words: WORDS.slice(0, 4), roundId: plan.state.roundId, insiderUid: insider });
  return { code, roundId: plan.state.roundId, askers: others.filter((uid) => uid !== insider) };
}

async function openVote(code: string): Promise<string> {
  const { roundId, masterUid } = roundOf(code);
  await asUser(masterUid, () => submitInsiderSignal(code, roundId, true));
  await asHost(() => settleInsiderRound(code));
  await asHost(() => openInsiderVoting(code, roundId));
  const state = stateOf(code);
  if (state.status !== 'voting') throw new Error(`expected voting, got ${state.status}`);
  return state.voteId;
}

describe('one round', () => {
  it.each([
    ['host', 'a'],
    ['a', 'host'],
    ['a', 'b'],
  ])('finishes when the Master is %s and the Insider is %s', async (master, insider) => {
    const { code, askers } = await seedRound(master, insider);
    const voteId = await openVote(code);
    expect(stateOf(code)).toMatchObject({ secretWord: 'คำ0' });
    for (const uid of askers) await asUser(uid, () => submitInsiderVote(code, voteId, insider));
    await asUser(insider, () => submitInsiderVote(code, voteId, askers[0] ?? ''));
    await expect(asHost(() => settleInsiderRound(code))).resolves.toBe(true);
    expect(stateOf(code)).toMatchObject({
      status: 'roundResult',
      outcome: 'insider-identified',
      insiderUid: insider,
      match: { scores: { [askers[0] ?? '']: 1, [askers[1] ?? '']: 1, [insider]: 0, [master]: 0 } },
    });
  });

  it('goes straight to the result when the word was not found', async () => {
    const { code, roundId } = await seedRound('a', 'b');
    await asUser('a', () => submitInsiderSignal(code, roundId, false));
    await asHost(() => settleInsiderRound(code));
    const state = roundOf(code);
    expect(state).toMatchObject({ status: 'roundResult', outcome: 'word-not-found', match: { scores: { host: 0, a: 0, b: 0, c: 0 } } });
  });

  it('changes nothing while the round is still running', async () => {
    const { code } = await seedRound('a', 'b');
    await expect(asHost(() => settleInsiderRound(code))).resolves.toBe(false);
    expect(stateOf(code).status).toBe('questioning');
  });

  it('scores once when two Host tabs settle at the same time', async () => {
    const { code, askers } = await seedRound('a', 'b', { host: 2, a: 0, b: 1, c: 0 });
    const voteId = await openVote(code);
    for (const uid of askers) await asUser(uid, () => submitInsiderVote(code, voteId, 'b'));
    await asUser('b', () => submitInsiderVote(code, voteId, 'c'));
    const results = await asHost(() => Promise.all([settleInsiderRound(code), settleInsiderRound(code)]));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(roundOf(code).match.scores).toEqual({ host: 3, a: 0, b: 1, c: 1 });
  });

  it('counts only votes sent in time when the Host comes back late', async () => {
    const { code } = await seedRound('a', 'b');
    const voteId = await openVote(code);
    await asUser('c', () => submitInsiderVote(code, voteId, 'b'));
    later(10 * 60_000);
    await expect(asUser('b', () => submitInsiderVote(code, voteId, 'c'))).rejects.toThrow(DONE);
    await asHost(() => settleInsiderRound(code));
    expect(stateOf(code)).toMatchObject({ status: 'roundResult', votes: { c: 'b' }, match: { scores: { c: 1 } } });
  });

  it('uses the server clock, not the device clock, for deadlines', async () => {
    const { code, roundId } = await seedRound('a', 'b');
    fakeDb.setServerOffset(400_000); // the device is 400 seconds behind the server
    await expect(asUser('a', () => submitInsiderSignal(code, roundId, true))).rejects.toThrow(DONE);
    await expect(asHost(() => settleInsiderRound(code))).resolves.toBe(true);
  });
});

describe('sending twice', () => {
  it.each(['host', 'a'])('refuses a second answer from Master %s', async (master) => {
    const { code, roundId } = await seedRound(master, 'b');
    await asUser(master, () => submitInsiderSignal(code, roundId, true));
    await expect(asUser(master, () => submitInsiderSignal(code, roundId, false))).rejects.toThrow(DONE);
    expect(fakeDb.read(`rooms/${code}/insiderSignals/${roundId}`)).toBe(true);
  });

  it.each(['host', 'c'])('refuses a second vote from %s', async (voter) => {
    const { code } = await seedRound('a', 'b');
    const voteId = await openVote(code);
    await asUser(voter, () => submitInsiderVote(code, voteId, 'b'));
    await expect(asUser(voter, () => submitInsiderVote(code, voteId, voter === 'c' ? 'host' : 'c'))).rejects.toThrow(DONE);
    expect(fakeDb.read(`rooms/${code}/insiderVotes/${voteId}/${voter}`)).toBe('b');
  });

  it('holds the Host to the same voting rules, which the database does not enforce', async () => {
    const { code } = await seedRound('host', 'b');
    const voteId = await openVote(code);
    await expect(asHost(() => submitInsiderVote(code, voteId, 'b'))).rejects.toThrow('Master ไม่ได้โหวต');
    const other = await seedRound('a', 'b');
    const otherVote = await openVote(other.code);
    await expect(asHost(() => submitInsiderVote(other.code, otherVote, 'host'))).rejects.toThrow('เลือกผู้เล่นคนนี้ไม่ได้');
    await expect(asHost(() => submitInsiderVote(other.code, otherVote, 'a'))).rejects.toThrow('เลือกผู้เล่นคนนี้ไม่ได้');
  });

  it('lets only the Master answer', async () => {
    const { code, roundId } = await seedRound('a', 'b');
    await expect(asHost(() => submitInsiderSignal(code, roundId, true))).rejects.toThrow('เฉพาะ Master');
  });
});

describe('a match', () => {
  it('plays the worked example of the design to the end and back to the lobby', async () => {
    // Players A B C D of the design are host, a, b and c.
    const { code } = await seedRound('host', 'a');
    const play = async (votes: Record<string, string> | null) => {
      const { roundId, masterUid } = roundOf(code);
      if (votes) {
        const voteId = await openVote(code);
        for (const [uid, suspect] of Object.entries(votes)) await asUser(uid, () => submitInsiderVote(code, voteId, suspect));
        later(61_000);
      } else {
        await asUser(masterUid, () => submitInsiderSignal(code, roundId, false));
      }
      await asHost(() => settleInsiderRound(code));
      later(1_000);
    };
    const next = async (pick: number, master: string, insider: string) => {
      random.next = [pick];
      await asHost(() => startNextInsiderRound(code));
      expect(roundOf(code).masterUid).toBe(master);
      expect(fakeDb.read(`rooms/${code}/hostSecret/insiderUid`)).toBe(insider);
    };

    await play({ b: 'a', c: 'a', a: 'b' });
    await next(0.4, 'a', 'b');
    await play(null);
    await next(0, 'b', 'host');
    await play({ a: 'host', c: 'a', host: 'a' });
    await next(0, 'c', 'host');
    await play({ a: 'host', host: 'a' });

    expect(roundOf(code).match.scores).toEqual({ host: 2, a: 0, b: 1, c: 1 });
    await expect(asHost(() => startNextInsiderRound(code))).rejects.toThrow('เล่นครบทุกรอบแล้ว');
    await asHost(() => finishInsiderMatchNow(code));
    expect(stateOf(code)).toMatchObject({ status: 'result', roundNumber: 4 });
    await asHost(() => resetInsiderRoom(code));
    expect(stateOf(code)).toEqual({ status: 'lobby', roundNumber: 0 });
    for (const path of ['private', 'hostSecret', 'insiderVotes', 'insiderSignals', 'insiderVoteReceipts']) {
      expect(fakeDb.read(`rooms/${code}/${path}`)).toBeNull();
    }
  });

  it('starts from the lobby with everyone in the room and a word per round', async () => {
    const code = await openLobby();
    await asHost(() => startInsiderMatch(code, 2, WORDS));
    const state = roundOf(code);
    expect(state).toMatchObject({ status: 'questioning', roundNumber: 1, match: { loops: 2, totalRounds: 8 } });
    expect([...state.match.masterOrder].sort()).toEqual(['a', 'b', 'c', 'host']);
    expect(fakeDb.read(`rooms/${code}/hostSecret/words`)).toHaveLength(8);
    await expect(asHost(() => startInsiderMatch(code, 1, WORDS))).rejects.toThrow('แมตช์เริ่มไปแล้ว');
  });

  it('uses the next word of the match in the next round', async () => {
    const { code } = await seedRound('a', 'b');
    await asHost(() => skipInsiderRoundNow(code, roundOf(code).roundId));
    later(1_000);
    await asHost(() => startNextInsiderRound(code));
    const { masterUid } = roundOf(code);
    expect(fakeDb.read(`rooms/${code}/private/${masterUid}/secretWord`)).toBe('คำ1');
  });

  it('clears answers and votes of the previous round', async () => {
    const { code } = await seedRound('a', 'b');
    const voteId = await openVote(code);
    for (const uid of ['host', 'c']) await asUser(uid, () => submitInsiderVote(code, voteId, 'b'));
    later(61_000);
    await asHost(() => settleInsiderRound(code));
    await asHost(() => startNextInsiderRound(code));
    expect(fakeDb.read(`rooms/${code}/insiderVotes`)).toBeNull();
    expect(fakeDb.read(`rooms/${code}/insiderSignals`)).toBeNull();
  });

  it('can be ended early from a round result with the points so far', async () => {
    const { code, roundId } = await seedRound('a', 'b', { host: 1, a: 0, b: 0, c: 0 });
    await expect(asHost(() => finishInsiderMatchNow(code))).rejects.toThrow('เฉพาะตอนดูผลรอบ');
    await asHost(() => skipInsiderRoundNow(code, roundId));
    await asHost(() => finishInsiderMatchNow(code));
    expect(stateOf(code)).toMatchObject({ status: 'result', roundNumber: 1, match: { scores: { host: 1 } } });
  });
});

describe('skipping a round', () => {
  it('gives no points', async () => {
    const { code, roundId } = await seedRound('a', 'b');
    await asHost(() => skipInsiderRoundNow(code, roundId));
    expect(stateOf(code)).toMatchObject({ status: 'roundResult', outcome: 'round-skipped' });
  });

  it('is not possible once the Master said the word was found, even before the Host settles', async () => {
    const { code, roundId } = await seedRound('a', 'b');
    await asUser('a', () => submitInsiderSignal(code, roundId, true));
    await expect(asHost(() => skipInsiderRoundNow(code, roundId))).rejects.toThrow('ข้ามได้เฉพาะช่วงถาม');
    expect(stateOf(code).status).toBe('questioning');
  });

  it('is not possible once the word was found', async () => {
    const { code, roundId } = await seedRound('a', 'b');
    await asUser('a', () => submitInsiderSignal(code, roundId, true));
    await asHost(() => settleInsiderRound(code));
    await expect(asHost(() => skipInsiderRoundNow(code, roundId))).rejects.toThrow('ข้ามได้เฉพาะช่วงถาม');
    expect(stateOf(code).status).toBe('reveal');
  });
});

describe('who is in the room', () => {
  it('ignores a leftover record without a name', async () => {
    const code = await openLobby();
    fakeDb.write(`rooms/${code}/players/ghost`, { connected: false });
    await asHost(() => startInsiderMatch(code, 1, WORDS));
    expect(roundOf(code).match.masterOrder).not.toContain('ghost');
    const seen = await asUser('a', () => joinRoom(code, 'a'));
    expect(Object.keys(seen.players).sort()).toEqual(['a', 'b', 'c', 'host']);
  });

  it('lets the Host remove a player before the match', async () => {
    const code = await openLobby();
    await asHost(() => removePlayer(code, 'c'));
    expect(fakeDb.read(`rooms/${code}/players/c`)).toBeNull();
    await expect(asHost(() => removePlayer(code, 'host'))).rejects.toThrow('นำ Host ออกจากห้องไม่ได้');
  });

  it('keeps everyone in once the match has started', async () => {
    const { code } = await seedRound('a', 'b');
    await expect(asHost(() => removePlayer(code, 'c'))).rejects.toThrow('เฉพาะก่อนเริ่มเกม');
    expect(fakeDb.read(`rooms/${code}/players/c/name`)).toBe('c');
  });

  it('refuses Host actions from other players', async () => {
    const { code, roundId } = await seedRound('a', 'b');
    await expect(asUser('c', () => settleInsiderRound(code))).rejects.toThrow(HOST_ONLY);
    await expect(asUser('c', () => skipInsiderRoundNow(code, roundId))).rejects.toThrow(HOST_ONLY);
    await expect(asUser('c', () => removePlayer(code, 'a'))).rejects.toThrow(HOST_ONLY);
    const lobby = await openLobby();
    await expect(asUser('c', () => startInsiderMatch(lobby, 1, WORDS))).rejects.toThrow(HOST_ONLY);
  });
});

describe('what each device receives', () => {
  it('never hands the Host screen the secrets of the round', async () => {
    const { code } = await seedRound('a', 'b');
    const rooms: (InsiderRoom | null)[] = [];
    await asHost(() => {
      subscribeInsiderRoom(code, 'host', (room) => rooms.push(room))();
      return Promise.resolve();
    });
    const room = rooms.at(-1);
    expect(room?.state.status).toBe('questioning');
    expect(Object.keys(room?.private ?? {})).toEqual(['host']);
    expect(JSON.stringify(room)).not.toContain('คำ0');
    expect(room).not.toHaveProperty('hostSecret');
    expect(room).not.toHaveProperty('insiderVotes');
  });

  it('shows the Master’s answer and receipts to everyone, but not who was voted for', async () => {
    const { code } = await seedRound('a', 'b');
    const voteId = await openVote(code);
    await asUser('b', () => submitInsiderVote(code, voteId, 'host'));
    const rooms: (InsiderRoom | null)[] = [];
    await asUser('c', () => {
      subscribeInsiderRoom(code, 'c', (room) => rooms.push(room))();
      return Promise.resolve();
    });
    const room = rooms.at(-1);
    expect(room?.insiderVoteReceipts).toEqual({ [voteId]: { b: true } });
    expect(Object.values(room?.insiderSignals ?? {})).toEqual([true]);
    expect(room).not.toHaveProperty('insiderVotes');
  });

  it('reads a result without votes back as an empty list', async () => {
    const { code } = await seedRound('a', 'b');
    await openVote(code);
    later(61_000);
    await asHost(() => settleInsiderRound(code));
    expect(fakeDb.read(`rooms/${code}/state/votes`)).toBeNull();
    const raw = fakeDb.read(`rooms/${code}`) as Record<string, unknown>;
    expect(parseInsiderRoom(code, raw).state).toMatchObject({ status: 'roundResult', votes: {} });
  });

  it('explains that a room from the old version cannot be used', async () => {
    const code = await openLobby();
    fakeDb.write(`rooms/${code}/state`, { status: 'questioning', roundId: 'r', roundNumber: 1, playerIds: PLAYERS });
    const raw = fakeDb.read(`rooms/${code}`) as Record<string, unknown>;
    expect(() => parseInsiderRoom(code, raw)).toThrow('ห้องนี้สร้างจากเวอร์ชันเก่า กรุณาสร้างห้องใหม่');
  });
});
