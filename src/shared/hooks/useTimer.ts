import { useEffect, useMemo, useRef, useState } from 'react';
import { subscribeServerTimeOffset } from '../services/serverClockService';

export interface UseTimerOptions {
  endsAt: number | null | undefined;
  tickRateMs?: number;
  onExpire?: () => void;
}

export interface UseTimerResult {
  remainingMs: number;
  remainingSeconds: number;
  isRunning: boolean;
  isExpired: boolean;
  isSynchronized: boolean;
}

interface TimerState {
  endsAt: number;
  remainingMs: number;
}

function getRemainingMs(
  endsAt: number | null | undefined,
  serverOffsetMs: number | null,
): number {
  return endsAt && serverOffsetMs !== null
    ? Math.max(0, endsAt - (Date.now() + serverOffsetMs))
    : 0;
}

export function useTimer({
  endsAt,
  tickRateMs = 250,
  onExpire,
}: UseTimerOptions): UseTimerResult {
  const [serverOffsetMs, setServerOffsetMs] = useState<number | null>(null);
  const [timerState, setTimerState] = useState<TimerState | null>(() =>
    endsAt ? { endsAt, remainingMs: 0 } : null,
  );
  const onExpireRef = useRef(onExpire);
  const expiredForRef = useRef<number | null>(null);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(
    () => subscribeServerTimeOffset(setServerOffsetMs),
    [],
  );

  useEffect(() => {
    if (!endsAt || serverOffsetMs === null) {
      expiredForRef.current = null;
      return undefined;
    }

    if (!Number.isFinite(tickRateMs) || tickRateMs < 50) {
      throw new RangeError('Timer tick rate must be at least 50 milliseconds');
    }

    const tick = (): void => {
      const nextRemainingMs = getRemainingMs(endsAt, serverOffsetMs);
      setTimerState({ endsAt, remainingMs: nextRemainingMs });

      if (nextRemainingMs === 0 && expiredForRef.current !== endsAt) {
        expiredForRef.current = endsAt;
        onExpireRef.current?.();
      }
    };

    expiredForRef.current = null;
    const timeoutId = window.setTimeout(tick, 0);
    const intervalId = window.setInterval(tick, tickRateMs);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [endsAt, serverOffsetMs, tickRateMs]);

  const remainingMs = endsAt
    ? timerState?.endsAt === endsAt
      ? timerState.remainingMs
      : getRemainingMs(endsAt, serverOffsetMs)
    : 0;

  return useMemo(
    () => ({
      remainingMs,
      remainingSeconds: Math.ceil(remainingMs / 1000),
      isRunning: Boolean(endsAt) && remainingMs > 0,
      isExpired: Boolean(endsAt) && serverOffsetMs !== null && remainingMs === 0,
      isSynchronized: serverOffsetMs !== null,
    }),
    [endsAt, remainingMs, serverOffsetMs],
  );
}
