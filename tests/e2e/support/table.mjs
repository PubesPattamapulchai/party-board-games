// Shared steps for browser playthroughs: one window per player, all in the same room.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startPlaythroughServer } from './server.ts';

const PHONE = { width: 390, height: 844 };

export const button = (page, name) => page.getByRole('button', { name, exact: true });
export const see = (page, text) => page.getByText(text).first().waitFor();

/** Holds the open secret card like a player would, reads it, and checks that letting go hides it. */
export async function peek(page) {
  const card = page.getByRole('dialog');
  const face = card.locator('.secret-reveal__face');
  await card.getByRole('button', { name: /กดค้างเพื่อดู/u }).hover();
  assert.equal(await face.isVisible(), false, 'the card starts face down');
  await page.mouse.down();
  await face.waitFor({ state: 'visible' });
  const text = await face.innerText();
  await page.waitForTimeout(process.env.E2E_SHOTS ? 600 : 0);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/card-${Date.now()}.png` });
  await page.mouse.up();
  await face.waitFor({ state: 'hidden' });
  return text;
}

export async function openTable() {
  const server = await startPlaythroughServer();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const problems = [];

  const openWindow = async (name, viewport = PHONE) => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => problems.push(`${name}: ${error.message}`));
    page.on('console', (message) => {
      // Browsers ask for /favicon.ico on their own; the site does not have one.
      if (message.type() === 'error' && !message.location().url.endsWith('/favicon.ico')) {
        problems.push(`${name}: ${message.text()} (${message.location().url})`);
      }
    });
    page.on('dialog', (dialog) => dialog.accept());
    return { name, page };
  };

  const createRoom = async ({ page, name }, gameType) => {
    await page.goto(`${server.url}create?game=${gameType}`);
    await page.getByLabel('ชื่อผู้เล่น').fill(name);
    await button(page, 'สร้างห้อง').click();
    await see(page, 'ห้องพร้อมแล้ว');
    return page.url().split('/').at(-1);
  };

  /** Joins from the first page by typing the code, as most players will. */
  const join = async ({ page, name }, code) => {
    await page.goto(server.url);
    await page.getByLabel('รหัสห้อง').fill(code.toLowerCase());
    await button(page, 'เข้าห้อง').click();
    await page.getByLabel('ชื่อผู้เล่น').fill(name);
    await button(page, 'เข้าห้อง').click();
    await see(page, 'ผู้เล่นในห้อง');
  };

  /** No page may scroll sideways. Keeps screenshots when E2E_SHOTS names a folder. */
  const look = async (players, label) => {
    for (const { name, page } of players) {
      await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map((animation) => animation.finished.catch(() => undefined))));
      // The page clips sideways, so look for content that sticks out of its own panel.
      const outside = await page.evaluate(() =>
        [...document.querySelectorAll('.surface *, .game__panel *, .balloon *, .game-card *')]
          .filter((element) => !element.closest('.splash, .lettering, .cover-art, .secret-reveal') && element.getClientRects().length > 0)
          .filter((element) => {
            const panel = element.closest('.surface, .game__panel, .balloon, .game-card').getBoundingClientRect();
            const box = element.getBoundingClientRect();
            return box.right > panel.right + 1 || box.left < panel.left - 1 || panel.right > window.innerWidth + 1;
          })
          .map((element) => `${element.tagName}.${element.getAttribute('class') ?? ''} "${element.textContent.slice(0, 30)}"`));
      assert.deepEqual(outside.slice(0, 3), [], `${label}: content outside its panel for ${name}`);
    }
    if (process.env.E2E_SHOTS) {
      for (const [index, who] of ['host', 'player'].entries()) {
        if (!players[index]) continue;
        await players[index].page.screenshot({ path: `${process.env.E2E_SHOTS}/${label}-${who}.png`, fullPage: true });
      }
    }
  };

  const close = async () => {
    await browser.close();
    await server.close();
  };
  const expectNoProblems = () => assert.deepEqual(problems, [], 'no errors in any browser console');
  return { db: server.db, openWindow, createRoom, join, look, close, expectNoProblems };
}
