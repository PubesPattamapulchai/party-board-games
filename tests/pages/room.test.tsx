import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RemovedNotice } from '../../src/pages/RemovedNotice';
import { startInsiderMatch } from '../../src/shared/services/insiderService';
import { createRoom, joinRoom } from '../../src/shared/services/roomService';
import { asUser, fakeDb } from '../support/fakeFirebase';
import { render } from '../support/html';

const WORDS = Array.from({ length: 8 }, (_, index) => `คำ${String(index)}`);

beforeEach(() => {
  fakeDb.reset();
});

async function startedMatch(): Promise<string> {
  const { code } = await asUser('host', () => createRoom({ gameType: 'insider', hostName: 'host' }));
  for (const uid of ['a', 'b', 'c']) await asUser(uid, () => joinRoom(code, uid));
  await asUser('host', () => startInsiderMatch(code, 1, WORDS));
  return code;
}

describe('joining a room during a match', () => {
  it('lets a player of the match back in, also between rounds', async () => {
    const code = await startedMatch();
    fakeDb.write(`rooms/${code}/state/status`, 'roundResult');
    await expect(asUser('a', () => joinRoom(code, 'a'))).resolves.toMatchObject({ code });
  });

  it('tells a new player to wait, or to use the browser they joined with', async () => {
    const code = await startedMatch();
    for (const status of ['questioning', 'roundResult']) {
      fakeDb.write(`rooms/${code}/state/status`, status);
      await expect(asUser('new', () => joinRoom(code, 'new'))).rejects.toThrow('เบราว์เซอร์เดิม');
    }
    expect(fakeDb.read(`rooms/${code}/players/new`)).toBeNull();
  });

  it('lets new players in once the match is over', async () => {
    const code = await startedMatch();
    fakeDb.write(`rooms/${code}/state/status`, 'result');
    await asUser('new', () => joinRoom(code, 'new'));
    expect(fakeDb.read(`rooms/${code}/players/new/name`)).toBe('new');
  });
});

describe('RemovedNotice', () => {
  it('explains what happened and offers a way back', () => {
    const view = render(<RemovedNotice onHome={vi.fn()} onRejoin={vi.fn()} />);
    expect(view.text).toContain('Host นำคุณออกจากห้องแล้ว');
    expect(view.buttons).toEqual(['เข้าห้องอีกครั้ง', 'กลับหน้าแรก']);
  });
});
