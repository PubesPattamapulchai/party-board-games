const UINT32_RANGE = 0x1_0000_0000;

/** Cryptographically strong number from 0 (inclusive) to 1 (exclusive). */
export function secureRandom(): number {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return (values[0] ?? 0) / UINT32_RANGE;
}
