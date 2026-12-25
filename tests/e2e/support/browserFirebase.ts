/**
 * Replaces src/lib/firebase in browser playthroughs. Every call goes through the Vite dev
 * server to the one in-memory database in tests/support/fakeFirebase.ts, so several browser
 * windows can share a room without a Firebase project. The rules file is enforced there.
 */
export interface FakeSnapshot {
  val(): unknown;
  exists(): boolean;
}
export type DataSnapshot = FakeSnapshot;
export type Unsubscribe = () => void;
export interface User {
  uid: string;
}
interface Reference {
  path: string;
}
interface Reply {
  id: number;
  value?: unknown;
  error?: string;
  conflict?: boolean;
}
interface Change {
  listenerId: number;
  value?: unknown;
  error?: string;
}

const channel = import.meta.hot;
if (!channel) throw new Error('browserFirebase needs the Vite dev server');

let nextId = 1;
let currentUser: User | null = null;
const pending = new Map<number, (reply: Reply) => void>();
const listeners = new Map<number, { notify: (snapshot: FakeSnapshot) => void; fail?: ((error: Error) => void) | null }>();

channel.on('db:reply', (reply: Reply) => {
  pending.get(reply.id)?.(reply);
  pending.delete(reply.id);
});
channel.on('db:change', ({ listenerId, value, error }: Change) => {
  const listener = listeners.get(listenerId);
  if (error) listener?.fail?.(new Error(error));
  else listener?.notify(snapshotOf(value));
});

function snapshotOf(value: unknown): FakeSnapshot {
  return { val: () => value ?? null, exists: () => value !== null && value !== undefined };
}

function call(op: string, path: string, payload: Record<string, unknown> = {}): Promise<Reply> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, (reply) => {
      if (reply.error) reject(new Error(reply.error));
      else resolve(reply);
    });
    channel?.send('db:call', { id, uid: currentUser?.uid ?? null, op, path, ...payload });
  });
}

/** JSON drops undefined silently, but the real SDK throws. */
function assertDefined(value: unknown): void {
  if (value === undefined) throw new Error('values argument contains undefined');
  if (typeof value === 'object' && value !== null) Object.values(value).forEach(assertDefined);
}

export const firebaseApp = {};
export const firebaseDatabase = {};
export const firebaseAuth = {
  get currentUser(): User | null {
    return currentUser;
  },
};

/** Each browser context is one anonymous user that survives a refresh, like the real SDK. */
export function signInAnonymously(): Promise<{ user: User }> {
  const uid = window.localStorage.getItem('e2e-uid') ?? crypto.randomUUID();
  window.localStorage.setItem('e2e-uid', uid);
  currentUser = { uid };
  return Promise.resolve({ user: currentUser });
}

export function ref(_database: unknown, path: string): Reference {
  return { path };
}

export async function get({ path }: Reference): Promise<FakeSnapshot> {
  return snapshotOf((await call('get', path)).value);
}

export async function set({ path }: Reference, value: unknown): Promise<void> {
  assertDefined(value);
  await call('set', path, { value });
}

export async function update({ path }: Reference, value: Record<string, unknown>): Promise<void> {
  assertDefined(value);
  await call('update', path, { value });
}

export function onValue(
  { path }: Reference,
  notify: (snapshot: FakeSnapshot) => void,
  fail?: ((error: Error) => void) | null,
  options?: { onlyOnce?: boolean },
): Unsubscribe {
  const listenerId = nextId++;
  const stop = (): void => {
    if (listeners.delete(listenerId)) void call('unlisten', path, { listenerId });
  };
  listeners.set(listenerId, {
    fail,
    notify: (snapshot) => {
      if (options?.onlyOnce) stop();
      notify(snapshot);
    },
  });
  void call('listen', path, { listenerId });
  return stop;
}

export async function runTransaction(
  { path }: Reference,
  updater: (current: unknown) => unknown,
): Promise<{ committed: boolean; snapshot: FakeSnapshot }> {
  let current: unknown = null;
  for (;;) {
    const next = updater(current);
    if (next === undefined) return { committed: false, snapshot: snapshotOf(current) };
    assertDefined(next);
    const reply = await call('commit', path, { expected: JSON.stringify(current), value: next });
    if (!reply.conflict) return { committed: true, snapshot: snapshotOf(next) };
    current = reply.value ?? null;
  }
}

export function onDisconnect({ path }: Reference): { set(value: unknown): Promise<void>; cancel(): Promise<void> } {
  return {
    set: async (value) => { await call('onDisconnect', path, { value }); },
    cancel: async () => { await call('cancelOnDisconnect', path); },
  };
}
