import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRulesHarness, expectAllowed, expectDenied, type RulesHarness } from './harness';

const ROOM = 'rooms/ABCD';
const player = (name: string) => ({ name, isHost: name === 'host', connected: true, joinedAt: 1, assigned: true });

/** a is the Spy and not the Host. */
function room(state: Record<string, unknown> = {}): unknown {
  const seat = (isSpy: boolean) => ({ isSpy, role: isSpy ? 'SPY' : 'ลูกค้า', roundId: 'r1', roundNumber: 1 });
  return {
    rooms: {
      ABCD: {
        gameType: 'spyfall',
        hostUid: 'host',
        createdAt: 1,
        players: { host: player('host'), a: player('a'), b: player('b') },
        state: { status: 'playing', roundId: 'r1', roundNumber: 1, endsAt: Date.now() + 60_000, ...state },
        private: { host: seat(false), a: seat(true), b: seat(false) },
      },
    },
  };
}

let db: RulesHarness;
beforeAll(async () => {
  db = await createRulesHarness();
});
afterAll(() => db.close());

describe('the Spy’s guess', () => {
  beforeEach(() => db.reset(room()));
  const guess = (uid: string, changes: Record<string, unknown> = {}) =>
    db.as(uid).set(`${ROOM}/spyGuess`, { uid, location: 'ธนาคาร', roundId: 'r1', submittedAt: 1, ...changes });

  it('is accepted from a Spy who is not the Host', async () => {
    await expectAllowed(guess('a'));
    expect(await db.as('host').get(`${ROOM}/spyGuess/location`)).toBe('ธนาคาร');
  });

  it('is final', async () => {
    await guess('a');
    await expectDenied(guess('a', { location: 'โรงเรียน' }));
  });

  it('is refused from anyone else', async () => {
    await expectDenied(guess('b'));
    await expectDenied(guess('z'));
  });

  it('is refused in another name or for another round', async () => {
    await expectDenied(guess('a', { uid: 'b' }));
    await expectDenied(guess('a', { roundId: 'r0' }));
  });

  it('is refused during an accusation and after time runs out', async () => {
    await db.reset(room({ status: 'accusation' }));
    await expectDenied(guess('a'));
    await db.reset(room({ endsAt: Date.now() - 1 }));
    await expectDenied(guess('a'));
  });

  it('is refused from the Spy of an earlier round', async () => {
    await db.reset(room({ roundId: 'r2' }));
    await expectDenied(guess('a', { roundId: 'r2' }));
  });
});

describe('accusation votes', () => {
  beforeEach(() => db.reset(room({ status: 'accusation', accusationId: 'x1', suspectUid: 'a' })));
  const vote = (uid: string, choice: unknown = 'yes', accusationId = 'x1') =>
    db.as(uid).set(`${ROOM}/spyVotes/${accusationId}/${uid}`, { choice, submittedAt: 1 });

  it('accepts one yes or no from each other player', async () => {
    await expectAllowed(vote('b'));
    await expectDenied(vote('b', 'no'));
    await expectAllowed(vote('host', 'no'));
  });

  it('refuses the accused, strangers, other answers and other accusations', async () => {
    await expectDenied(vote('a'));
    await expectDenied(vote('z'));
    await expectDenied(vote('b', 'maybe'));
    await expectDenied(vote('b', 'yes', 'x0'));
  });

  it('refuses votes when nobody is accused', async () => {
    await db.reset(room());
    await expectDenied(vote('b'));
  });
});
