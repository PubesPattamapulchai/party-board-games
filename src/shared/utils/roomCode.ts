export const ROOM_CODE_LENGTH = 4;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomIndex(maxExclusive: number): number {
  if (maxExclusive <= 0) {
    throw new RangeError('maxExclusive must be greater than zero');
  }

  const maximumUint32 = 0x1_0000_0000;
  const unbiasedLimit = maximumUint32 - (maximumUint32 % maxExclusive);
  const buffer = new Uint32Array(1);
  let value = maximumUint32;

  while (value >= unbiasedLimit) {
    crypto.getRandomValues(buffer);
    value = buffer[0] ?? maximumUint32;
  }

  return value % maxExclusive;
}

export function generateRoomCode(): string {
  let code = '';

  for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
    code += ROOM_CODE_ALPHABET.charAt(randomIndex(ROOM_CODE_ALPHABET.length));
  }

  return code;
}

export function normalizeRoomCode(value: string): string {
  return value.trim().toUpperCase();
}

export function isValidRoomCode(value: string): boolean {
  const code = normalizeRoomCode(value);

  if (code.length !== ROOM_CODE_LENGTH) {
    return false;
  }

  for (const character of code) {
    if (!ROOM_CODE_ALPHABET.includes(character)) {
      return false;
    }
  }

  return true;
}
