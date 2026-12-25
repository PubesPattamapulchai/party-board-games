import { isValidRoomCode, normalizeRoomCode, ROOM_CODE_LENGTH } from './roomCode';

/** Room code from a path such as /room/AB2C, or null when the link is not a usable room link. */
export function parseRoomPath(pathname: string): string | null {
  const encoded = /^\/room\/([^/]+)\/?$/u.exec(pathname)?.[1];
  if (!encoded) return null;
  try {
    return decodeURIComponent(encoded);
  } catch {
    return null;
  }
}

export function readRoomCodeInput(value: string): { code: string } | { error: string } {
  const code = normalizeRoomCode(value);
  if (isValidRoomCode(code)) return { code };
  if (code.length !== ROOM_CODE_LENGTH) return { error: `รหัสห้องมี ${String(ROOM_CODE_LENGTH)} ตัว` };
  return /^[A-Z0-9]+$/u.test(code)
    ? { error: 'รหัสห้องไม่มีเลข 0, 1 และตัว I, O' }
    : { error: 'รหัสห้องใช้ตัวอักษรอังกฤษและตัวเลขเท่านั้น' };
}
