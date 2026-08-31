import { useMemo } from 'react';
import type { Player, PlayerId, RoomCode } from '../types/room';
import { useRoom } from './useRoom';

export interface PlayerEntry {
  id: PlayerId;
  player: Player;
}

export interface UsePlayersResult {
  players: PlayerEntry[];
  loading: boolean;
  error: Error | null;
}

export function usePlayers(roomCode: RoomCode | null | undefined): UsePlayersResult {
  const { room, loading, error } = useRoom(roomCode);
  const players = useMemo<PlayerEntry[]>(
    () =>
      Object.entries(room?.players ?? {})
        .map(([id, player]) => ({ id, player }))
        .sort((left, right) => left.player.joinedAt - right.player.joinedAt),
    [room?.players],
  );

  return { players, loading, error };
}
