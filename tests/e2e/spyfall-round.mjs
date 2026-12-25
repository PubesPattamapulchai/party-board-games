// Plays Spyfall rounds in real browser windows until a Spy who is not the Host has guessed.
import assert from 'node:assert/strict';
import { button, openTable, peek, see } from './support/table.mjs';

const { db, openWindow, createRoom, join, look, close, expectNoProblems } = await openTable();

try {
  const players = [];
  for (const name of ['โฮสต์', 'บี', 'ซี']) players.push(await openWindow(name));
  const [host, second, third] = players;
  const code = await createRoom(host, 'spyfall');
  await join(second, code);
  await button(host.page, 'ตั้งค่าและเริ่มเกม').click();
  await see(host.page, 'ต้องมีอย่างน้อย 3 คน (ตอนนี้ 2 คน)');
  await join(third, code);
  await host.page.getByLabel('เวลาต่อรอบ').selectOption('360');
  await look(players, 'spyfall-setup');

  // A dropped connection shows as offline for the others, then recovers without a refresh.
  const uid = await second.page.evaluate(() => window.localStorage.getItem('e2e-uid'));
  const presence = host.page.locator('li', { hasText: 'บี' });
  db.setConnected(false);
  db.dropConnection(uid);
  await presence.getByLabel('ออฟไลน์').waitFor();
  db.setConnected(true);
  await presence.getByLabel('ออนไลน์').waitFor();

  let start = 'เริ่มรอบ';
  let guessed = false;
  for (let round = 0; round < 12 && !guessed; round += 1) {
    await button(host.page, start).click();
    start = 'เริ่มรอบใหม่';
    for (const { page } of players) await page.getByRole('timer').waitFor();
    if (round === 0) await look(players, 'spyfall-round');
    const roles = [];
    for (const player of players) {
      await button(player.page, 'ดูการ์ดลับของฉัน').click();
      roles.push((await peek(player.page)).includes('SPY'));
      await player.page.keyboard.press('Escape');
    }
    assert.equal(roles.filter(Boolean).length, 1, 'exactly one Spy');
    const spy = players[roles.indexOf(true)];
    if (spy === host) {
      // Time runs out: the round must end by itself, on the server clock.
      db.setServerOffset((round + 1) * 361_000);
      for (const { page } of players) await see(page, 'หมดเวลา');
    } else {
      assert.equal(await spy.page.locator('.game__location').count(), 0, 'the page itself does not give the Spy away');
      await button(spy.page, 'ดูการ์ดลับของฉัน').click();
      await button(spy.page, 'กดค้างไม่ถนัด เปิดค้างไว้').click();
      await look([spy], 'spyfall-guess');
      await spy.page.locator('.game__location').first().click();
      await button(spy.page, 'ยืนยันคำตอบ').scrollIntoViewIfNeeded();
      const close = await spy.page.locator('.modal__header button').boundingBox();
      assert.ok(close && close.y >= 0, 'the Spy can close the card at any scroll position');
      if (process.env.E2E_SHOTS) await spy.page.screenshot({ path: `${process.env.E2E_SHOTS}/spyfall-guess-scrolled.png` });
      await button(spy.page, 'ยืนยันคำตอบ').click();
      for (const { page } of players) await see(page, /Spy เดา(ถูก|ผิด)/u);
      guessed = true;
    }
  }
  assert.ok(guessed, 'a Spy who is not the Host guessed');

  // Without a guess the round ends when the server clock runs out.
  await button(host.page, start).click();
  for (const { page } of players) await page.getByRole('timer').waitFor();
  db.setServerOffset(20 * 361_000);
  for (const { page } of players) await see(page, 'หมดเวลา');
  expectNoProblems();
  console.log('PASS Spyfall: guess from a Spy who is not the Host, timeout, reconnect');
} finally {
  await close();
}
