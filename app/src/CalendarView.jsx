import './css/lazy.css';
import { useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import CardHead from '../../src/components/CardHead.jsx';
import IcsImportPanel from './IcsImportPanel.jsx';
import {
  formatLongDate,
  formatShortDate,
  formatWeekdayDate,
  relativeDayLabel,
} from '../../src/lib/dates.js';
import { cleanAndNotify } from '../../src/lib/cleanInput.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function eventTime(event) {
  if (event.allDay) return 'Ganztägig';
  return `${event.start || '00:00'}${event.end ? `–${event.end}` : ''}`;
}

export default function CalendarView({
  state,
  today,
  selectedDate,
  onAddEvent,
  onDeleteEvent,
  onImportIcs,
  requestConfirm,
  openIcsImport = false,
  onIcsImportOpened,
}) {
  const [importOpen, setImportOpen] = useState(Boolean(openIcsImport));
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(selectedDate || today || '');
  const [start, setStart] = useState('16:00');
  const [end, setEnd] = useState('17:00');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [showAllPast, setShowAllPast] = useState(false);

  useEffect(() => {
    if (!openIcsImport) return;
    setImportOpen(true);
    onIcsImportOpened?.();
  }, [openIcsImport]);

  const events = Array.isArray(state?.events) ? state.events : [];
  const sorted = [...events].sort(
    (a, b) =>
      String(a.date || '').localeCompare(String(b.date || '')) ||
      String(a.start || '').localeCompare(String(b.start || '')),
  );
  const upcoming = sorted.filter((event) => String(event.date || '') >= today);
  const past = sorted
    .filter((event) => String(event.date || '') < today)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const todayEvents = sorted.filter((event) => event.date === today);

  const resetForm = () => {
    setTitle('');
    setNote('');
    setError('');
  };

  const openFormFromEmpty = () => {
    setFormOpen(true);
    setError('');
    window.setTimeout(() => {
      const input = document.getElementById('calendar-title-input');
      if (!input) return;
      input.focus();
      input.scrollIntoView({ block: 'center' });
    }, 60);
  };

  const submit = (event) => {
    event.preventDefault();
    const cleanTitle = cleanAndNotify(title, { singleLine: true, maxLength: 60 }).trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Titel für den Termin ein.');
      return;
    }
    if (!DATE_RE.test(date)) {
      setError('Bitte wähle ein gültiges Datum.');
      return;
    }
    if (!start) {
      setError('Bitte wähle eine Startzeit.');
      return;
    }
    if (end && end <= start) {
      setError('Das Ende muss nach dem Beginn liegen.');
      return;
    }
    onAddEvent?.({
      title: cleanTitle,
      date,
      start,
      end: end || '',
      note: cleanAndNotify(note, { maxLength: 500 }).trim(),
    });
    resetForm();
    setFormOpen(false);
    setFeedback('Termin gespeichert.');
  };

  const remove = (entry) => {
    const ask = () => {
      onDeleteEvent?.(entry.id);
      setFeedback('Termin gelöscht.');
    };
    if (requestConfirm) {
      requestConfirm({
        title: 'Termin löschen?',
        message: `„${entry.title}“ wird gelöscht.`,
        confirmLabel: 'Termin löschen',
        onConfirm: ask,
      });
    } else {
      ask();
    }
  };

  const renderEvent = (entry) => {
    const relative = relativeDayLabel(entry.date, today);
    return (
      <li key={entry.id} className="calendar-event glass">
        <span className="icon-tile icon-tile--sm tone-blue" aria-hidden="true">
          <CalendarDays size={16} />
        </span>
        <div className="calendar-event__body">
          <div className="calendar-event__top">
            <strong title={entry.title}>{entry.title}</strong>
            <span className="pill">
              <Clock size={12} aria-hidden="true" />
              {eventTime(entry)}
            </span>
            {entry.source === 'ics-import' ? (
              <span className="dc-import-tag" data-calendar-origin="ics">
                aus Kalender importiert
              </span>
            ) : null}
          </div>
          <p className="calendar-event__meta">
            {formatWeekdayDate(entry.date)} · {formatShortDate(entry.date)}
            {entry.allDay && entry.endDate && entry.endDate > entry.date
              ? ` – ${formatShortDate(entry.endDate)}`
              : ''}
            {relative ? ` · ${relative}` : ''}
          </p>
          {entry.note ? <p className="calendar-event__note" title={entry.note}>{entry.note}</p> : null}
        </div>
        <button
          type="button"
          className="icon-btn icon-btn--quiet"
          aria-label={`Termin „${entry.title}“ löschen`}
          title="Termin löschen"
          onClick={() => remove(entry)}
        >
          <Trash2 size={16} />
        </button>
      </li>
    );
  };

  return (
    <div className="view calendar-view">
      <section className="settings-hero glass" aria-labelledby="calendar-title">
        <div className="settings-hero__copy">
          <span className="pill pill--accent">
            <CalendarDays size={13} aria-hidden="true" />
            Kalender
          </span>
          <h2 id="calendar-title">Alle Termine an einem Ort.</h2>
          <p>
            Termine anlegen, nach Datum sortieren und im Blick behalten – unabhängig von
            anderen Bereichen. Alles bleibt in diesem Browser.
          </p>
        </div>
        <span className="icon-tile tone-blue settings-hero__icon" aria-hidden="true">
          <CalendarDays size={22} />
        </span>
      </section>

      <IcsImportPanel
        state={state}
        today={today}
        onImport={onImportIcs}
        open={importOpen}
        onOpenChange={setImportOpen}
      />

      {feedback ? (
        <p className="settings-permission-note" role="status">
          {feedback}
        </p>
      ) : null}

      <section className="card glass calendar-card" aria-labelledby="calendar-add-title">
        <CardHead
          icon={Plus}
          tone="blue"
          titleId="calendar-add-title"
          title="Termin eintragen"
          subtitle={`Heute ist ${formatLongDate(today)} – ${todayEvents.length} ${
            todayEvents.length === 1 ? 'Termin' : 'Termine'
          }.`}
          action={
            <button
              type="button"
              className={`btn btn--sm ${formOpen ? 'btn--ghost' : 'btn--primary'}`}
              onClick={() => {
                setFormOpen((value) => !value);
                setError('');
              }}
              aria-expanded={formOpen}
            >
              {formOpen ? <X size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
              {formOpen ? 'Schließen' : 'Neuer Termin'}
            </button>
          }
        />

        {formOpen ? (
          <form className="event-form calendar-form" onSubmit={submit} noValidate>
            <div className="field calendar-form__title">
              <label htmlFor="calendar-title-input">Titel</label>
              <input
                id="calendar-title-input"
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setError('');
                }}
                placeholder="z. B. Zahnarzt, Teamrunde, Abgabe"
                maxLength={60}
                required
                autoComplete="off"
              />
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="calendar-date-input">Datum</label>
                <input
                  id="calendar-date-input"
                  type="date"
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setError('');
                  }}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="calendar-start-input">Von</label>
                <input
                  id="calendar-start-input"
                  type="time"
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="calendar-end-input">Bis (optional)</label>
                <input
                  id="calendar-end-input"
                  type="time"
                  value={end}
                  onChange={(event) => setEnd(event.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="calendar-note-input">Notiz (optional)</label>
              <textarea
                id="calendar-note-input"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ort, Ansprechpartner oder was du mitbringen musst"
              />
            </div>
            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="event-form__actions">
              <button type="submit" className="btn btn--primary btn--sm">
                <Plus size={15} aria-hidden="true" />
                Termin speichern
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setFormOpen(false);
                  resetForm();
                }}
              >
                Abbrechen
              </button>
            </div>
          </form>
        ) : null}
      </section>

      <section className="card glass calendar-list-card" aria-labelledby="calendar-upcoming-title">
        <CardHead
          icon={CalendarDays}
          tone="teal"
          titleId="calendar-upcoming-title"
          title="Kommende Termine"
          subtitle={
            upcoming.length
              ? `${upcoming.length} ${upcoming.length === 1 ? 'Termin' : 'Termine'} ab heute.`
              : 'Noch nichts geplant.'
          }
        />
        {upcoming.length === 0 ? (
          <div className="calendar-empty calendar-empty--action">
            <p>
              Noch keine kommenden Termine. Trage deinen nächsten Termin ein – er erscheint dann
              auch auf „Heute“.
            </p>
            {!formOpen ? (
              <button type="button" className="btn btn--soft btn--sm" onClick={openFormFromEmpty}>
                <Plus size={15} aria-hidden="true" />
                Termin eintragen
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="calendar-list">{upcoming.map(renderEvent)}</ul>
        )}
      </section>

      {past.length > 0 ? (
        <details className="dc-fold dc-calendar-past" data-calendar-past>
          <summary>
            <span className="dc-fold__title">
              <Clock size={16} aria-hidden="true" />
              <strong>Vergangene Termine</strong>
            </span>
            <span className="dc-fold__meta">
              {past.length} {past.length === 1 ? 'Termin' : 'Termine'}
            </span>
            <ChevronDown className="dc-fold__chevron" size={16} aria-hidden="true" />
          </summary>
          <div className="dc-calendar-past__body">
            <ul className="calendar-list">
              {(showAllPast ? past : past.slice(0, 30)).map(renderEvent)}
            </ul>
            {past.length > 30 ? (
              <div className="calendar-past-more">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setShowAllPast((value) => !value)}
                >
                  {showAllPast ? 'Weniger anzeigen' : `Alle ${past.length} vergangenen Termine anzeigen`}
                </button>
              </div>
            ) : null}
          </div>
        </details>
      ) : null}
    </div>
  );
}
