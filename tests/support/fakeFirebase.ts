/**
 * In-memory Realtime Database that replaces src/lib/firebase in tests.
 *
 * It enforces the real firebase.rules.json and copies the storage behaviour seen in the real
 * SDK: null, {} and [] are not stored, undefined is rejected, dense integer keys read back as
 * arrays, and a transaction may run with null first. It assumes that a transaction needs read
 * permission, which has not been confirmed against a real server.
 */
import rulesFile from '../../firebase.rules.json';

type Primitive = string | number | boolean;
interface Branch {
  [key: string]: Tree;
}
type Tree = Primitive | Branch;
type Stored = Tree | null;
type RuleNode = Record<string, unknown>;

export interface FakeSnapshot {
  val(): unknown;
  exists(): boolean;
}
export type Unsubscribe = () => void;
export interface User {
  uid: string;
}
export type DataSnapshot = FakeSnapshot;
export interface FakeReference {
  path: string;
  /** Who created it. In the real SDK every reference belongs to one signed-in device. */
  uid: string | null;
}
interface Listener {
  path: string;
  uid: string | null;
  last: string;
  notify: (snapshot: FakeSnapshot) => void;
}

const INFO_PREFIX = '.info/';
const INTEGER_KEY = /^(0|[1-9]\d*)$/u;

let store: Stored = null;
let currentUid: string | null = null;
let serverOffset = 0;
let listeners: Listener[] = [];
let connected = true;
let disconnectWrites: { uid: string | null; path: string; value: unknown }[] = [];

function segments(path: string): string[] {
  return path.split('/').filter(Boolean);
}

function isBranch(value: unknown): value is Branch {
  return typeof value === 'object' && value !== null;
}

function isRuleNode(value: unknown): value is RuleNode {
  return typeof value === 'object' && value !== null;
}

/** Converts a written value to what RTDB keeps. */
function toStored(value: unknown, where: string): Stored {
  if (value === undefined) {
    throw new Error(`update failed: values argument contains undefined in property '${where}'`);
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (!isBranch(value)) return null;
  const kept = Object.entries(value as Record<string, unknown>)
    .map(([key, child]) => [key, toStored(child, `${where}.${key}`)] as const)
    .filter((entry): entry is readonly [string, Tree] => entry[1] !== null);
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

/** Converts a kept value to what snapshot.val() returns, using the SDK's array rule. */
function toValue(value: Stored): unknown {
  if (!isBranch(value)) return value;
  const keys = Object.keys(value).sort();
  const highest = keys.every((key) => INTEGER_KEY.test(key)) ? Math.max(...keys.map(Number)) : null;
  if (highest !== null && highest < 2 * keys.length) {
    const list: unknown[] = [];
    for (const key of keys) list[Number(key)] = toValue(value[key] ?? null);
    return list;
  }
  return Object.fromEntries(keys.map((key) => [key, toValue(value[key] ?? null)]));
}

function childOf(root: Stored, path: string): Stored {
  let node = root;
  for (const key of segments(path)) {
    if (!isBranch(node)) return null;
    node = node[key] ?? null;
  }
  return node;
}

function withChild(root: Stored, path: readonly string[], value: Stored): Stored {
  const [key, ...rest] = path;
  if (key === undefined) return value;
  const siblings = isBranch(root) ? Object.entries(root).filter(([name]) => name !== key) : [];
  const child = withChild(childOf(root, key), rest, value);
  const entries = child === null ? siblings : [...siblings, [key, child] as const];
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/** The RuleDataSnapshot methods that Security Rules expressions can call. */
class RuleSnapshot {
  constructor(private readonly root: Stored, private readonly path: string) {}
  private get value(): Stored { return childOf(this.root, this.path); }
  val(): unknown { return this.value; }
  exists(): boolean { return this.value !== null; }
  child(path: string): RuleSnapshot { return new RuleSnapshot(this.root, `${this.path}/${path}`); }
  parent(): RuleSnapshot { return new RuleSnapshot(this.root, segments(this.path).slice(0, -1).join('/')); }
  hasChild(path: string): boolean { return this.child(path).exists(); }
  hasChildren(names?: readonly string[]): boolean {
    return names ? names.every((name) => this.hasChild(name)) : isBranch(this.value);
  }
  isString(): boolean { return typeof this.value === 'string'; }
  isNumber(): boolean { return typeof this.value === 'number'; }
  isBoolean(): boolean { return typeof this.value === 'boolean'; }
}

/** Walks from the root; the first ".read" or ".write" that is true grants access. */
function isAllowed(kind: 'read' | 'write', path: string, after: Stored): boolean {
  let node: RuleNode = rulesFile.rules;
  let at = '';
  const wildcards: Record<string, string> = {};

  const passes = (): boolean => {
    const rule = node[`.${kind}`];
    if (typeof rule !== 'string') return rule === true;
    // RTDB treats == as ===, and an expression that fails counts as false.
    const expression = rule
      .replace(/([^=!<>])==(?!=)/gu, '$1===')
      .replace(/!=(?!=)/gu, '!==');
    try {
      // eslint-disable-next-line @typescript-eslint/no-implied-eval -- evaluates our own rules file
      const evaluate = new Function(
        'auth', 'root', 'data', 'newData', 'now', ...Object.keys(wildcards),
        `return (${expression});`,
      ) as (...values: unknown[]) => unknown;
      return evaluate(
        currentUid === null ? null : { uid: currentUid },
        new RuleSnapshot(store, ''),
        new RuleSnapshot(store, at),
        new RuleSnapshot(after, at),
        Date.now() + serverOffset,
        ...Object.values(wildcards),
      ) === true;
    } catch {
      return false;
    }
  };

  if (passes()) return true;
  for (const segment of segments(path)) {
    const wildcard = Object.keys(node).find((key) => key.startsWith('$'));
    const exact = node[segment];
    if (isRuleNode(exact)) {
      node = exact;
    } else if (wildcard !== undefined && isRuleNode(node[wildcard])) {
      wildcards[wildcard] = segment;
      node = node[wildcard];
    } else {
      return false;
    }
    at += `/${segment}`;
    if (passes()) return true;
  }
  return false;
}

function denied(kind: string, path: string): Error {
  return Object.assign(new Error(`PERMISSION_DENIED: ${kind} at /${path}`), {
    code: 'PERMISSION_DENIED',
  });
}

function infoValue(path: string): Stored {
  if (path === `${INFO_PREFIX}serverTimeOffset`) return serverOffset;
  return path === `${INFO_PREFIX}connected` ? connected : null;
}

function snapshotOf(value: Stored): FakeSnapshot {
  return { val: () => toValue(value), exists: () => value !== null };
}

function currentValue(path: string): Stored {
  return path.startsWith(INFO_PREFIX) ? infoValue(path) : childOf(store, path);
}

function notifyListeners(): void {
  for (const listener of [...listeners]) {
    const value = currentValue(listener.path);
    const serialized = JSON.stringify(value);
    if (serialized !== listener.last && listeners.includes(listener)) {
      listener.last = serialized;
      const previous = currentUid;
      currentUid = listener.uid;
      listener.notify(snapshotOf(value));
      currentUid = previous;
    }
  }
}

function commit(entries: readonly (readonly [string, Stored])[]): void {
  let after = store;
  for (const [path, value] of entries) after = withChild(after, segments(path), value);
  const refused = entries.find(([path]) => !isAllowed('write', path, after));
  if (refused) throw denied('write', refused[0]);
  store = after;
  notifyListeners();
}

async function attempt<T>(task: () => T): Promise<T> {
  await Promise.resolve();
  return task();
}

/** Keeps the caller's identity across the simulated network delay. */
function asCaller<T>(owner: string | null, task: () => T): Promise<T> {
  const caller = currentUid ?? owner;
  return attempt(() => {
    const previous = currentUid;
    currentUid = caller;
    try {
      return task();
    } finally {
      currentUid = previous;
    }
  });
}

// --- Test controls -------------------------------------------------------------------------

export const fakeDb = {
  /** Replaces the whole database, signs everyone out and removes listeners. */
  reset(seed: unknown = null): void {
    store = toStored(seed, 'seed');
    currentUid = null;
    serverOffset = 0;
    listeners = [];
    connected = true;
    disconnectWrites = [];
  },
  signInAs(uid: string | null): void {
    currentUid = uid;
  },
  /** Reads and writes that skip the rules but keep the storage behaviour. */
  read(path: string): unknown {
    return toValue(childOf(store, path));
  },
  write(path: string, value: unknown): void {
    store = withChild(store, segments(path), toStored(value, path));
    notifyListeners();
  },
  setServerOffset(milliseconds: number): void {
    serverOffset = milliseconds;
    notifyListeners();
  },
  /** What the client SDK reports in .info/connected. */
  setConnected(value: boolean): void {
    connected = value;
    notifyListeners();
  },
  /** The server notices that a player is gone and runs their onDisconnect writes, rules included. */
  dropConnection(uid: string): void {
    const due = disconnectWrites.filter((write) => write.uid === uid);
    disconnectWrites = disconnectWrites.filter((write) => write.uid !== uid);
    const previous = currentUid;
    currentUid = uid;
    for (const { path, value } of due) {
      try {
        commit([[path, toStored(value, path)]]);
      } catch {
        // A refused write is dropped by the server.
      }
    }
    currentUid = previous;
  },
};

/** Runs a task as one player. Do not run tasks of different players at the same time. */
export async function asUser<T>(uid: string | null, task: () => Promise<T>): Promise<T> {
  const previous = currentUid;
  currentUid = uid;
  try {
    return await task();
  } finally {
    currentUid = previous;
  }
}

// --- The surface of src/lib/firebase -------------------------------------------------------

export const firebaseApp = {};
export const firebaseDatabase = {};
export const firebaseAuth = {
  get currentUser(): User | null {
    return currentUid === null ? null : { uid: currentUid };
  },
};

export function signInAnonymously(): Promise<{ user: User }> {
  return currentUid === null
    ? Promise.reject(new Error('fake: call asUser() or fakeDb.signInAs() first'))
    : Promise.resolve({ user: { uid: currentUid } });
}

export function ref(_database: unknown, path: string): FakeReference {
  return { path, uid: currentUid };
}

export function get({ path, uid }: FakeReference): Promise<FakeSnapshot> {
  return asCaller(uid, () => {
    // The SDK sends get() to the server, which has no .info data.
    if (path.startsWith(INFO_PREFIX)) throw new Error('fake: read .info paths with onValue()');
    if (!isAllowed('read', path, store)) throw denied('read', path);
    return snapshotOf(childOf(store, path));
  });
}

export function onValue(
  { path, uid }: FakeReference,
  notify: (snapshot: FakeSnapshot) => void,
  onError?: ((error: Error) => void) | null,
  options?: { onlyOnce?: boolean },
): Unsubscribe {
  if (!path.startsWith(INFO_PREFIX) && !isAllowed('read', path, store)) {
    onError?.(denied('read', path));
    return () => undefined;
  }
  const value = currentValue(path);
  if (options?.onlyOnce) {
    notify(snapshotOf(value));
    return () => undefined;
  }
  const listener: Listener = { path, uid: currentUid ?? uid, last: JSON.stringify(value), notify };
  listeners.push(listener);
  notify(snapshotOf(value));
  return () => {
    listeners = listeners.filter((candidate) => candidate !== listener);
  };
}

export function set({ path, uid }: FakeReference, value: unknown): Promise<void> {
  return asCaller(uid, () => { commit([[path, toStored(value, path)]]); });
}

export function update({ path, uid }: FakeReference, values: Record<string, unknown>): Promise<void> {
  return asCaller(uid, () => {
    commit(Object.entries(values).map(([key, value]) => [`${path}/${key}`, toStored(value, key)] as const));
  });
}

export function runTransaction(
  { path, uid }: FakeReference,
  updater: (current: unknown) => unknown,
): Promise<{ committed: boolean; snapshot: FakeSnapshot }> {
  return asCaller(uid, () => {
    if (!isAllowed('read', path, store)) throw denied('read for transaction', path);
    const stored = childOf(store, path);
    let next = updater(null);
    if (next !== undefined && stored !== null) next = updater(toValue(stored));
    if (next === undefined) return { committed: false, snapshot: snapshotOf(stored) };
    commit([[path, toStored(next, path)]]);
    return { committed: true, snapshot: snapshotOf(childOf(store, path)) };
  });
}

export function onDisconnect(
  { path, uid }: FakeReference,
): { set(value: unknown): Promise<void>; cancel(): Promise<void> } {
  const forget = (): void => {
    disconnectWrites = disconnectWrites.filter((write) => write.uid !== uid || write.path !== path);
  };
  return {
    set: (value) => {
      forget();
      disconnectWrites.push({ uid, path, value });
      return Promise.resolve();
    },
    cancel: () => {
      forget();
      return Promise.resolve();
    },
  };
}
