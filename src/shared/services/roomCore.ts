import { firebaseAuth, signInAnonymously, type User } from '../../lib/firebase';
import type { Player, PlayerId, RoomCode } from '../types/room';
import { isValidRoomCode, normalizeRoomCode } from '../utils/roomCode';

export const HOST_ONLY_MESSAGE = 'เฉพาะ Host เท่านั้นที่ทำได้';
export const ROOM_NOT_FOUND_MESSAGE = 'ไม่พบห้องนี้ หรือห้องถูกปิดแล้ว';

export function normalizeAndValidateRoomCode(roomCode: string): RoomCode {
  const code = normalizeRoomCode(roomCode);

  if (!isValidRoomCode(code)) {
    throw new Error('Room code must contain exactly four unambiguous characters');
  }

  return code;
}

export function roomPath(roomCode: RoomCode, childPath?: string): string {
  const code = normalizeAndValidateRoomCode(roomCode);
  return `rooms/${code}${childPath ? `/${childPath}` : ''}`;
}

export function normalizeName(name: string): string {
  const normalized = name.trim();

  if (normalized.length === 0) {
    throw new Error('Player name is required');
  }

  if (normalized.length > 40) {
    throw new Error('Player name must not exceed 40 characters');
  }

  return normalized;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Drops leftovers such as { connected: false }, which a removed player's device can write when
 * its connection finally closes.
 */
export function namedPlayers(value: unknown): Record<PlayerId, Player> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, player]) => isRecord(player) && typeof player.name === 'string',
    ),
  ) as Record<PlayerId, Player>;
}

export async function ensureAnonymousUser(): Promise<User> {
  if (firebaseAuth.currentUser) {
    return firebaseAuth.currentUser;
  }

  return (await signInAnonymously(firebaseAuth)).user;
}

export function isPermissionDenied(error: unknown): boolean {
  return error instanceof Error && /permission[_ ]denied/iu.test(error.message);
}
