import { asUser, fakeDb, firebaseDatabase, get, ref, set, update } from '../support/fakeFirebase';

export interface RulesActor {
  get(path: string): Promise<unknown>;
  set(path: string, value: unknown): Promise<void>;
  update(path: string, values: Record<string, unknown>): Promise<void>;
}

/** Runs one set of rules tests against the in-memory database or the Firebase emulator. */
export interface RulesHarness {
  /** Replaces the whole database without applying the rules. */
  reset(seed: unknown): Promise<void>;
  as(uid: string | null): RulesActor;
  close(): Promise<void>;
}

function createInMemoryHarness(): RulesHarness {
  const at = (path: string) => ref(firebaseDatabase, path);
  return {
    reset: (seed) => {
      fakeDb.reset(seed);
      return Promise.resolve();
    },
    as: (uid) => ({
      get: async (path) => (await asUser(uid, () => get(at(path)))).val(),
      set: (path, value) => asUser(uid, () => set(at(path), value)),
      update: (path, values) => asUser(uid, () => update(at(path), values)),
    }),
    close: () => Promise.resolve(),
  };
}

/** "vitest --mode emulator" runs the same tests against the real rules engine. */
export async function createRulesHarness(): Promise<RulesHarness> {
  if (import.meta.env.MODE !== 'emulator') return createInMemoryHarness();
  const { createEmulatorHarness } = await import('./emulatorHarness');
  return createEmulatorHarness();
}

export async function expectAllowed(action: Promise<unknown>): Promise<void> {
  await action;
}

export async function expectDenied(action: Promise<unknown>): Promise<void> {
  const outcome = await action.then(
    () => 'allowed',
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
  if (!/permission_denied/iu.test(outcome)) {
    throw new Error(`Expected a permission error, got: ${outcome}`);
  }
}
