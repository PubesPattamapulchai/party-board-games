import { beforeEach, describe, expect, it } from 'vitest';
import {
  asUser,
  fakeDb,
  firebaseDatabase,
  get,
  onValue,
  ref,
  runTransaction,
  set,
  update,
} from './fakeFirebase';

const at = (path: string) => ref(firebaseDatabase, path);
const lobbyRoom = {
  rooms: { ABCD: { hostUid: 'host', gameType: 'insider', state: { status: 'lobby' } } },
};

beforeEach(() => {
  fakeDb.reset();
});

describe('storage, as observed with the real SDK', () => {
  it('drops null, {} and []', () => {
    fakeDb.write('x', { a: {}, b: [], c: null, d: 0, e: false, f: { g: {} } });
    expect(fakeDb.read('x')).toEqual({ d: 0, e: false });
  });

  it('returns dense integer keys as an array and sparse ones as an object', () => {
    fakeDb.write('dense', { 0: 'a', 1: 'b' });
    fakeDb.write('sparse', { 5: 'a' });
    expect(fakeDb.read('dense')).toEqual(['a', 'b']);
    expect(fakeDb.read('sparse')).toEqual({ 5: 'a' });
  });

  it('rejects undefined in update() without writing anything', async () => {
    fakeDb.reset(lobbyRoom);
    await expect(
      asUser('host', () => update(at('rooms/ABCD'), { ok: 1, bad: undefined })),
    ).rejects.toThrow('contains undefined');
    expect(fakeDb.read('rooms/ABCD/ok')).toBeNull();
  });
});

describe('firebase.rules.json', () => {
  it('lets only the Host change the state', async () => {
    fakeDb.reset(lobbyRoom);
    const change = () => update(at('rooms/ABCD/state'), { status: 'questioning' });
    await expect(asUser('a', change)).rejects.toThrow('PERMISSION_DENIED');
    expect(fakeDb.read('rooms/ABCD/state/status')).toBe('lobby');
    await asUser('host', change);
    expect(fakeDb.read('rooms/ABCD/state/status')).toBe('questioning');
  });

  it('writes nothing when one path of an update is refused', async () => {
    fakeDb.reset(lobbyRoom);
    await expect(
      asUser('a', () => update(at('rooms/ABCD'), { 'players/a': { name: 'a' }, 'state/status': 'x' })),
    ).rejects.toThrow('PERMISSION_DENIED');
    expect(fakeDb.read('rooms/ABCD/players')).toBeNull();
  });

  it('refuses private data to other players and to signed-out users', async () => {
    fakeDb.reset({ rooms: { ABCD: { hostUid: 'host', private: { a: { role: 'INSIDER' } } } } });
    const read = () => get(at('rooms/ABCD/private/a'));
    await expect(asUser('b', read)).rejects.toThrow('PERMISSION_DENIED');
    await expect(asUser(null, read)).rejects.toThrow('PERMISSION_DENIED');
    expect((await asUser('a', read)).val()).toEqual({ role: 'INSIDER' });
  });
});

describe('listeners and transactions', () => {
  it('calls onValue again only when its value changes, until unsubscribed', async () => {
    fakeDb.reset(lobbyRoom);
    const seen: unknown[] = [];
    await asUser('host', async () => {
      const stop = onValue(at('rooms/ABCD/state/status'), (snapshot) => seen.push(snapshot.val()));
      await set(at('rooms/ABCD/createdAt'), 5);
      await set(at('rooms/ABCD/state/status'), 'reveal');
      stop();
      await set(at('rooms/ABCD/state/status'), 'voting');
    });
    expect(seen).toEqual(['lobby', 'reveal']);
  });

  it('starts a transaction with null before the stored value, like an uncached client', async () => {
    fakeDb.reset(lobbyRoom);
    const seen: unknown[] = [];
    const result = await asUser('host', () =>
      runTransaction(at('rooms/ABCD/state/status'), (current: unknown) => {
        seen.push(current);
        return current === null ? null : 'reveal';
      }),
    );
    expect(seen).toEqual([null, 'lobby']);
    expect(result.committed).toBe(true);
    expect(fakeDb.read('rooms/ABCD/state/status')).toBe('reveal');
  });

  it('aborts a transaction when the updater returns undefined', async () => {
    fakeDb.reset(lobbyRoom);
    const result = await asUser('host', () =>
      runTransaction(at('rooms/ABCD/state/status'), (current: unknown) =>
        current === null ? null : undefined,
      ),
    );
    expect(result.committed).toBe(false);
    expect(fakeDb.read('rooms/ABCD/state/status')).toBe('lobby');
  });
});
