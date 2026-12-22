import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * Accessible modal on top of the native <dialog> element:
 * focus trap and Escape come from the browser, backdrop click closes it.
 */
export default function Modal({ title, subtitle, onClose, children, size = 'md' }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();

    const frame = window.requestAnimationFrame(() => {
      const preferred =
        dialog.querySelector('[data-autofocus]') ||
        dialog.querySelector(
          'input:not([aria-hidden="true"]):not(.learn-hidden-input), textarea, select',
        );
      if (preferred) preferred.focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, []);

  const handleBackdrop = (event) => {
    if (event.target === dialogRef.current) onClose();
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      className={`modal modal--${size}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdrop}
    >
      <div className="modal__panel glass">
        <header className="modal__head">
          <div className="modal__title">
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen">
            <X size={19} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </dialog>,
    document.body,
  );
}
