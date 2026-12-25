// Plays Insider in real browser windows and compares every screen with a score kept by hand.
// Usage: npm run test:e2e   (set E2E_SHOTS to a folder to keep screenshots)
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startPlaythroughServer } from './server.ts';

const NAMES = ['โฮสต์', 'บี', 'ซี', 'ดี'];
const shots = process.env.E2E_SHOTS;
const server = await startPlaythroughServer();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const problems = [];

async function openWindow(name, viewport) {
  const context = await browser.newContext({ viewport, permissions: ['clipboard-write'] });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`${name}: ${error.message}`));
  page.on('console', (message) => {
    // Browsers ask for /favicon.ico on their own; the site does not have one.
    if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) problems.push(`${name}: ${message.text()} (${message.location().url})`);
  });
  return { name, page };
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const see = (page, text) => page.getByText(text, { exact: false }).first().waitFor();

async function look(players, label) {
  for (const { name, page } of players) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `${label}: the page of ${name} is ${overflow}px too wide`);
  }
  if (shots) {
    await players[0].page.screenshot({ path: `${shots}/${label}-host.png`, fullPage: true });
    await players[1].page.screenshot({ path: `${shots}/${label}-player.png`, fullPage: true });
  }
}

async function join({ page, name }, code) {
  await page.goto(`${server.url}room/${code}`);
  await page.getByLabel('ชื่อผู้เล่น').fill(name);
  await button(page, 'เข้าห้อง').click();
  await see(page, 'ผู้เล่นในห้อง');
}

/** Opens the role card in every window, as the players would. */
async function readRoles(players) {
  const roles = {};
  for (const { name, page } of players) {
    await button(page, '🔒 ดูการ์ดลับของฉัน').click();
    const card = page.getByRole('dialog');
    const text = await card.innerText();
    roles[name] = text.includes('มาสเตอร์') ? 'master' : text.includes('อินไซเดอร์') ? 'insider' : 'asker';
    assert.equal(text.includes('คุณไม่ได้รับคำลับ'), roles[name] === 'asker', `card of ${name}`);
    await button(page, 'ซ่อนการ์ด').click();
  }
  return roles;
}

async function vote({ page }, suspect) {
  await button(page, suspect).click();
  await button(page, 'ล็อกคะแนน').click();
  // The last vote ends the round at once, so the result may already be on screen.
  await page.getByText(/ล็อกคะแนนแล้ว|Insider คือ/u).first().waitFor();
}

async function tableRows(page) {
  await page.locator('table').waitFor();
  return page.locator('tbody tr').evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => cell.textContent)));
}

async function playMatch(players, score, hostRoles) {
  const host = players[0];
  let offset = 0;
  for (let round = 1; round <= 4; round += 1) {
    for (const { page } of players) await see(page, `รอบ ${round}/4`);
    const roles = await readRoles(players);
    const holding = (role) => players.filter(({ name }) => roles[name] === role);
    const [master] = holding('master');
    const [insider] = holding('insider');
    const [first, second] = holding('asker');
    assert.ok(master && insider && first && second, `round ${round} has every role`);
    hostRoles.add(roles[host.name]);
    if (round === 1) await look(players, 'question');

    if (round === 2) {
      await button(master.page, 'หาไม่เจอ').click();
      await button(master.page, 'ยืนยัน').click();
      for (const { page } of players) await see(page, 'หาคำไม่เจอ ไม่มีใครได้แต้ม');
    } else {
      await button(master.page, 'เจอคำแล้ว').click();
      await button(master.page, 'ยืนยัน').click();
      for (const { page } of players) await see(page, 'คำลับคือ');
      await button(host.page, 'เปิดโหวตหา Insider').click();
      for (const { page } of players) await see(page, 'ใครคือ Insider?');
      if (round === 1) await look(players, 'vote');

      if (round === 1) {
        await vote(first, insider.name);
        await vote(second, insider.name);
        await vote(insider, first.name);
        for (const { page } of players) await see(page, 'จับ Insider ได้!');
        score[first.name] += 1;
        score[second.name] += 1;
      } else if (round === 3) {
        // One player never votes, the Host refreshes, and time runs out with a tie.
        await vote(first, insider.name);
        await host.page.reload();
        await see(host.page, 'ใครคือ Insider?');
        await vote(insider, first.name);
        await see(master.page, 'ส่งแล้ว 2/3 คน');
        offset += 61_000;
        server.db.setServerOffset(offset);
        for (const { page } of players) await see(page, 'คะแนนเสมอ Insider รอด');
        score[insider.name] += 1;
      } else {
        await vote(first, second.name);
        await vote(insider, second.name);
        await vote(second, insider.name);
        for (const { page } of players) await see(page, 'จับผิดคน Insider รอด');
        score[insider.name] += 1;
      }
    }

    for (const { name, page } of players) {
      const totals = Object.fromEntries((await tableRows(page)).map((cells) => [cells[0], Number(cells[3])]));
      assert.deepEqual(totals, score, `totals after round ${round} in the window of ${name}`);
    }
    if (round === 1) await look(players, 'round-result');
    if (round < 4) await host.page.getByRole('button', { name: `เริ่มรอบ ${round + 1}` }).click();
  }

  await button(host.page, 'ดูอันดับ').click();
  const lowest = Math.min(...Object.values(score));
  for (const { name, page } of players) {
    await see(page, 'จบแมตช์ · 4 รอบ');
    const rows = await tableRows(page);
    assert.deepEqual(Object.fromEntries(rows.map((cells) => [cells[1], parseInt(cells[2], 10)])), score, `ranking for ${name}`);
    const losers = rows.filter((cells) => cells[2].includes('แพ้')).map((cells) => cells[1]).sort();
    assert.deepEqual(losers, Object.keys(score).filter((key) => score[key] === lowest).sort(), `losers for ${name}`);
  }
  await look(players, 'match-result');
}

try {
  const phone = { width: 390, height: 844 };
  const players = [];
  for (const [index, name] of NAMES.entries()) players.push(await openWindow(name, index === 3 ? { width: 1280, height: 800 } : phone));
  const host = players[0];

  await host.page.goto(`${server.url}create?game=insider`);
  await host.page.getByLabel('ชื่อผู้เล่น').fill(host.name);
  await button(host.page, 'สร้างห้อง').click();
  await see(host.page, 'ห้องพร้อมแล้ว');
  const code = host.page.url().split('/').at(-1);
  for (const player of players.slice(1)) await join(player, code);

  // Someone who will not play joins and is removed by the Host.
  const guest = await openWindow('แขก', phone);
  await join(guest, code);
  await button(host.page, 'ตั้งค่าและเริ่มเกม').click();
  await see(host.page, '5 คน × 1 วน = 5 รอบ');
  await look(players, 'setup');
  await button(host.page, 'นำ แขก ออก').click();
  await see(guest.page, 'Host นำคุณออกจากห้องแล้ว');
  await see(host.page, '4 คน × 1 วน = 4 รอบ');

  // Play again until the Host has been Master, Insider and questioner.
  const hostRoles = new Set();
  let matches = 0;
  while (hostRoles.size < 3) {
    assert.ok(matches < 6, `the Host never had every role: ${[...hostRoles].join(', ')}`);
    await button(host.page, 'เริ่มแมตช์').click();
    server.db.setServerOffset(0);
    await playMatch(players, Object.fromEntries(NAMES.map((name) => [name, 0])), hostRoles);
    matches += 1;
    await button(host.page, 'เล่นแมตช์ใหม่').click();
    await see(host.page, 'เล่นกี่วน?');
  }
  assert.deepEqual(problems, [], 'no errors in any browser console');
  console.log(`PASS ${matches} match(es) of 4 rounds, 4 windows, Host was ${[...hostRoles].join(', ')}`);
} finally {
  await browser.close();
  await server.close();
}
