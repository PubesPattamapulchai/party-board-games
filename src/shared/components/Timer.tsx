import { useTimer } from '../hooks/useTimer';

export interface TimerProps {
  endsAt: number | null | undefined;
  onExpire?: () => void;
  className?: string;
  label?: string;
}

function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function Timer({ endsAt, onExpire, className = '', label = 'เวลาที่เหลือ' }: TimerProps) {
  const { remainingSeconds, isExpired, isSynchronized } = useTimer({ endsAt, onExpire });

  return (
    <div
      aria-label={label}
      aria-live={remainingSeconds <= 10 ? 'assertive' : 'off'}
      className={['timer', isSynchronized && remainingSeconds <= 10 ? 'timer--urgent' : '', isExpired ? 'timer--expired' : '', className]
        .filter(Boolean)
        .join(' ')}
      role="timer"
    >
      {isSynchronized ? formatTime(remainingSeconds) : '--:--'}
    </div>
  );
}
