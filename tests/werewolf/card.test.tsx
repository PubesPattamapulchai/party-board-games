import { expect, it } from 'vitest';
import { SecretCard } from '../../src/games/werewolf/SecretCard';
import type { WerewolfPlayer, WerewolfPrivateState } from '../../src/shared/types/room';
import { render } from '../support/html';

const person = (name: string): WerewolfPlayer => ({
  name, isHost: false, connected: true, joinedAt: 1, assigned: true, life: 'alive', alive: true, revealed: false,
});
const players = { a: person('เอ'), b: person('บี'), c: person('ซี') };
const secret = (changes: Partial<WerewolfPrivateState> = {}): WerewolfPrivateState => ({
  life: 'alive', revealed: false, resources: {}, turn: { active: false, state: 'lobby' },
  role: { key: 'Villagers|Seer', name: 'Seer', th: 'ผู้หยั่งรู้', cat: 'Villagers', action: '', ability: 'ส่อง' },
  ...changes,
} as WerewolfPrivateState);
const card = (changes?: Partial<WerewolfPrivateState>) =>
  render(<SecretCard isAlive players={players} secret={secret(changes)} />).text;

it('names the partner of a lover', () => {
  expect(card({ loverUid: 'b' })).toContain('คู่รักของคุณ: บี');
  expect(card()).not.toContain('คู่รัก');
});

it('shows the latest answer with its night', () => {
  expect(card({ lastResult: { night: 2, text: 'ซี ไม่ใช่มนุษย์หมาป่า' } })).toContain('ผลคืนที่ 2: ซี ไม่ใช่มนุษย์หมาป่า');
});
