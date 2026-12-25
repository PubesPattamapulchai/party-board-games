import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { createRulesHarness, expectAllowed, expectDenied, type RulesHarness } from './harness';

const PLAYERS = 'rooms/ABCD/players';
const newcomer = { name: 'ใหม่', isHost: false, connected: true, joinedAt: 1, assigned: false };
const dead = { ...newcomer, name: 'a', life: 'dead', alive: false };

const room = (status: string) => ({
  rooms: {
    ABCD: {
      gameType: 'werewolf',
      hostUid: 'host',
      createdAt: 1,
      state: { status },
      players: { host: { ...newcomer, name: 'host', isHost: true }, a: dead, b: { ...newcomer, name: 'b' } },
    },
  },
});

let db: RulesHarness;
beforeAll(async () => {
  db = await createRulesHarness();
});
afterAll(() => db.close());

const join = (changes: Record<string, unknown> = {}) => db.as('z').set(`${PLAYERS}/z`, { ...newcomer, ...changes });

describe('a new player', () => {
  it.each(['lobby', 'result'])('can join in %s', async (status) => {
    await db.reset(room(status));
    await expectAllowed(join());
  });

  it.each(['night', 'voting', 'questioning', 'roundResult', 'playing'])('cannot join in %s', async (status) => {
    await db.reset(room(status));
    await expectDenied(join());
  });

  it.each([
    ['as Host', { isHost: true }],
    ['without a name', { name: '' }],
    ['with a name that is not text', { name: 5 }],
    ['with a name over 40 characters', { name: 'x'.repeat(41) }],
    ['already dead', { alive: false }],
  ])('cannot join %s', async (_name, changes) => {
    await db.reset(room('lobby'));
    await expectDenied(join(changes));
  });

  it('can use a name of 40 characters', async () => {
    await db.reset(room('lobby'));
    await expectAllowed(join({ name: 'x'.repeat(40) }));
  });

  it('cannot leave a record with only a connection', async () => {
    await db.reset(room('lobby'));
    await expectDenied(db.as('z').set(`${PLAYERS}/z/connected`, false));
  });
});

describe('a player in the room', () => {
  beforeEach(() => db.reset(room('night')));

  it('cannot come back to life', async () => {
    await expectDenied(db.as('a').update(`${PLAYERS}/a`, { alive: true }));
    await expectDenied(db.as('a').update(`${PLAYERS}/a`, { life: 'alive' }));
  });

  it('cannot become Host', () => expectDenied(db.as('b').set(`${PLAYERS}/b/isHost`, true)));
  it('cannot change someone else', () => expectDenied(db.as('b').set(`${PLAYERS}/a/name`, 'x')));

  it('can change name and connection during a game', async () => {
    await expectAllowed(db.as('b').update(`${PLAYERS}/b`, { name: 'บี', connected: false }));
    await expectAllowed(db.as('a').set(`${PLAYERS}/a/connected`, false));
  });

  it('can leave before a game but not during one', async () => {
    await expectDenied(db.as('b').set(`${PLAYERS}/b`, null));
    await db.reset(room('lobby'));
    await expectAllowed(db.as('b').set(`${PLAYERS}/b`, null));
  });
});
