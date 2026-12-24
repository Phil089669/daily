import { useRef, useState } from 'react';
import {
  CalendarPlus,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  FileUp,
  Link2,
  Upload,
} from 'lucide-react';
import {
  ICS_DAY_LABELS,
  ICS_SOURCE_LABEL,
  parseIcsCalendar,
  planIcsImport,
} from './icsImport.js';

const MAX_ICS_BYTES = 2_500_000;

function summaryAfterImport(summary) {
  const parts = [];
  if (summary.events) parts.push(`${summary.events} ${summary.events === 1 ? 'Termin' : 'Termine'}`);
  if (summary.exams) parts.push(`${summary.exams} ${summary.exams === 1 ? 'Klausur' : 'Klausuren'}`);
  if (summary.timetable)
    parts.push(`${summary.timetable} ${summary.timetable === 1 ? 'Stunde' : 'Stunden'}`);
  if (!parts.length) return 'Nichts übernommen.';
  return `${parts.join(', ')} übernommen · Herkunft „${ICS_SOURCE_LABEL}“.`;
}

function PreviewGroup({ group, title, count, checked, onToggle, items, renderMeta }) {
  if (!count.new && !count.duplicate) return null;
  return (
    <fieldset className="dc-ics-group" data-ics-group={group}>
      <legend>
        <label className="dc-ics-check">
          <input
            type="checkbox"
            checked={checked}
            disabled={count.new === 0}
            onChange={(event) => onToggle(event.target.checked)}
            data-ics-toggle={group}
          />
          <span>
            <strong>{title}</strong>{' '}
            <small>
              {count.new} neu
              {count.duplicate ? ` · ${count.duplicate} doppelt` : ''}
            </small>
          </span>
        </label>
      </legend>
      <ul className="dc-ics-preview-list">
        {items.map((item) => (
          <li
            key={item.uid}
            className={`dc-ics-preview-item${item.duplicate ? ' is-duplicate' : ''}`}
            data-ics-preview-item={group}
            data-ics-duplicate={item.duplicate ? 'true' : 'false'}
          >
            <div className="dc-ics-preview-item__main">
              <strong>{item.label}</strong>
              <small>{renderMeta(item)}</small>
            </div>
            {item.duplicate ? (
              <span className="dc-ics-state is-duplicate">{item.duplicateOf || 'Schon vorhanden'}</span>
            ) : (
              <span className="dc-ics-state is-new" data-ics-origin>
                {ICS_SOURCE_LABEL}
              </span>
            )}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/**
 * Public calendar import. Reads an ICS file or link in the browser, shows a
 * preview with new/duplicate entries and only then writes into local state.
 */
export default function IcsImportPanel({
  state,
  today,
  onImport,
  open: controlledOpen,
  onOpenChange,
  defaultOpen = false,
}) {
  const fileRef = useRef(null);
  const abortRef = useRef(null);
  const [localOpen, setLocalOpen] = useState(Boolean(defaultOpen));
  const isOpen = controlledOpen === undefined ? localOpen : Boolean(controlledOpen);
  const setOpen = (next) => {
    if (controlledOpen === undefined) setLocalOpen(next);
    onOpenChange?.(next);
  };
  const [fileLabel, setFileLabel] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [plan, setPlan] = useState(null);
  const [include, setInclude] = useState({ events: true, exams: true, timetable: true });
  const [result, setResult] = useState('');

  const resetMessages = () => {
    setError('');
    setResult('');
  };

  const readText = (text, sourceName) => {
    resetMessages();
    const calendar = parseIcsCalendar(text, { today });
    if (!calendar.ok) {
      setPlan(null);
      setError(calendar.message);
      return;
    }
    const nextPlan = planIcsImport(calendar, { state, today });
    if (!nextPlan.ok) {
      setPlan(null);
      setError(nextPlan.message || 'Der Kalender konnte nicht gelesen werden.');
      return;
    }
    setPlan(nextPlan);
    setFileLabel(sourceName || nextPlan.calendarName || '');
    setInclude({
      events: nextPlan.counts.events.new > 0,
      exams: nextPlan.counts.exams.new > 0,
      timetable: nextPlan.counts.timetable.new > 0,
    });
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    resetMessages();
    if (file.size === 0) {
      setPlan(null);
      setError('Die Datei ist leer. Bitte wähle eine ICS-Datei mit Terminen.');
      return;
    }
    if (file.size > MAX_ICS_BYTES) {
      setPlan(null);
      setError('Die Datei ist zu groß für den Import auf dem Gerät (höchstens 2,5 MB).');
      return;
    }
    try {
      const text = await file.text();
      readText(text, file.name);
    } catch {
      setPlan(null);
      setError('Die Datei konnte nicht gelesen werden. Bitte wähle sie erneut aus.');
    }
  };

  const loadLink = async () => {
    const raw = url.trim();
    resetMessages();
    if (!raw) {
      setPlan(null);
      setError('Bitte gib einen ICS-Link ein.');
      return;
    }
    let target = raw;
    if (/^webcal:\/\//i.test(target)) target = target.replace(/^webcal:\/\//i, 'https://');
    let parsedUrl;
    try {
      parsedUrl = new URL(target);
    } catch {
      setPlan(null);
      setError('Der Link ist keine gültige Adresse.');
      return;
    }
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      setPlan(null);
      setError('Bitte verwende einen http- oder https-Link zu einer ICS-Datei.');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 12000);
    setBusy('link');
    try {
      const response = await fetch(parsedUrl.href, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`status-${response.status}`);
      const text = await response.text();
      if (text.length > MAX_ICS_BYTES * 2) {
        setPlan(null);
        setError('Die Kalenderdatei hinter dem Link ist zu groß für den Import auf dem Gerät.');
        return;
      }
      readText(text, parsedUrl.hostname);
    } catch (caught) {
      setPlan(null);
      if (caught?.name === 'AbortError') {
        setError('Der Link hat zu lange gebraucht. Versuche es erneut oder wähle die Datei aus.');
      } else {
        setError(
          'Der Link konnte im Browser nicht geladen werden (oft blockiert der Kalender-Anbieter den direkten Abruf). Lade die Kalenderdatei herunter und wähle sie als Datei aus.',
        );
      }
    } finally {
      window.clearTimeout(timer);
      if (abortRef.current === controller) abortRef.current = null;
      setBusy('');
    }
  };

  const apply = async () => {
    if (!plan) return;
    const hasSelection =
      (include.events && plan.counts.events.new > 0) ||
      (include.exams && plan.counts.exams.new > 0) ||
      (include.timetable && plan.counts.timetable.new > 0);
    if (!hasSelection) {
      setError('Wähle mindestens einen Bereich mit neuen Einträgen aus.');
      return;
    }
    setBusy('apply');
    let outcome = null;
    try {
      outcome = await onImport?.(plan, include);
    } catch {
      outcome = null;
    } finally {
      setBusy('');
    }
    if (!outcome?.summary) {
      setError('Der Import konnte nicht gespeichert werden.');
      return;
    }
    setResult(summaryAfterImport(outcome.summary));
    setPlan(null);
    setUrl('');
    setFileLabel('');
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const cancelPreview = () => {
    setPlan(null);
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <details
      className="dc-fold dc-ics glass"
      data-ics-import
      open={isOpen}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="dc-fold__title">
          <CalendarPlus size={18} aria-hidden="true" />
          <strong>Kalender importieren (ICS-Datei oder Link)</strong>
        </span>
        <span className="dc-fold__meta">
          Termine, Klausuren und Stundenplan aus WebUntis oder jeder Kalender-App – Vorschau vor
          dem Übernehmen, alles bleibt auf diesem Gerät.
        </span>
        <ChevronDown className="dc-fold__chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="dc-ics__body">
        <p className="dc-ics__hint">
          Kein Server und keine WebUntis-Zugangsdaten: Die Datei oder der Link wird nur in deinem
          Browser gelesen. Doppelte Einträge werden erkannt und übersprungen. Übernommene Einträge
          tragen die Herkunft „{ICS_SOURCE_LABEL}“.
        </p>

        <div className="dc-ics__sources">
          <div className="dc-ics__source">
            <label htmlFor="dc-ics-file" className="dc-ics__label">
              <FileUp size={15} aria-hidden="true" />
              ICS-Datei auswählen
            </label>
            <input
              ref={fileRef}
              id="dc-ics-file"
              type="file"
              aria-label="ICS-Datei auswählen"
              accept=".ics,text/calendar"
              onChange={handleFile}
              data-ics-file
            />
          </div>
          <div className="dc-ics__source">
            <label htmlFor="dc-ics-url" className="dc-ics__label">
              <Link2 size={15} aria-hidden="true" />
              ICS-Link laden
            </label>
            <div className="dc-ics__url-row">
              <input
                id="dc-ics-url"
                type="url"
                aria-label="ICS-Link laden"
                inputMode="url"
                placeholder="https://…/kalender.ics"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  if (error) setError('');
                }}
                data-ics-url
              />
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={loadLink}
                disabled={busy === 'link'}
                data-ics-load-link
              >
                {busy === 'link' ? 'Lädt …' : 'Laden'}
              </button>
            </div>
            <p className="dc-ics__small">
              Manche Anbieter blockieren den direkten Abruf. Dann klappt der Datei-Weg immer.
            </p>
          </div>
        </div>

        {error ? (
          <p className="form-error dc-ics__message" role="alert" data-ics-error>
            <CircleAlert size={15} aria-hidden="true" />
            {error}
          </p>
        ) : null}

        {result ? (
          <p className="learn-feedback dc-ics__message" role="status" data-ics-result>
            <CircleCheck size={15} aria-hidden="true" />
            {result}
          </p>
        ) : null}

        {plan ? (
          <div className="dc-ics__preview" data-ics-preview>
            <div className="dc-ics__preview-head">
              <div>
                <strong>Vorschau{fileLabel ? `: ${fileLabel}` : ''}</strong>
                <p>
                  {plan.totalNew
                    ? `${plan.totalNew} neue Einträge${plan.totalDuplicates ? `, ${plan.totalDuplicates} doppelt` : ''}`
                    : 'Alle Einträge sind schon vorhanden.'}
                  {plan.counts.subjectsNew
                    ? ` · ${plan.counts.subjectsNew} ${plan.counts.subjectsNew === 1 ? 'neues Fach wird' : 'neue Fächer werden'} angelegt`
                    : ''}
                  {plan.skipped ? ` · ${plan.skipped} unlesbare Zeilen übersprungen` : ''}
                  {plan.calendarNames?.length > 1 ? ` · Kalender: ${plan.calendarNames.join(', ')}` : ''}
                </p>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={cancelPreview}>
                Abbrechen
              </button>
            </div>

            <PreviewGroup
              group="events"
              title="Termine"
              count={plan.counts.events}
              checked={include.events}
              onToggle={(value) => setInclude((prev) => ({ ...prev, events: value }))}
              items={plan.items.events}
              renderMeta={(item) =>
                `${item.date}${item.allDay ? ' · Ganztägig' : item.start ? ` · ${item.start}${item.end ? `–${item.end}` : ''}` : ''}`
              }
            />
            <PreviewGroup
              group="exams"
              title="Klausuren"
              count={plan.counts.exams}
              checked={include.exams}
              onToggle={(value) => setInclude((prev) => ({ ...prev, exams: value }))}
              items={plan.items.exams}
              renderMeta={(item) =>
                `${item.date} · ${item.subjectName}${item.newSubject ? ' (neues Fach)' : ''}`
              }
            />
            <PreviewGroup
              group="timetable"
              title="Stundenplan"
              count={plan.counts.timetable}
              checked={include.timetable}
              onToggle={(value) => setInclude((prev) => ({ ...prev, timetable: value }))}
              items={plan.items.timetable}
              renderMeta={(item) =>
                `${ICS_DAY_LABELS[item.day] || item.day} · ${item.start}–${item.end}${
                  item.room ? ` · Raum ${item.room}` : ''
                }`
              }
            />

            <div className="dc-ics__actions">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={apply}
                disabled={plan.totalNew === 0 || busy === 'apply'}
                data-ics-apply
              >
                <Upload size={15} aria-hidden="true" />
                {plan.totalNew
                  ? `${plan.totalNew} ${plan.totalNew === 1 ? 'Eintrag' : 'Einträge'} übernehmen`
                  : 'Nichts zu übernehmen'}
              </button>
              <span className="dc-ics__small">
                Neue Einträge bekommen die Herkunft „{ICS_SOURCE_LABEL}“.
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </details>
  );
}
