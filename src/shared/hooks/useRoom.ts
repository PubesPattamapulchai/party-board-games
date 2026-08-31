import { useEffect, useState } from 'react';
import { subscribeRoom } from '../services/roomService';
import type { GameRoom, RoomCode } from '../types/room';

export interface UseRoomResult {
  room: GameRoom | null;
  loading: boolean;
  error: Error | null;
}

interface RoomSubscriptionState extends UseRoomResult {
  roomCode: RoomCode;
}

export function useRoom(roomCode: RoomCode | null | undefined): UseRoomResult {
  const [subscriptionState, setSubscriptionState] = useState<RoomSubscriptionState | null>(null);

  useEffect(() => {
    if (!roomCode) {
      return undefined;
    }

    let active = true;
    let unsubscribe: (() => void) | undefined;

    try {
      unsubscribe = subscribeRoom(
        roomCode,
        (nextRoom) => {
          if (active) {
            setSubscriptionState({ roomCode, room: nextRoom, loading: false, error: null });
          }
        },
        (subscriptionError) => {
          if (active) {
            setSubscriptionState({
              roomCode,
              room: null,
              loading: false,
              error: subscriptionError,
            });
          }
        },
      );
    } catch (subscriptionError: unknown) {
      const error =
        subscriptionError instanceof Error
          ? subscriptionError
          : new Error('Unable to subscribe to room');

      queueMicrotask(() => {
        if (active) {
          setSubscriptionState({ roomCode, room: null, loading: false, error });
        }
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [roomCode]);

  if (!roomCode) {
    return { room: null, loading: false, error: null };
  }

  if (subscriptionState?.roomCode !== roomCode) {
    return { room: null, loading: true, error: null };
  }

  return subscriptionState;
}
