import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRulesHarness, expectAllowed, expectDenied, type RulesHarness } from './harness';

const ROOM = 'rooms/ABCD';
const player = (name: string) => ({ name, isHost: name === 'host', connected: true, joinedAt: 1, assigned: false });

/** Host, a (Master), b (Insider) and c are in the match. z joined the room but is not in the match. */
function room(state: Record<string, unknown>): unknown {
  return {
    rooms: {
      ABCD: {
        gameType: 'insider',
        hostUid: 'host',
        createdAt: 1,
        players: { host: player('host'), a: player('a'), b: player('b'), c: player('c'), z: player('z') },
        state: {
          roundId: 'r1',
          roundNumber: 1,
          masterUid: 'a',
          endsAt: Date.now() + 60_000,
          match: { matchId: 'm', loops: 1, totalRounds: 4, scores: { host: 0, a: 0, b: 0, c: 0 } },
          ...state,
        },
        private: { a: { role: 'MASTER' }, b: { role: 'INSIDER' }, c: { role: 'CITIZEN' } },
        hostSecret: { roundId: 'r1', insiderUid: 'b', words: ['ช้าง'] },
        insiderVotes: { v0: { c: 'b' } },
      },
    },
  };
}
const questioning = () => room({ status: 'questioning' });
const voting = (changes: Record<string, unknown> = {}) => room({ status: 'voting', voteId: 'v1', ...changes });

let db: RulesHarness;
beforeAll(async () => {
  db = await createRulesHarness();
});
afterAll(() => db.close());

const signal = (uid: string, value: unknown, roundId = 'r1') =>
  db.as(uid).set(`${ROOM}/insiderSignals/${roundId}`, value);
const vote = (uid: string, suspect: unknown, { voteId = 'v1', voter = uid } = {}) =>
  db.as(uid).update(ROOM, {
    [`insiderVotes/${voteId}/${voter}`]: suspect,
    [`insiderVoteReceipts/${voteId}/${voter}`]: true,
  });

describe('the Master’s answer', () => {
  beforeEach(() => db.reset(questioning()));

  it.each([true, false])('accepts %s from the Master', async (found) => {
    await expectAllowed(signal('a', found));
    expect(await db.as('c').get(`${ROOM}/insiderSignals/r1`)).toBe(found);
  });

  it('is final', async () => {
    await signal('a', true);
    await expectDenied(signal('a', false));
  });

  it.each(['b', 'c', 'z'])('is refused from %s', (uid) => expectDenied(signal(uid, true)));
  it('is refused for another round', () => expectDenied(signal('a', true, 'r0')));
  it('must be true or false', () => expectDenied(signal('a', 'yes')));

  it('is refused after time runs out', async () => {
    await db.reset(room({ status: 'questioning', endsAt: Date.now() - 1 }));
    await expectDenied(signal('a', true));
  });

  it('is refused once voting has started', async () => {
    await db.reset(voting());
    await expectDenied(signal('a', true));
  });
});

describe('votes', () => {
  beforeEach(() => db.reset(voting()));

  it('accepts one vote with its receipt, from the Insider too', async () => {
    await expectAllowed(vote('b', 'c'));
    await expectAllowed(vote('c', 'b'));
    expect(await db.as('a').get(`${ROOM}/insiderVoteReceipts/v1`)).toEqual({ b: true, c: true });
    expect(await db.as('host').get(`${ROOM}/insiderVotes/v1`)).toEqual({ b: 'c', c: 'b' });
  });

  it('is final', async () => {
    await vote('b', 'c');
    await expectDenied(vote('b', 'host'));
  });

  it('refuses a vote for yourself', () => expectDenied(vote('b', 'b')));
  it('refuses a vote for the Master', () => expectDenied(vote('b', 'a')));
  it('refuses a vote for someone outside the match', () => expectDenied(vote('b', 'z')));
  it('refuses a vote that is not a player id', () => expectDenied(vote('b', { suspectUid: 'c' })));
  it('refuses a vote on behalf of someone else', () => expectDenied(vote('b', 'host', { voter: 'c' })));
  it('refuses a vote under another vote id', () => expectDenied(vote('b', 'c', { voteId: 'v2' })));
  it('refuses the Master', () => expectDenied(vote('a', 'b')));
  it('refuses someone in the room but not in the match', () => expectDenied(vote('z', 'b')));
  it('refuses a receipt from someone outside the match', () =>
    expectDenied(db.as('z').set(`${ROOM}/insiderVoteReceipts/v1/z`, true)));

  it('refuses votes after time runs out', async () => {
    await db.reset(voting({ endsAt: Date.now() - 1 }));
    await expectDenied(vote('b', 'c'));
  });

  it('refuses votes before voting starts', async () => {
    await db.reset(room({ status: 'reveal', voteId: 'v1' }));
    await expectDenied(vote('b', 'c'));
  });
});

describe('secrets and scores', () => {
  beforeEach(() => db.reset(voting()));

  it.each(['b', 'c'])('hides votes, the Host secret and other roles from %s', async (uid) => {
    await expectDenied(db.as(uid).get(`${ROOM}/insiderVotes/v0`));
    await expectDenied(db.as(uid).get(`${ROOM}/insiderVotes`));
    await expectDenied(db.as(uid).get(`${ROOM}/hostSecret`));
    await expectDenied(db.as(uid).get(`${ROOM}/private/a`));
  });

  it('lets the Host device read what it needs to judge', async () => {
    expect(await db.as('host').get(`${ROOM}/insiderVotes/v0`)).toEqual({ c: 'b' });
    expect(await db.as('host').get(`${ROOM}/hostSecret/insiderUid`)).toBe('b');
  });

  it('stops players from changing scores or roles', async () => {
    await expectDenied(db.as('b').set(`${ROOM}/state/match/scores/b`, 99));
    await expectDenied(db.as('c').set(`${ROOM}/private/c/role`, 'INSIDER'));
  });
});
