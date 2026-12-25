import { useEffect, useState } from 'react';
import { subscribeServerTimeOffset } from '../services/serverClockService';

/** Server time that updates every tick, or null until the server offset is known. */
export function useServerClock(tickMs = 1_000): number | null {
  const [offset, setOffset] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => subscribeServerTimeOffset(setOffset), []);

  useEffect(() => {
    if (offset === null) return undefined;
    const tick = (): void => { setNow(Date.now() + offset); };
    const firstTick = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, tickMs);
    return () => {
      window.clearTimeout(firstTick);
      window.clearInterval(interval);
    };
  }, [offset, tickMs]);

  return now;
}
