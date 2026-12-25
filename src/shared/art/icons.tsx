import type { ReactNode } from 'react';

const PATHS = {
  lock: <><path d="M5 11h14v10H5z" /><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2.5" /></>,
  check: <path d="m4 13 5 5L20 6" />,
  close: <path d="M5 5l14 14M19 5 5 19" />,
  left: <path d="M20 12H4M11 5l-7 7 7 7" />,
  right: <path d="M4 12h16M13 5l7 7-7 7" />,
  up: <path d="M12 20V4M5 11l7-7 7 7" />,
  down: <path d="M12 4v16M5 13l7 7 7-7" />,
  plus: <path d="M12 4v16M4 12h16" />,
  minus: <path d="M4 12h16" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

/** Decorative: the control it sits in always has its own text or label. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true" className="icon" fill="none" stroke="currentColor"
      strokeLinecap="square" strokeWidth="3" viewBox="0 0 24 24"
    >
      {PATHS[name]}
    </svg>
  );
}
