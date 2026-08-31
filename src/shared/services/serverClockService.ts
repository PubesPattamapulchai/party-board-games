import { firebaseDatabase, get, onValue, ref, type Unsubscribe } from '../../lib/firebase';

export type ServerTimeOffsetSubscriber = (offsetMs: number) => void;

function parseServerOffset(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Firebase server time offset is unavailable');
  }
  return value;
}

export async function getServerNow(): Promise<number> {
  const snapshot = await get(ref(firebaseDatabase, '.info/serverTimeOffset'));
  return Date.now() + parseServerOffset(snapshot.val());
}

export function subscribeServerTimeOffset(
  onOffset: ServerTimeOffsetSubscriber,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onValue(
    ref(firebaseDatabase, '.info/serverTimeOffset'),
    (snapshot) => {
      try {
        onOffset(parseServerOffset(snapshot.val()));
      } catch (error: unknown) {
        onError?.(error instanceof Error ? error : new Error('Unable to sync server clock'));
      }
    },
    (error) => onError?.(error),
  );
}
