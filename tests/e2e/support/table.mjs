// Shared steps for browser playthroughs: one window per player, all in the same room.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startPlaythroughServer } from './server.ts';

const PHONE = { width: 390, height: 844 };

export const button = (page, name) => page.getByRole('button', { name, exact: true });
export const see = (page, text) => page.getByText(text).first().waitFor();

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
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, `${label}: the page of ${name} is ${overflow}px too wide`);
    }
    if (process.env.E2E_SHOTS) {
      for (const [index, who] of ['host', 'player'].entries()) {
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
