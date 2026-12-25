// Plays Werewolf with seven browser windows from the first night to the second.
import assert from 'node:assert/strict';
import { button, openTable, peek, see } from './support/table.mjs';

const { db, openWindow, createRoom, join, look, close, expectNoProblems } = await openTable();
const NEXT = 'จบลำดับนี้ / ลำดับถัดไป';

try {
  const players = await Promise.all(['โฮสต์', 'บี', 'ซี', 'ดี', 'อี', 'เอฟ', 'จี'].map((name) => openWindow(name)));
  const [host] = players;
  const code = await createRoom(host, 'werewolf');
  await Promise.all(players.slice(1).map((player) => join(player, code)));
  await see(host.page, 'จี');
  await button(host.page, 'ตั้งค่าและเริ่มเกม').click();
  await button(host.page, 'สุ่มและแจกบทบาท').click();
  await host.page.getByRole('dialog').waitFor();
  await host.page.keyboard.press('Escape');

  const card = async ({ page }) => {
    await page.getByRole('button', { name: /ดู Role ของฉัน/u }).click();
    const text = await peek(page);
    await page.keyboard.press('Escape');
    return text;
  };
  const holding = { Werewolf: [], Seer: [], Bodyguard: [], Villager: [] };
  for (const player of players) {
    const text = await card(player);
    const role = Object.keys(holding).find((name) => text.split('\n').map((line) => line.trim()).includes(name));
    assert.ok(role, `known role on the card of ${player.name}: ${text}`);
    holding[role].push(player);
  }
  const { Werewolf: wolves, Seer: [seer], Bodyguard: [guard], Villager: [victim, neighbour] } = holding;
  assert.equal(wolves.length, 2);

  const choose = async ({ page }, target, confirm = 'ยืนยันลับ') => {
    await page.locator('.game__target', { hasText: target.name }).click();
    await button(page, confirm).click();
  };

  await host.page.getByRole('checkbox').first().uncheck();
  await button(host.page, 'เริ่มคืนที่ 1').click();
  for (const wolf of wolves) await see(wolf.page, 'ถึงคิวของคุณ');
  await look(players, 'werewolf-night');
  assert.ok(
    await wolves[0].page.locator('.game__target', { hasText: wolves[1].name }).isDisabled(),
    'a wolf cannot choose a pack mate',
  );
  for (const wolf of wolves) await choose(wolf, victim);
  await wolves[0].page.getByPlaceholder('ข้อความลับถึงฝูง').fill('เอาคนนี้');
  await wolves[0].page.getByPlaceholder('ข้อความลับถึงฝูง').locator('..').getByRole('button').click();
  await see(wolves[1].page, 'เอาคนนี้');
  await look([wolves[1]], 'werewolf-pack');
  await button(host.page, NEXT).click();

  await see(seer.page, 'ถึงคิวของคุณ');
  await choose(seer, wolves[0]);
  await seer.page.waitForTimeout(300);
  await button(host.page, NEXT).click();
  await button(seer.page, 'ดู Role ของฉัน · มีผลใหม่').waitFor();
  assert.match(await card(seer), new RegExp(`${wolves[0].name} เป็นมนุษย์หมาป่า`, 'u'));

  await see(guard.page, 'ถึงคิวของคุณ');
  await choose(guard, neighbour);
  await guard.page.waitForTimeout(300);
  await button(host.page, NEXT).click();
  for (const { page } of players) await see(page, `ถูกกำจัด: ${victim.name}`);
  await host.page.setViewportSize({ width: 1280, height: 800 });
  await look([host], 'werewolf-morning-desktop');
  await look(players, 'werewolf-morning');

  await button(host.page, 'เริ่มโหวต').click();
  const living = players.filter((player) => player !== victim);
  for (const player of living) {
    await see(player.page, 'เสนอชื่อผู้ถูกประหาร');
    const target = player === wolves[0] ? neighbour : wolves[0];
    await player.page.locator('.game__target', { hasText: target.name }).click();
    await player.page.getByRole('button', { name: 'ส่งคะแนนลับ' }).click();
  }
  await see(host.page, 'ส่งแล้ว 6 / 6');
  await button(host.page, 'ปิดรอบและเปิดผล').click();
  for (const { page } of players) await see(page, `${wolves[0].name} แก้ตัว`);
  db.setServerOffset(61_000);
  for (const player of living) {
    await button(player.page, 'กำจัด').click();
    await player.page.getByRole('button', { name: 'ส่งคะแนนลับ' }).click();
  }
  await see(host.page, 'ส่งแล้ว 6 / 6');
  await button(host.page, 'ปิดรอบและตัดสิน').click();
  for (const { page } of players) await see(page, `${wolves[0].name} ถูกกำจัด`);
  await button(host.page, 'เริ่มคืนถัดไป').click();
  for (const { page } of players) await see(page, 'คืนที่ 2');
  await see(wolves[1].page, 'ถึงคิวของคุณ');
  expectNoProblems();
  console.log('PASS Werewolf: night 1, Seer answer, vote, night 2 in 7 windows');
} finally {
  await close();
}
