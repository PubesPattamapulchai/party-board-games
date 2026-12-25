import type { ReactNode } from 'react';

/** A character saying what to do next. */
export function Speaker({ portrait, children }: { portrait: ReactNode; children: ReactNode }) {
  return (
    <div className="speaker">
      {portrait}
      <div className="balloon speaker__balloon">{children}</div>
    </div>
  );
}
