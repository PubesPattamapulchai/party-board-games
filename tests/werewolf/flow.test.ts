import { createElement } from 'react';
import { beforeEach, expect, it } from 'vitest';
import { WerewolfGame } from '../../src/games/werewolf';
import {
  createRoom,
  joinRoom,
  closeWerewolfConfirmation,
  closeWerewolfNominations,
  startWerewolfConfirmation,
  startWerewolfVoting,
  submitWerewolfNomination,
} from '../../src/shared/services/roomService';
import type { WerewolfRoom } from '../../src/shared/types/room';
import { asUser, fakeDb } from '../support/fakeFirebase';
import { render } from '../support/html';
import { playWerewolf } from '../support/werewolf';

const PRESET_4 = ['Werewolves|Werewolf', 'Villagers|Seer', 'Villagers|Bodyguard', 'Villagers|Villager'];
const FOUR = ['host', 'a', 'b', 'c'];
const only = (ids: string[]): string => {
  const [id] = ids;
  if (!id || ids.length !== 1) throw new Error(`expected one player, got ${String(ids.length)}`);
  return id;
};

beforeEach(() => {
  fakeDb.reset();
});

it('plays night 1 until a morning without deaths, on every screen', async () => {
  const game = await playWerewolf(PRESET_4, FOUR);
  const villager = only(game.who('Villager'));
  await game.renderAll();
  await game.act(only(game.who('Werewolf')), [villager]);
  await game.advance();
  await game.renderAll();
  await game.act(only(game.who('Seer')), [only(game.who('Werewolf'))]);
  await game.advance();
  await game.renderAll();
  await game.act(only(game.who('Bodyguard')), [villager]);
  await game.advance();
  expect(game.state()).toMatchObject({ phase: 'dayDiscussion', night: 1 });
  expect((await game.screen('a')).text).toContain('คืนนี้ไม่มีผู้ถูกกำจัด');
  await game.renderAll();
});

it('lets the Host remove players while choosing roles, but not during the night', async () => {
  const { code } = await asUser('host', () => createRoom({ gameType: 'werewolf', hostName: 'host' }));
  await asUser('a', () => joinRoom(code, 'a'));
  const room = (await asUser('host', () => joinRoom(code, 'host'))) as WerewolfRoom;
  const setup = render(createElement(WerewolfGame, { currentPlayerId: 'host', room }));
  expect(setup.buttons.filter((label) => label === 'นำออก')).toHaveLength(1);
  const game = await playWerewolf(PRESET_4, FOUR);
  expect((await game.screen('host')).buttons).not.toContain('นำออก');
});

it('announces the victim when nobody protects them', async () => {
  const game = await playWerewolf(PRESET_4, FOUR);
  const villager = only(game.who('Villager'));
  await game.act(only(game.who('Werewolf')), [villager]);
  await game.advance();
  await game.advance();
  await game.act(only(game.who('Bodyguard')), [only(game.who('Seer'))]);
  await game.advance();
  expect((await game.screen('host')).text).toContain(`ถูกกำจัด: ${villager}`);
  await game.renderAll();
});

it('goes on after a player skips, which Firebase stores without a target list', async () => {
  const game = await playWerewolf(['Villagers|Witch', 'Werewolves|Werewolf', 'Villagers|Villager'], ['host', 'a', 'b']);
  await game.act(only(game.who('Witch')), [], { skipped: true });
  expect(fakeDb.read(`rooms/${game.code}/actions`)).not.toBeNull();
  await game.advance();
  expect(game.state()).toMatchObject({ phase: 'night', step: 2 });
});

it('ends a vote without ballots and shows that nobody was eliminated', async () => {
  const game = await playWerewolf(['Werewolves|Werewolf', 'Villagers|Villager', 'Villagers|Villager'], ['host', 'a', 'b']);
  await game.act(only(game.who('Werewolf')), game.who('Villager').slice(0, 1));
  await game.advance();
  await asUser('host', () => startWerewolfVoting(game.code, Date.now()));
  await game.renderAll();
  await asUser('host', () => closeWerewolfNominations(game.code, 60, Date.now()));
  expect((await game.screen('host')).text).toContain('ไม่มีผู้ถูกกำจัด');
  await game.renderAll();
});

it('pardons a candidate when nobody confirms, on every screen', async () => {
  const roles = ['Werewolves|Werewolf', 'Villagers|Bodyguard', 'Villagers|Villager', 'Villagers|Villager'];
  const game = await playWerewolf(roles, FOUR);
  const [victim = '', suspect = ''] = game.who('Villager');
  await game.act(only(game.who('Werewolf')), [victim]);
  await game.advance();
  await game.advance();
  await asUser('host', () => startWerewolfVoting(game.code, Date.now()));
  const vote = game.state();
  if (vote.status !== 'voting') throw new Error('expected a vote');
  await asUser(only(game.who('Werewolf')), () => submitWerewolfNomination(game.code, vote.voteId, suspect, Date.now()));
  await asUser('host', () => closeWerewolfNominations(game.code, 1, Date.now()));
  await game.renderAll();
  await asUser('host', () => startWerewolfConfirmation(game.code, Date.now() + 2_000));
  await game.renderAll();
  await asUser('host', () => closeWerewolfConfirmation(game.code, Date.now()));
  expect(game.state()).toMatchObject({ phase: 'execution', eliminated: false });
  await game.renderAll();
});
