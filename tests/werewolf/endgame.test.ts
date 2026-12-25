import { beforeEach, describe, expect, it } from 'vitest';
import {
  closeWerewolfConfirmation,
  closeWerewolfNominations,
  sendWerewolfPackSignal,
  startWerewolfConfirmation,
  startWerewolfVoting,
  submitWerewolfConfirmation,
  submitWerewolfNomination,
} from '../../src/shared/services/roomService';
import { asUser, fakeDb } from '../support/fakeFirebase';
import { playWerewolf, type WerewolfTable } from '../support/werewolf';

const WOLF = 'Werewolves|Werewolf';
const VILLAGER = 'Villagers|Villager';
const SIX = ['host', 'a', 'b', 'c', 'd', 'e'];

beforeEach(() => {
  fakeDb.reset();
});

/** Everyone alive votes the suspect out. */
async function voteOut(game: WerewolfTable, suspect: string, voters: string[]): Promise<void> {
  const asHost = <T>(task: () => Promise<T>) => asUser('host', task);
  await asHost(() => startWerewolfVoting(game.code, Date.now()));
  const vote = game.state();
  if (vote.status !== 'voting') throw new Error('expected a vote');
  for (const uid of voters.filter((id) => id !== suspect)) {
    await asUser(uid, () => submitWerewolfNomination(game.code, vote.voteId, suspect, Date.now()));
  }
  await asHost(() => closeWerewolfNominations(game.code, 1, Date.now()));
  await asHost(() => startWerewolfConfirmation(game.code, Date.now() + 2_000));
  const confirmation = game.state();
  if (confirmation.status !== 'voting' || confirmation.stage !== 'confirmation') throw new Error('expected confirmation');
  for (const uid of voters) {
    await asUser(uid, () => submitWerewolfConfirmation(game.code, confirmation.confirmId, 'eliminate', Date.now()));
  }
  await asHost(() => closeWerewolfConfirmation(game.code, Date.now()));
}

describe('the pack', () => {
  it('cannot choose or point at another wolf', async () => {
    const game = await playWerewolf([WOLF, WOLF, 'Werewolves|Wolf Cub', VILLAGER, VILLAGER, VILLAGER], SIX);
    const [first = '', second = ''] = game.who('Werewolf');
    const [cub = ''] = game.who('Wolf Cub');
    const state = game.state();
    if (!('phaseId' in state)) throw new Error('expected a night');
    const { phaseId } = state;
    for (const mate of [second, cub]) {
      await expect(game.act(first, [mate])).rejects.toThrow('เลือกพวกเดียวกันไม่ได้');
      await expect(asUser(first, () => sendWerewolfPackSignal(game.code, phaseId, mate, 1))).rejects.toThrow('เลือกพวกเดียวกันไม่ได้');
    }
    await game.act(first, [game.who('Villager')[0] ?? '']);
  });
});

describe('the Witch', () => {
  const roles = [WOLF, 'Villagers|Witch', VILLAGER, VILLAGER, VILLAGER];
  const five = SIX.slice(0, 5);

  async function wolfChooses() {
    const game = await playWerewolf(roles, five);
    const [victim = '', other = ''] = game.who('Villager');
    await game.act(game.who('Werewolf')[0] ?? '', [victim]);
    await game.advance();
    return { game, victim, other, witch: game.who('Witch')[0] ?? '' };
  }

  it('can use only the healing potion', async () => {
    const { game, witch } = await wolfChooses();
    await game.act(witch, [], { saveWolfTarget: true });
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'dayDiscussion' });
    expect((await game.screen('host')).text).toContain('คืนนี้ไม่มีผู้ถูกกำจัด');
    expect(game.secretOf(witch).resources).toEqual({ witchHealUsed: true });
  });

  it('can heal and poison in one night', async () => {
    const { game, witch, other } = await wolfChooses();
    await game.act(witch, [other], { saveWolfTarget: true });
    await game.advance();
    expect(game.state()).toMatchObject({ morningDeathIds: [other] });
  });

  it('must choose something to confirm', async () => {
    const { game, witch } = await wolfChooses();
    await expect(game.act(witch, [], { saveWolfTarget: false })).rejects.toThrow();
  });

  it('heals nobody when she skips', async () => {
    const { game, witch, victim } = await wolfChooses();
    await game.act(witch, [], { skipped: true, saveWolfTarget: true });
    await game.advance();
    expect(game.state()).toMatchObject({ morningDeathIds: [victim] });
  });
});

describe('the end of the game', () => {
  it('comes in the morning when the wolves are no longer outnumbered, and names the last victim', async () => {
    const game = await playWerewolf([WOLF, VILLAGER, VILLAGER], ['host', 'a', 'b']);
    const [victim = ''] = game.who('Villager');
    await game.act(game.who('Werewolf')[0] ?? '', [victim]);
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'result', winner: 'werewolves', reason: 'wolf-side-parity' });
    const view = await game.screen('a');
    expect(view.text).toContain('ฝ่ายมนุษย์หมาป่า ชนะ');
    expect(view.text).toContain(`ถูกกำจัดล่าสุด: ${victim}`);
  });

  it('comes right after the vote that removes the last wolf', async () => {
    const game = await playWerewolf([WOLF, VILLAGER, VILLAGER, VILLAGER], SIX.slice(0, 4));
    const [wolf = ''] = game.who('Werewolf');
    await game.advance();
    await voteOut(game, wolf, SIX.slice(0, 4));
    expect(game.state()).toMatchObject({ phase: 'result', winner: 'villagers', reason: 'no-wolf-side' });
    expect((await game.screen('host')).text).toContain(`ถูกกำจัดล่าสุด: ${wolf}`);
  });

  it('does not come while the village still outnumbers the wolves', async () => {
    const game = await playWerewolf([WOLF, VILLAGER, VILLAGER, VILLAGER, VILLAGER], SIX.slice(0, 5));
    const [victim = '', suspect = ''] = game.who('Villager');
    await game.act(game.who('Werewolf')[0] ?? '', [victim]);
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'dayDiscussion' });
    const living = SIX.slice(0, 5).filter((uid) => uid !== victim);
    await voteOut(game, suspect, living);
    expect(game.state()).toMatchObject({ phase: 'execution', eliminated: true });
  });

  it('waits for the Host while a role with its own win condition is alive', async () => {
    const game = await playWerewolf([WOLF, 'Neutral|Tanner', VILLAGER], ['host', 'a', 'b']);
    await game.act(game.who('Werewolf')[0] ?? '', game.who('Villager'));
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'dayDiscussion' });
  });

  it('is announced for everyone when the winner was saved without a victim', async () => {
    const game = await playWerewolf([WOLF, VILLAGER], ['host', 'a']);
    await game.advance();
    expect(game.state()).toMatchObject({ phase: 'result', winner: 'werewolves' });
    expect((await game.screen('a')).text).not.toContain('ถูกกำจัดล่าสุด');
  });
});
