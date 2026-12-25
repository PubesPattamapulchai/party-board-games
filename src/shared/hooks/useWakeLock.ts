import { useEffect, useState } from 'react';

/** Keeps the screen on while active. Browsers drop the lock when the page is hidden, so it is asked for again. */
export function useWakeLock(active: boolean): { supported: boolean } {
  const [refused, setRefused] = useState(false);
  const available = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  useEffect(() => {
    if (!active || !available) return undefined;
    let lock: WakeLockSentinel | null = null;
    let disposed = false;

    const acquire = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (disposed) await next.release();
        else lock = next;
        setRefused(false);
      } catch {
        // For example a battery saver. The screen then tells the Host to keep it on by hand.
        setRefused(true);
      }
    };
    const onVisibilityChange = (): void => { void acquire(); };

    void acquire();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void lock?.release();
    };
  }, [active, available]);

  return { supported: available && !refused };
}
