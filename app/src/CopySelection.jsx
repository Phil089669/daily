import { useEffect, useRef } from 'react';

/**
 * Honest fallback for copying: shows the exact text in a read-only field.
 * When `open` is true (copy failed), the field is opened, focused and
 * selected so the user can copy it with the keyboard.
 */
export default function CopySelection({ text, open = false, label = 'Auswahl anzeigen', hint = '' }) {
  const detailsRef = useRef(null);
  const areaRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    if (detailsRef.current) detailsRef.current.open = true;
    const area = areaRef.current;
    if (area) {
      area.focus({ preventScroll: false });
      area.select();
    }
  }, [open, text]);
  if (!text) return null;
  const lines = String(text).split('\n').length;
  const rows = Math.min(10, Math.max(3, lines));
  return (
    <details
      className="dc-copy-fallback"
      ref={detailsRef}
      data-copy-fallback
      data-copy-fallback-open={open ? 'true' : 'false'}
    >
      <summary>{label}</summary>
      <p className="dc-copy-fallback__hint">
        {hint ||
          'Wenn die Zwischenablage gesperrt ist oder sich nicht lesen lässt: Der Text unten ist ausgewählt. Kopiere ihn mit Strg+C (Windows) oder Cmd+C (Mac).'}
      </p>
      <textarea
        ref={areaRef}
        className="dc-copy-fallback__text"
        readOnly
        rows={rows}
        value={text}
        aria-label="Text zum Kopieren"
        data-copy-fallback-text
        onFocus={(event) => event.currentTarget.select()}
      />
    </details>
  );
}
