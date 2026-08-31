import { useState } from 'react';
import type { RoomCode } from '../types/room';
import { Button } from './Button';

export interface RoomCodeDisplayProps {
  code: RoomCode;
  className?: string;
  copyLabel?: string;
}

export function RoomCodeDisplay({
  code,
  className = '',
  copyLabel = 'Copy room code',
}: RoomCodeDisplayProps) {
  const [copied, setCopied] = useState(false);

  const copyCode = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
      }, 1_500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={['room-code', className].filter(Boolean).join(' ')}>
      <span className="room-code__label">Room code</span>
      <output aria-label="Room code" className="room-code__value">
        {code}
      </output>
      <Button
        onClick={() => {
          void copyCode();
        }}
        variant="secondary"
      >
        {copied ? 'Copied' : copyLabel}
      </Button>
    </div>
  );
}
