import { useEffect, useRef } from 'react';
import { settleInsiderRound } from '../../shared/services/insiderService';
import type { RoomCode } from '../../shared/types/room';

const RETRY_MS = 1_000;

/**
 * Settles the round from the Host device whenever it is ready. It keeps trying, so a lost
 * connection or a refresh only delays the result. Settling twice never scores twice.
 */
export function useInsiderJudge(
  roomCode: RoomCode,
  ready: boolean,
  onError: (error: Error) => void,
): void {
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (!ready) return undefined;
    let stopped = false;
    let busy = false;

    const settle = async (): Promise<void> => {
      if (busy || stopped) return;
      busy = true;
      try {
        await settleInsiderRound(roomCode);
      } catch (error: unknown) {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- set by the cleanup below
        if (!stopped) onErrorRef.current(error instanceof Error ? error : new Error('สรุปรอบไม่สำเร็จ'));
      } finally {
        busy = false;
      }
    };

    void settle();
    const interval = window.setInterval(() => { void settle(); }, RETRY_MS);
    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [ready, roomCode]);
}
