import type { ReactNode } from 'react';

export type Mood = 'calm' | 'smug' | 'sad' | 'dead';

const SKINS = ['#ffd2a6', '#f2b27c', '#d98f55', '#a9683a', '#ffc2ad'];
const HAIRS = ['#17120f', '#6b3413', '#b3202a', '#2a3f9d', '#5a2d83'];
const SHIRTS = ['#e4141f', '#1296db', '#0d9a5f', '#f08a00', '#8a3fc4', '#ffd400'];

/** Same player id, same face, on every screen. */
function hash(text: string): number {
  let value = 2_166_136_261;
  for (const character of text) value = Math.imul(value ^ (character.codePointAt(0) ?? 0), 16_777_619);
  return value >>> 0;
}

const HAIR_STYLES: ((fill: string) => ReactNode)[] = [
  (fill) => <path d="M13 31c-3-26 41-26 38 0-4-7-9-10-15-10-9 0-18 2-23 10z" fill={fill} />,
  (fill) => <path d="M11 44c-6-42 48-42 42 0h-6V28c-10 1-20-2-26-7-1 4-3 6-4 7v16z" fill={fill} />,
  (fill) => <path d="M13 29l-3-12 9 4 2-12 9 7 6-9 5 10 9-4-1 11 6 6c-12-5-30-6-42-1z" fill={fill} />,
  (fill) => <><circle cx="32" cy="9" fill={fill} r="7" /><path d="M13 30c-1-22 39-22 38 0-8-9-30-9-38 0z" fill={fill} /></>,
  (fill) => <><path d="M12 25h40l-3-8C44 7 20 7 15 17z" fill={fill} /><path d="M12 25h46" /></>,
  (fill) => <path d="M12 34c-7-6-3-17 5-17 1-9 13-12 18-6 8-4 16 3 14 10 6 2 7 10 3 13-2-7-7-10-12-10-9 1-19 0-28 10z" fill={fill} />,
];

const FACES: Record<Mood, ReactNode> = {
  calm: <><circle cx="24" cy="35" fill="#17120f" r="2.6" stroke="none" /><circle cx="40" cy="35" fill="#17120f" r="2.6" stroke="none" /><path d="M26 45c4 3 8 3 12 0" fill="none" /></>,
  smug: <><path d="M19 30l9 3M45 30l-9 3" /><circle cx="26" cy="36" fill="#17120f" r="2.6" stroke="none" /><circle cx="42" cy="36" fill="#17120f" r="2.6" stroke="none" /><path d="M23 43c6 7 14 5 19-3" fill="none" /></>,
  sad: <><path d="M20 34l8-3M44 34l-8-3M26 49c4-5 9-5 12 0" fill="none" /><path d="M20 38h7v15h-7zM37 38h7v15h-7z" fill="#5cc8ff" strokeWidth="2" /></>,
  dead: <path d="M20 32l7 7M27 32l-7 7M37 32l7 7M44 32l-7 7M25 47h14" fill="none" />,
};

export interface AvatarProps {
  seed: string;
  mood?: Mood;
}

/** Decorative: the player's name is always next to it. */
export function Avatar({ seed, mood = 'calm' }: AvatarProps) {
  const value = hash(seed);
  const pick = <T,>(items: readonly T[], shift: number): T => items[(value >>> shift) % items.length] as T;
  return (
    <svg
      aria-hidden="true" className="avatar" data-mood={mood} stroke="#17120f"
      strokeLinejoin="round" strokeWidth="3" viewBox="0 0 64 64"
    >
      <path d="M8 66c0-14 10-18 24-18s24 4 24 18z" fill={pick(SHIRTS, 3)} />
      <path d="M15 32c0-24 34-24 34 0 0 14-7 23-17 23S15 46 15 32z" fill={pick(SKINS, 7)} />
      {pick(HAIR_STYLES, 11)(pick(HAIRS, 17))}
      {FACES[mood]}
    </svg>
  );
}
