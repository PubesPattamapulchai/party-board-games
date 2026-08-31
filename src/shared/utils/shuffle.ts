export type RandomSource = () => number;

function validateRandomValue(value: number): void {
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new RangeError('Random source must return a finite number from 0 (inclusive) to 1 (exclusive)');
  }
}

export function shuffle<T>(values: readonly T[], random: RandomSource = Math.random): T[] {
  const result = [...values];

  for (let index = result.length - 1; index > 0; index -= 1) {
    const randomValue = random();
    validateRandomValue(randomValue);
    const swapIndex = Math.floor(randomValue * (index + 1));
    const current = result[index];
    const replacement = result[swapIndex];

    if (current === undefined || replacement === undefined) {
      throw new Error('Shuffle index is outside the source array');
    }

    result[index] = replacement;
    result[swapIndex] = current;
  }

  return result;
}
