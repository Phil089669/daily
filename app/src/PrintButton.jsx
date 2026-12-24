import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';

const PrintSheet = lazy(() => import('./PrintSheet.jsx'));

/**
 * Opens the browser print preview (and "Save as PDF") for a dedicated sheet.
 * The sheet is rendered in a portal on <body>; print CSS hides the whole app
 * around it, so the topbar, dock and buttons never reach the paper.
 */
export default function PrintButton({
  kind = 'day',
  state,
  today,
  selectedDate = '',
  label = 'Drucken',
  className = '',
}) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    let closed = false;
    let fallback = 0;
    const clear = () => {
      closed = true;
      setActive(false);
    };
    window.addEventListener('afterprint', clear);
    const timer = window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // If printing is blocked, the sheet stays hidden on screen; close it.
        clear();
        return;
      }
      // Some browsers never send afterprint (or close the dialog silently).
      // Reset after a short pause so the button can never stay disabled.
      if (!closed) fallback = window.setTimeout(clear, 2500);
    }, 80);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(fallback);
      window.removeEventListener('afterprint', clear);
    };
  }, [active]);

  const trigger = (
    <button
      type="button"
      className={`btn btn--soft btn--sm dc-print-trigger${className ? ` ${className}` : ''}`}
      onClick={() => setActive(true)}
      disabled={active}
      data-print-trigger={kind}
    >
      <Printer size={15} aria-hidden="true" />
      {label}
    </button>
  );

  if (!active) return trigger;
  return (
    <>
      {trigger}
      {typeof document !== 'undefined'
        ? createPortal(
            <Suspense fallback={null}>
              <PrintSheet
                kind={kind}
                state={state}
                today={today}
                selectedDate={selectedDate || today}
              />
            </Suspense>,
            document.body,
          )
        : null}
    </>
  );
}
