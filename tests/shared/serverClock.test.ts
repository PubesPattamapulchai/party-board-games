import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getServerNow } from '../../src/shared/services/serverClockService';
import { fakeDb } from '../support/fakeFirebase';

beforeEach(() => {
  fakeDb.reset();
  vi.useFakeTimers({ toFake: ['Date'], now: 1_000 });
});
afterEach(() => {
  vi.useRealTimers();
});

// The fake refuses get() on .info paths: the SDK sends it to the server, where .info does not exist.
it('adds the server offset to the device clock', async () => {
  fakeDb.setServerOffset(250);
  await expect(getServerNow()).resolves.toBe(1_250);
  fakeDb.setServerOffset(-400);
  await expect(getServerNow()).resolves.toBe(600);
});
