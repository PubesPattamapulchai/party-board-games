import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '../art/icons';

function isHoldKey(event: KeyboardEvent): boolean {
  return event.key === ' ' || event.key === 'Enter';
}

/**
 * A face-down card that shows its secret only while it is held, so nobody nearby sees it by
 * accident. People who cannot hold can keep it open with the second button.
 */
export function SecretReveal({ children, pinnedContent }: {
  children: ReactNode;
  /** Secret controls that need a free hand, so they appear only while the card is kept open. */
  pinnedContent?: ReactNode;
}) {
  const [held, setHeld] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = held || pinned;
  const release = (): void => { setHeld(false); };

  return (
    <div className="secret-reveal" data-open={open || undefined} data-pinned={pinned || undefined}>
      <div className="secret-reveal__stage">
        <button
          className="secret-reveal__back"
          onBlur={release}
          onContextMenu={(event) => { event.preventDefault(); }}
          onKeyDown={(event) => {
            if (!isHoldKey(event)) return;
            event.preventDefault();
            setHeld(true);
          }}
          onKeyUp={(event) => { if (isHoldKey(event)) release(); }}
          onLostPointerCapture={release}
          onPointerCancel={release}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setHeld(true);
          }}
          onPointerUp={release}
          type="button"
        >
          <Icon name="lock" />
          <span>กดค้างเพื่อดู</span>
          <small>ปล่อยมือแล้วการ์ดจะปิดเอง</small>
        </button>
        <div aria-hidden={!open} className="secret-reveal__face">{children}</div>
      </div>
      <button className="text-link" onClick={() => { setPinned(!pinned); }} type="button">
        {pinned ? 'ปิดการ์ด' : 'กดค้างไม่ถนัด เปิดค้างไว้'}
      </button>
      {pinned ? pinnedContent : null}
    </div>
  );
}
