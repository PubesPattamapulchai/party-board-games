import { firebaseDatabase, onValue, ref, type Unsubscribe } from '../../lib/firebase';

export type ServerTimeOffsetSubscriber = (offsetMs: number) => void;

function parseServerOffset(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Firebase server time offset is unavailable');
  }
  return value;
}

/** .info paths exist only in the client SDK, so they must be read with a listener, not get(). */
export function getServerNow(): Promise<number> {
  return new Promise((resolve, reject) => {
    onValue(
      ref(firebaseDatabase, '.info/serverTimeOffset'),
      (snapshot) => {
        try {
          resolve(Date.now() + parseServerOffset(snapshot.val()));
        } catch (error: unknown) {
          reject(error instanceof Error ? error : new Error('Unable to sync server clock'));
        }
      },
      reject,
      { onlyOnce: true },
    );
  });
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
