import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './UserDialog.css';

export default function UserDialog({ titleId, pending, onClose, children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current?.querySelector('button:not(:disabled), a[href]')?.focus();
    return () => previousFocus?.focus();
  }, []);

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !pending) {
      event.preventDefault();
      onClose();
    }
    if (event.key !== 'Tab') {
      return;
    }

    const focusable = Array.from(
      dialogRef.current.querySelectorAll('button:not(:disabled), a[href]'),
    );
    if (focusable.length === 0) {
      event.preventDefault();
    } else if (event.shiftKey && document.activeElement === focusable[0]) {
      event.preventDefault();
      focusable[focusable.length - 1].focus();
    } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
      event.preventDefault();
      focusable[0].focus();
    }
  }

  return createPortal(
    <div className="user-booking-dialog__backdrop">
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="user-booking-dialog"
        onKeyDown={handleKeyDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
