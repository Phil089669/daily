import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { chooseReturnFocus, isInsideOpenDialog } from './modalFocus.js';

/**
 * Accessible modal on top of the native <dialog> element:
 * explicit Tab trap, Escape close, safe focus return to the opener and
 * optional onEscape callback for dialogs that close differently on Escape.
 * returnFocusSelector names the explicit fallback target when a state change
 * replaces the opener (never a global guess).
 */
export default function Modal({
  title,
  subtitle,
  onClose,
  onEscape,
  returnFocusSelector,
  children,
  size = 'md',
}) {
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(null);
  const returnFocusSelectorRef = useRef(returnFocusSelector);
  returnFocusSelectorRef.current = returnFocusSelector;
  const titleId = useId();
  const subtitleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const opener =
      document.activeElement instanceof HTMLElement && document.activeElement !== document.body
        ? document.activeElement
        : null;
    if (opener && !dialog.contains(opener)) returnFocusRef.current = opener;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();

    const getFocusable = () =>
      [
        ...dialog.querySelectorAll(
          'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ].filter(
        (element) =>
          element.getClientRects().length > 0 &&
          element.getAttribute('aria-hidden') !== 'true' &&
          !element.closest('[hidden]'),
      );

    const frame = window.requestAnimationFrame(() => {
      const preferred =
        dialog.querySelector('[data-autofocus]') ||
        dialog.querySelector(
          'input:not([aria-hidden="true"]):not(.learn-hidden-input), textarea, select',
        );
      if (preferred) preferred.focus();
    });

    const handleTab = (event) => {
      if (event.key !== 'Tab') return;
      const openDialogs = [...document.querySelectorAll('dialog[open]')];
      if (openDialogs.length && openDialogs[openDialogs.length - 1] !== dialog) return;
      const list = getFocusable();
      if (!list.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (!dialog.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleTab, true);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleTab, true);
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
      const target = returnFocusRef.current;
      const restore = () => {
        // Never steal focus from a newer open dialog or from content that a
        // follow-up state already focused (for example a result view).
        const activeNow = document.activeElement;
        if (activeNow && activeNow !== dialog && isInsideOpenDialog(activeNow)) return;
        const selector = returnFocusSelectorRef.current;
        const fallback = selector ? document.querySelector(selector) : null;
        const next = chooseReturnFocus({
          opener: target,
          fallback,
          activeNow,
          isUsable: (node) =>
            node !== dialog &&
            !dialog.contains(node) &&
            node.isConnected &&
            node.getClientRects().length > 0 &&
            typeof node.focus === 'function',
        });
        if (next) next.focus({ preventScroll: true });
      };
      window.requestAnimationFrame(restore);
      window.setTimeout(restore, 60);
    };
  }, []);

  const handleBackdrop = (event) => {
    if (event.target === dialogRef.current) onClose();
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      className={`modal modal--${size}`}
      aria-labelledby={titleId}
      aria-describedby={subtitle ? subtitleId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (onEscape) onEscape();
        else onClose();
      }}
      onClick={handleBackdrop}
    >
      <div className="modal__panel glass">
        <header className="modal__head">
          <div className="modal__title">
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p id={subtitleId}>{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Schließen">
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </dialog>,
    document.body,
  );
}
