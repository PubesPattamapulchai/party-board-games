// Plays a short Werewolf game in five windows: the Witch only heals, then the last wolf is voted out.
import assert from 'node:assert/strict';
import { button, openTable, peek, see } from './support/table.mjs';

const { db, openWindow, createRoom, join, look, close, expectNoProblems } = await openTable();
const NEXT = 'จบลำดับนี้ / ลำดับถัดไป';

try {
  const players = await Promise.all(['โฮสต์', 'บี', 'ซี', 'ดี', 'อี'].map((name) => openWindow(name)));
  const [host] = players;
  const code = await createRoom(host, 'werewolf');
  await Promise.all(players.slice(1).map((player) => join(player, code)));
  await see(host.page, 'อี');
  await button(host.page, 'ตั้งค่าและเริ่มเกม').click();
  for (const key of ['Werewolves|Werewolf', 'Villagers|Witch', ...Array(3).fill('Villagers|Villager')]) {
    await host.page.locator('select').selectOption(key);
    await button(host.page, 'เพิ่ม').click();
  }
  await button(host.page, 'สุ่มและแจกบทบาท').click();
  await host.page.getByRole('dialog').waitFor();
  await host.page.keyboard.press('Escape');

  const holding = { Werewolf: [], Witch: [], Villager: [] };
  for (const player of players) {
    await player.page.getByRole('button', { name: /ดู Role ของฉัน/u }).click();
    const lines = (await peek(player.page)).split('\n').map((line) => line.trim());
    await player.page.keyboard.press('Escape');
    const role = Object.keys(holding).find((name) => lines.includes(name));
    assert.ok(role, `known role on the card of ${player.name}`);
    holding[role].push(player);
  }
  const { Werewolf: [wolf], Witch: [witch], Villager: [victim] } = holding;
  const choose = ({ page }, target) => page.locator('.game__target', { hasText: target.name }).click();

  await host.page.getByRole('checkbox').first().uncheck();
  await button(host.page, 'เริ่มคืนที่ 1').click();
  await see(wolf.page, 'ถึงคิวของคุณ');
  await choose(wolf, victim);
  await button(wolf.page, 'ยืนยันลับ').click();
  await wolf.page.waitForTimeout(300);
  await button(host.page, NEXT).click();

  await see(witch.page, `ใช้ยาช่วย ${victim.name}`);
  assert.ok(await button(witch.page, 'ยืนยันลับ').isDisabled(), 'nothing to confirm yet');
  await witch.page.getByRole('checkbox').check();
  await look([witch, wolf], 'werewolf-witch');
  const ground = ({ page }) => page.locator('.game__panel').first().evaluate((panel) => getComputedStyle(panel).backgroundColor);
  assert.equal(await ground(witch), await ground(wolf), 'an acting phone looks like a sleeping one');
  await button(witch.page, 'ยืนยันลับ').click();
  await witch.page.waitForTimeout(300);
  await button(host.page, NEXT).click();
  for (const { page } of players) await see(page, 'คืนนี้ไม่มีผู้ถูกกำจัด');

  await button(host.page, 'เริ่มโหวต').click();
  for (const player of players) {
    await see(player.page, 'เสนอชื่อผู้ถูกประหาร');
    await choose(player, player === wolf ? victim : wolf);
    await button(player.page, 'ส่งคะแนนลับ').click();
  }
  await see(host.page, 'ส่งแล้ว 5 / 5');
  await button(host.page, 'ปิดรอบและเปิดผล').click();
  for (const { page } of players) await see(page, `${wolf.name} แก้ตัว`);
  await db.setServerOffset(61_000);
  for (const { page } of players) {
    await button(page, 'กำจัด').click();
    await button(page, 'ส่งคะแนนลับ').click();
  }
  await see(host.page, 'ส่งแล้ว 5 / 5');
  await button(host.page, 'ปิดรอบและตัดสิน').click();
  for (const { page } of players) {
    await see(page, 'ฝ่ายชาวบ้าน ชนะ');
    await see(page, `ถูกกำจัดล่าสุด: ${wolf.name}`);
  }
  await look(players, 'werewolf-result');
  expectNoProblems();
  console.log('PASS Werewolf: Witch only heals, game ends with the vote, in 5 windows');
} finally {
  await close();
}
