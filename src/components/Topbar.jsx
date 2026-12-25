import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, formatLongDate, formatWeekdayDate } from '../lib/dates.js';

const OFFSETS = [
  { offset: -1, label: 'Gestern' },
  { offset: 0, label: 'Heute' },
  { offset: 1, label: 'Morgen' },
];

export default function Topbar({
  viewTitle,
  viewHint,
  selectedDate,
  today,
  onSelectDate,
  progress,
  showCalendar = true,
}) {
  const [open, setOpen] = useState(false);
  const dateNavRef = useRef(null);
  const dateButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointer = (event) => {
      if (dateNavRef.current && !dateNavRef.current.contains(event.target)) setOpen(false);
    };
    const handleKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      window.requestAnimationFrame(() => dateButtonRef.current?.focus());
    };

    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const chooseDate = (key, fromPopover = false) => {
    if (key) onSelectDate(key);
    setOpen(false);
    if (fromPopover) {
      window.requestAnimationFrame(() => dateButtonRef.current?.focus());
    }
  };

  return (
    <header className={`topbar${showCalendar ? '' : ' topbar--simple'}`}>
      <div className="topbar__title">
        <span className="topbar__eyebrow">Tagesklar</span>
        <h1>{viewTitle}</h1>
        <p className="topbar__hint">{viewHint}</p>
      </div>

      {showCalendar ? (
        <>
      <div className="topbar__controls">
        <div className="date-nav" ref={dateNavRef}>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onSelectDate(addDays(selectedDate, -1))}
            aria-label="Vorheriger Tag"
            title="Vorheriger Tag"
          >
            <ChevronLeft size={20} />
          </button>

          <button
            ref={dateButtonRef}
            type="button"
            className="date-btn"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-controls="date-popover"
            title="Datum wählen"
          >
            <CalendarDays size={16} aria-hidden="true" />
            <span className="date-btn__long">{formatLongDate(selectedDate)}</span>
            <span className="date-btn__short">{formatWeekdayDate(selectedDate)}</span>
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={open ? 'is-open' : undefined}
            />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => onSelectDate(addDays(selectedDate, 1))}
            aria-label="Nächster Tag"
            title="Nächster Tag"
          >
            <ChevronRight size={20} />
          </button>

          {open ? (
            <div
              id="date-popover"
              className="date-popover glass"
              role="dialog"
              aria-label="Datum wählen"
            >
              <p className="date-popover__label">Schnell wechseln</p>
              <div className="quick-dates">
                {OFFSETS.map(({ offset, label }) => {
                  const date = addDays(today, offset);
                  const active = selectedDate === date;
                  return (
                    <button
                      key={label}
                      type="button"
                      className={`quick-chip${active ? ' is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => chooseDate(date, true)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <label className="date-popover__field">
                <span>Anderes Datum</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => {
                    // Keep the popover open while typing so partial date input does not close it.
                    if (event.target.value) onSelectDate(event.target.value);
                  }}
                />
              </label>
            </div>
          ) : null}
        </div>

        <div className="quick-dates quick-dates--inline" role="group" aria-label="Schneller Datumswechsel">
          {OFFSETS.map(({ offset, label }) => {
            const date = addDays(today, offset);
            const active = selectedDate === date;
            return (
              <button
                key={label}
                type="button"
                className={`quick-chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => chooseDate(date)}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="top-progress"
        role="progressbar"
        aria-label="Tagesfortschritt"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.pct}
      >
        <div className="top-progress__text">
          <span>Tagesfortschritt</span>
          <strong>{progress.pct} %</strong>
        </div>
        <div className="top-progress__track" aria-hidden="true">
          <span style={{ width: `${progress.pct}%` }} />
        </div>
      </div>
        </>
      ) : null}
    </header>
  );
}
