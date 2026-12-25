import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Lobby } from '../../src/pages/Lobby';
import {
  assignWerewolfRolesInRoom,
  createRoom,
  joinRoom,
  leaveRoom,
  removePlayer,
  trackPresence,
} from '../../src/shared/services/roomService';
import type { GameRoom } from '../../src/shared/types/room';
import { asUser, fakeDb } from '../support/fakeFirebase';
import { render } from '../support/html';

const ROLES = ['Werewolves|Werewolf', 'Villagers|Seer', 'Villagers|Villager'];

async function lobby(): Promise<GameRoom> {
  const room = await asUser('host', () => createRoom({ gameType: 'werewolf', hostName: 'host' }));
  for (const uid of ['a', 'b']) await asUser(uid, () => joinRoom(room.code, uid));
  return room;
}
const player = (code: string, uid: string) => fakeDb.read(`rooms/${code}/players/${uid}`);
const track = (code: string, uid: string) => asUser(uid, () => Promise.resolve(trackPresence(code)));
const settled = () => new Promise((resolve) => { setTimeout(resolve, 0); });

beforeEach(() => {
  fakeDb.reset();
});

describe('presence', () => {
  it('goes offline when the connection drops and online again without joining again', async () => {
    const { code } = await lobby();
    await track(code, 'a');
    await settled();
    fakeDb.write(`rooms/${code}/players/a/alive`, false);
    fakeDb.write(`rooms/${code}/players/a/life`, 'dead');
    fakeDb.setConnected(false);
    fakeDb.dropConnection('a');
    expect(player(code, 'a')).toMatchObject({ connected: false, alive: false });
    fakeDb.setConnected(true);
    await settled();
    expect(player(code, 'a')).toMatchObject({ connected: true, alive: false, life: 'dead' });
    fakeDb.dropConnection('a');
    expect(player(code, 'a')).toMatchObject({ connected: false });
  });

  it('shows a player as offline once they leave the room page, even before the browser closes', async () => {
    const { code } = await lobby();
    const stop = await track(code, 'a');
    await settled();
    stop();
    await settled();
    expect(player(code, 'a')).toMatchObject({ name: 'a', connected: false });
  });

  it('stays offline when the page closes while still connecting', async () => {
    const { code } = await lobby();
    const stop = await track(code, 'a');
    stop();
    await settled();
    expect(player(code, 'a')).toMatchObject({ connected: false });
  });

  it('stays online when the page is only drawn again', async () => {
    const { code } = await lobby();
    const stop = await track(code, 'a');
    stop();
    await track(code, 'a');
    await settled();
    expect(player(code, 'a')).toMatchObject({ connected: true });
    fakeDb.dropConnection('a');
    expect(player(code, 'a')).toMatchObject({ connected: false });
  });

  it('does not bring back a removed player when their connection drops or returns', async () => {
    const { code } = await lobby();
    await track(code, 'b');
    await settled();
    await asUser('host', () => removePlayer(code, 'b'));
    fakeDb.dropConnection('b');
    fakeDb.setConnected(false);
    fakeDb.setConnected(true);
    await settled();
    expect(player(code, 'b')).toBeNull();
  });
});

describe('leaving', () => {
  it('frees the seat before the game, so nobody absent gets a role', async () => {
    const { code } = await lobby();
    await asUser('c', () => joinRoom(code, 'c'));
    await asUser('c', () => leaveRoom(code));
    expect(player(code, 'c')).toBeNull();
    await asUser('host', () => assignWerewolfRolesInRoom(code, ROLES, 1));
    expect(Object.keys(fakeDb.read(`rooms/${code}/private`) as object).sort()).toEqual(['a', 'b', 'host']);
  });

  it('keeps the seat during a game', async () => {
    const { code } = await lobby();
    await asUser('host', () => assignWerewolfRolesInRoom(code, ROLES, 1));
    await asUser('a', () => leaveRoom(code));
    expect(player(code, 'a')).toMatchObject({ name: 'a', connected: false });
  });

  it('keeps the Host in the room', async () => {
    const { code } = await lobby();
    await asUser('host', () => leaveRoom(code));
    expect(player(code, 'host')).toMatchObject({ isHost: true, connected: false });
  });
});

describe('coming back', () => {
  it('updates only the name and the connection', async () => {
    const { code } = await lobby();
    fakeDb.write(`rooms/${code}/players/a`, {
      name: 'a', isHost: false, connected: false, joinedAt: 7, assigned: true,
      life: 'dead', alive: false, revealed: true, eliminatedBy: 'vote', eliminatedAt: 9,
    });
    await asUser('a', () => joinRoom(code, 'ชื่อใหม่'));
    expect(player(code, 'a')).toEqual({
      name: 'ชื่อใหม่', isHost: false, connected: true, joinedAt: 7, assigned: true,
      life: 'dead', alive: false, revealed: true, eliminatedBy: 'vote', eliminatedAt: 9,
    });
  });
});

describe('Lobby', () => {
  it('lets only the Host remove players, in every game', async () => {
    const { code } = await lobby();
    const room = await asUser('host', () => joinRoom(code, 'host'));
    const view = (uid: string) =>
      render(<Lobby currentPlayerId={uid} onLeave={vi.fn()} onRemove={vi.fn()} onStart={vi.fn()} room={room} />);
    expect(view('host').buttons.filter((label) => label === 'นำออก')).toHaveLength(2);
    expect(view('a').buttons).not.toContain('นำออก');
  });
});
