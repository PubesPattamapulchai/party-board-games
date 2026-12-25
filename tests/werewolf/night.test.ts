import { beforeEach, describe, expect, it } from 'vitest';
import { processWerewolfNightStep } from '../../src/games/werewolf/logic';
import type {
  WerewolfNightActionStep,
  WerewolfNightResolution,
  WerewolfPlayer,
  WerewolfPrivateState,
} from '../../src/shared/types/room';
import { fakeDb } from '../support/fakeFirebase';
import { playWerewolf } from '../support/werewolf';

const SEVEN = ['host', 'a', 'b', 'c', 'd', 'e', 'f'];
const PRESET_7 = [
  'Villagers|Villager', 'Villagers|Villager', 'Villagers|Villager',
  'Werewolves|Werewolf', 'Werewolves|Werewolf', 'Villagers|Seer', 'Villagers|Bodyguard',
];

beforeEach(() => {
  fakeDb.reset();
});

const resolutionOf = (code: string) =>
  fakeDb.read(`rooms/${code}/engine/nightResolution`) as WerewolfNightResolution;

describe('two Werewolves', () => {
  it.each([
    ['disagree', true],
    ['do not answer', false],
  ])('kill nobody and the night goes on when they %s', async (_name, answer) => {
    const game = await playWerewolf(PRESET_7, SEVEN);
    const [first = '', second = ''] = game.who('Werewolf');
    const [victim = '', other = ''] = game.who('Villager');
    if (answer) {
      await game.act(first, [victim]);
      await game.act(second, [other]);
    }
    await game.advance();
    expect(resolutionOf(game.code)).not.toHaveProperty('wolfTarget');
    await game.advance();
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'dayDiscussion' });
    expect((await game.screen('host')).text).toContain('คืนนี้ไม่มีผู้ถูกกำจัด');
  });

  it('wake up once, together, and their shared victim dies', async () => {
    const game = await playWerewolf(PRESET_7, SEVEN);
    const wolves = game.who('Werewolf');
    const [victim = ''] = game.who('Villager');
    expect(game.state()).toMatchObject({ phase: 'night', total: 3 });
    for (const wolf of wolves) await game.act(wolf, [victim]);
    await game.advance();
    await game.advance();
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'dayDiscussion', morningDeathIds: [victim] });
  });
});

describe('different wolf roles in one night', () => {
  const role = (name: string) => ({ key: `Werewolves|${name}`, name, th: name, cat: 'Werewolves', action: '', ability: '' });
  const secret = (name: string): WerewolfPrivateState => ({
    life: 'alive', revealed: false, role: role(name), resources: {}, turn: { active: false, state: 'lobby' },
  });
  const person = (name: string): WerewolfPlayer => ({
    name, isHost: false, connected: true, joinedAt: 1, assigned: true, life: 'alive', alive: true, revealed: false,
  });
  const step = (name: string, actorIds: string[]): WerewolfNightActionStep => ({
    phaseId: name, roleKey: `Werewolves|${name}`, roleName: name, roleTh: name, action: '', actorIds,
    behavior: { kind: 'werewolf', targetCount: 1, optional: false, allowSelf: false, prompt: '' },
  });
  const players = { w: person('w'), cub: person('cub'), v: person('v'), x: person('x') };
  const secrets = { w: secret('Werewolf'), cub: secret('Wolf Cub') };
  const empty: WerewolfNightResolution = {
    night: 1, protectedPlayerIds: [], witchSaved: false, witchKillIds: [], extraKillIds: [],
  };
  const pick = (target: string) => ({ selected: [target], skipped: false, submittedAt: 1 });

  it('keep the first victim when the later role picks nobody', () => {
    const first = processWerewolfNightStep(step('Werewolf', ['w']), { w: pick('v') }, empty, secrets, players);
    const second = processWerewolfNightStep(step('Wolf Cub', ['cub']), {}, first.resolution, secrets, players);
    expect(second.resolution.wolfTarget).toBe('v');
  });

  it('take the later choice when there is one', () => {
    const first = processWerewolfNightStep(step('Werewolf', ['w']), { w: pick('v') }, empty, secrets, players);
    const second = processWerewolfNightStep(step('Wolf Cub', ['cub']), { cub: pick('x') }, first.resolution, secrets, players);
    expect(second.resolution.wolfTarget).toBe('x');
  });
});

describe('roles that learn something', () => {
  it('lets only the Seer read the answer, and keeps it until the morning', async () => {
    const game = await playWerewolf(PRESET_7, SEVEN);
    const [wolf = ''] = game.who('Werewolf');
    const [seer = ''] = game.who('Seer');
    const [villager = ''] = game.who('Villager');
    await game.advance();
    await game.act(seer, [wolf]);
    await game.advance();
    expect(game.secretOf(seer).lastResult).toEqual({ night: 1, text: `${wolf} เป็นมนุษย์หมาป่า` });
    expect((await game.screen(seer)).buttons).toContain('🔒 ดู Role ของฉัน · มีผลใหม่');
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'dayDiscussion' });
    expect(game.secretOf(seer).lastResult?.text).toContain('เป็นมนุษย์หมาป่า');
    expect(game.secretOf(villager)).not.toHaveProperty('lastResult');
    // The answer must not be readable over the Seer's shoulder without opening the card.
    expect((await game.screen(seer)).text).not.toContain('มนุษย์หมาป่า');
  });

  it('tells the Seer when the target is not a wolf', async () => {
    const game = await playWerewolf(PRESET_7, SEVEN);
    const [seer = ''] = game.who('Seer');
    const [villager = ''] = game.who('Villager');
    await game.advance();
    await game.act(seer, [villager]);
    await game.advance();
    expect(game.secretOf(seer).lastResult?.text).toBe(`${villager} ไม่ใช่มนุษย์หมาป่า`);
  });

  it('gives no answer to a role that only acts', async () => {
    const game = await playWerewolf(PRESET_7, SEVEN);
    const [guard = ''] = game.who('Bodyguard');
    await game.advance();
    await game.advance();
    await game.act(guard, [game.who('Villager')[0] ?? '']);
    await game.advance();
    expect(game.secretOf(guard)).not.toHaveProperty('lastResult');
  });
});

it('tells both lovers of Cupid who their partner is, and nobody else', async () => {
  const game = await playWerewolf(
    ['Villagers|Cupid', 'Werewolves|Werewolf', 'Villagers|Villager', 'Villagers|Villager'],
    ['host', 'a', 'b', 'c'],
  );
  const [cupid = ''] = game.who('Cupid');
  const [left = '', right = ''] = game.who('Villager');
  await game.act(cupid, [left, right]);
  await game.advance();
  expect(game.secretOf(left).loverUid).toBe(right);
  expect(game.secretOf(right).loverUid).toBe(left);
  expect(game.secretOf(cupid)).not.toHaveProperty('loverUid');
});
