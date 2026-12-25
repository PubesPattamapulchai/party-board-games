import { useEffect, useId, type ReactNode } from 'react';
import { Icon } from '../art/icons';
import { Button } from './Button';

export interface ModalProps {
  children: ReactNode;
  open: boolean;
  title: string;
  onClose: () => void;
  closeLabel?: string;
  closeOnBackdrop?: boolean;
  className?: string;
}

export function Modal({
  children,
  open,
  title,
  onClose,
  closeLabel = 'ปิด',
  closeOnBackdrop = true,
  className = '',
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <section
        aria-labelledby={titleId}
        aria-modal="true"
        className={['modal', className].filter(Boolean).join(' ')}
        role="dialog"
      >
        <header className="modal__header">
          <h2 id={titleId}>{title}</h2>
          <Button aria-label={closeLabel} onClick={onClose} variant="ghost">
            <Icon name="close" />
          </Button>
        </header>
        <div className="modal__content">{children}</div>
      </section>
    </div>
  );
}
