import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRulesHarness, expectAllowed, expectDenied, type RulesHarness } from './harness';

const ROOM = 'rooms/ABCD';
const player = (name: string, alive = true) => ({
  name, isHost: name === 'host', connected: true, joinedAt: 1, assigned: true, alive, life: alive ? 'alive' : 'dead',
});
const awake = (kind: string) => ({ active: true, state: 'act', night: 1, phaseId: 'p1', behavior: { kind } });
const asleep = { active: false, state: 'sleep', night: 1, phaseId: 'p1' };
const role = (cat: string) => ({ cat, name: cat });

/** wolf is awake, villager sleeps, dead is out of the game, z never joined. */
const room = (state: Record<string, unknown>, wolfTurn: unknown = awake('werewolf')) => ({
  rooms: {
    ABCD: {
      gameType: 'werewolf',
      hostUid: 'host',
      createdAt: 1,
      players: { host: player('host'), wolf: player('wolf'), villager: player('villager'), dead: player('dead', false) },
      private: {
        wolf: { role: role('Werewolves'), turn: wolfTurn },
        villager: { role: role('Villagers'), turn: asleep },
        dead: { role: role('Werewolves'), turn: { active: false, state: 'eliminated' } },
      },
      state,
    },
  },
});
const night = { status: 'night', phase: 'night', night: 1, phaseId: 'p1' };

let db: RulesHarness;
beforeAll(async () => {
  db = await createRulesHarness();
});
afterAll(() => db.close());

describe('the wolf chat', () => {
  beforeEach(() => db.reset(room(night)));
  const say = (
    uid: string,
    { text = 'ฆ่าใครดี', phase = 'p1', channel = 'werewolves', sender = uid }: {
      text?: string | number; phase?: string; channel?: string; sender?: string;
    } = {},
  ) =>
    db.as(uid).set(`${ROOM}/teamChat/1/${phase}/${channel}/m1`, { senderUid: sender, text, createdAt: 1 });
  const point = (uid: string, phase = 'p1') =>
    db.as(uid).set(`${ROOM}/teamSignals/1/${phase}/werewolves/${uid}`, { target: 'villager', updatedAt: 1 });

  it('accepts messages and signals from a wolf who is awake', async () => {
    await expectAllowed(say('wolf'));
    await expectAllowed(point('wolf'));
    expect(await db.as('wolf').get(`${ROOM}/teamChat/1/p1/werewolves/m1/text`)).toBe('ฆ่าใครดี');
  });

  it.each(['villager', 'dead', 'z'])('refuses %s', async (uid) => {
    await expectDenied(say(uid));
    await expectDenied(point(uid));
  });

  it('refuses another phase, another channel and another sender', async () => {
    await expectDenied(say('wolf', { phase: 'p0' }));
    await expectDenied(point('wolf', 'p0'));
    await expectDenied(say('wolf', { channel: 'other' }));
    await expectDenied(say('wolf', { sender: 'villager' }));
  });

  it('accepts at most 180 characters of text', async () => {
    await expectDenied(say('wolf', { text: 'x'.repeat(181) }));
    await expectDenied(say('wolf', { text: 5 }));
    await expectAllowed(say('wolf', { text: 'x'.repeat(180) }));
  });

  it('refuses other roles that are awake', async () => {
    await db.reset(room(night, awake('seer')));
    await expectDenied(say('wolf'));
    await expectDenied(point('wolf'));
  });

  it('stays hidden from villagers', () => expectDenied(db.as('villager').get(`${ROOM}/teamChat/1/p1/werewolves`)));
});

describe('night actions', () => {
  beforeEach(() => db.reset(room(night)));
  const act = (uid: string, phase = 'p1', owner = uid) =>
    db.as(uid).set(`${ROOM}/actions/1/${phase}/${owner}`, { selected: ['villager'], skipped: false, submittedAt: 1 });

  it('accepts one action from a player who is awake', async () => {
    await expectAllowed(act('wolf'));
    await expectDenied(act('wolf'));
  });

  it.each(['villager', 'dead', 'z'])('refuses %s', (uid) => expectDenied(act(uid)));

  it('refuses another phase and another player', async () => {
    await expectDenied(act('wolf', 'p0'));
    await expectDenied(act('wolf', 'p1', 'villager'));
  });

  it('refuses actions during the day', async () => {
    await db.reset(room({ status: 'dayDiscussion', phase: 'dayDiscussion', night: 1 }));
    await expectDenied(act('wolf'));
  });
});

describe('votes', () => {
  const nominate = (uid: string, voteId = 'v1') =>
    db.as(uid).set(`${ROOM}/votes/${voteId}/${uid}`, { target: 'wolf', submittedAt: 1 });
  const confirm = (uid: string, confirmId = 'c1') =>
    db.as(uid).set(`${ROOM}/confirmVotes/${confirmId}/${uid}`, { choice: 'pardon', submittedAt: 1 });
  const voting = (stage: string) => room({ status: 'voting', phase: 'voting', stage, night: 1, voteId: 'v1', confirmId: 'c1' });

  it('accepts one nomination from each living player', async () => {
    await db.reset(voting('nomination'));
    await expectAllowed(nominate('villager'));
    await expectDenied(nominate('villager'));
    await expectDenied(nominate('dead'));
    await expectDenied(nominate('z'));
    await expectDenied(nominate('wolf', 'v0'));
  });

  it('accepts one confirmation from each living player', async () => {
    await db.reset(voting('confirmation'));
    await expectAllowed(confirm('villager'));
    await expectDenied(confirm('villager'));
    await expectDenied(confirm('dead'));
    await expectDenied(confirm('z'));
    await expectDenied(confirm('wolf', 'c0'));
  });

  it('refuses votes in the wrong stage', async () => {
    await db.reset(voting('confirmation'));
    await expectDenied(nominate('villager'));
    await db.reset(voting('nomination'));
    await expectDenied(confirm('villager'));
  });
});
