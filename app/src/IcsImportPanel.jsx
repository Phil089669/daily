import { useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  FileText,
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
import {
  PDF_DAY_OPTIONS,
  planPdfTimetable,
  parseWebUntisTimetable,
} from './pdfTimetable.js';
import { MAX_TIMETABLE_PDF_BYTES, readPdfLayout } from './pdfTextReader.js';

const MAX_ICS_BYTES = 2_500_000;
const GROUPS = ['events', 'exams', 'timetable'];
const PDF_DAY_VALUES = PDF_DAY_OPTIONS.map((entry) => entry.value);

function summaryAfterImport(summary, sourceLabel = ICS_SOURCE_LABEL) {
  const parts = [];
  if (summary.events) parts.push(`${summary.events} ${summary.events === 1 ? 'Termin' : 'Termine'}`);
  if (summary.exams) parts.push(`${summary.exams} ${summary.exams === 1 ? 'Klausur' : 'Klausuren'}`);
  if (summary.timetable)
    parts.push(`${summary.timetable} ${summary.timetable === 1 ? 'Stunde' : 'Stunden'}`);
  const segments = [parts.length ? `${parts.join(', ')} übernommen` : 'Nichts Neues übernommen'];
  if (summary.updated) {
    segments.push(`${summary.updated} ${summary.updated === 1 ? 'Eintrag' : 'Einträge'} aktualisiert`);
  }
  if (summary.skippedDuplicates) {
    segments.push(
      `${summary.skippedDuplicates} ${summary.skippedDuplicates === 1 ? 'Eintrag' : 'Einträge'} doppelt übersprungen`,
    );
  }
  if (summary.unselected) {
    segments.push(`${summary.unselected} nicht ausgewählt`);
  }
  return `${segments.join(' · ')} · Herkunft „${sourceLabel}“.`;
}

function defaultSelection(plan) {
  const next = {};
  for (const group of GROUPS) {
    for (const item of plan.items?.[group] || []) {
      if (item.needsAnswer) continue;
      if (!item.duplicate || item.willUpdate) next[item.uid] = true;
    }
  }
  return next;
}

function groupCounts(items) {
  const updates = items.filter((item) => item.willUpdate).length;
  const duplicates = items.filter((item) => item.duplicate && !item.willUpdate).length;
  const fresh = items.filter((item) => !item.duplicate && !item.needsAnswer).length;
  return { fresh, updates, duplicates };
}

function PreviewGroup({
  group,
  title,
  count,
  items,
  selected,
  onToggleAll,
  onToggleItem,
  renderMeta,
}) {
  if (!count.new && !count.duplicate) return null;
  const { fresh, updates, duplicates } = groupCounts(items);
  const pickable = items.filter((item) => !item.needsAnswer && (!item.duplicate || item.willUpdate));
  const pickedCount = pickable.filter((item) => selected[item.uid]).length;
  const allChecked = pickable.length > 0 && pickedCount === pickable.length;
  return (
    <fieldset className="dc-ics-group" data-ics-group={group}>
      <legend>
        <label className="dc-ics-check">
          <input
            type="checkbox"
            ref={(node) => {
              if (node) node.indeterminate = pickable.length > 0 && pickedCount > 0 && !allChecked;
            }}
            checked={allChecked}
            disabled={pickable.length === 0}
            onChange={(event) => onToggleAll(event.target.checked)}
            data-ics-toggle={group}
          />
          <span>
            <strong>{title}</strong>{' '}
            <small>
              {fresh} neu
              {updates ? ` · ${updates} aktualisiert` : ''}
              {duplicates ? ` · ${duplicates} doppelt` : ''}
            </small>
          </span>
        </label>
      </legend>
      <ul className="dc-ics-preview-list">
        {items.map((item) => {
          const selectable = !item.needsAnswer && (!item.duplicate || item.willUpdate);
          const isChecked = selectable && Boolean(selected[item.uid]);
          const itemClass = [
            'dc-ics-preview-item',
            item.duplicate ? 'is-duplicate' : '',
            item.willUpdate ? 'is-update' : '',
            isChecked ? 'is-selected' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <li
              key={item.uid}
              className={itemClass}
              data-ics-preview-item={group}
              data-ics-duplicate={item.duplicate ? 'true' : 'false'}
              data-ics-update={item.willUpdate ? 'true' : 'false'}
            >
              <input
                type="checkbox"
                className="dc-ics-item-check"
                checked={isChecked}
                disabled={!selectable}
                onChange={(event) => onToggleItem(item.uid, event.target.checked)}
                aria-label={`${item.label} auswählen`}
                data-ics-item-check={group}
              />
              <div className="dc-ics-preview-item__main">
                <strong>{item.label}</strong>
                <small>{renderMeta(item)}</small>
              </div>
              {item.duplicate ? (
                <span
                  className={`dc-ics-state ${item.willUpdate ? 'is-update' : 'is-duplicate'}`}
                  data-ics-update-state={item.willUpdate ? 'true' : 'false'}
                >
                  {item.duplicateOf || 'Schon vorhanden'}
                </span>
              ) : (
                <span className="dc-ics-state is-new" data-ics-origin>
                  {ICS_SOURCE_LABEL}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/**
 * Public calendar and timetable import. Reads an ICS file/link or a
 * WebUntis-style timetable PDF in the browser, shows a preview with
 * selectable entries and only then writes into local state. Nothing is
 * uploaded; PDF cells that cannot be read with certainty are asked back.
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
  const pdfRef = useRef(null);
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
  const [selected, setSelected] = useState({});
  const [result, setResult] = useState('');
  const [pdf, setPdf] = useState(null);
  const [pdfUnchecked, setPdfUnchecked] = useState(() => new Set());
  const [pdfFileLabel, setPdfFileLabel] = useState('');

  const resetMessages = () => {
    setError('');
    setResult('');
  };

  const pdfPlan = useMemo(() => {
    if (!pdf) return null;
    return planPdfTimetable(
      { ...pdf.parsed, rows: pdf.rows },
      { state, today },
    );
  }, [pdf, state, today]);

  const readText = (text, sourceName) => {
    resetMessages();
    setPdf(null);
    setPdfFileLabel('');
    setPdfUnchecked(new Set());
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
    setSelected(defaultSelection(nextPlan));
    setFileLabel(sourceName || nextPlan.calendarName || '');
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

  const handlePdfFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    resetMessages();
    setPlan(null);
    setFileLabel('');
    setPdf(null);
    setPdfFileLabel('');
    setPdfUnchecked(new Set());
    if (file.size === 0) {
      setError('Die Datei ist leer. Bitte wähle ein Stundenplan-PDF aus.');
      return;
    }
    if (file.size > MAX_TIMETABLE_PDF_BYTES) {
      setError('Das PDF ist zu groß für den Import auf dem Gerät (höchstens 8 MB).');
      return;
    }
    const lowerName = String(file.name || '').toLowerCase();
    if (!lowerName.endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Bitte wähle eine PDF-Datei aus. Für Kalenderdateien nimm oben den ICS-Weg.');
      return;
    }
    setBusy('pdf');
    try {
      const layout = await readPdfLayout(file);
      const parsed = parseWebUntisTimetable(layout.pages);
      if (!parsed.ok) {
        setError(parsed.message);
        return;
      }
      setPdf({
        fileName: file.name || layout.fileName || 'Stundenplan.pdf',
        parsed,
        rows: parsed.rows.map((row) => ({
          ...row,
          originalUncertain: Array.isArray(row.uncertain) ? [...row.uncertain] : [],
          noRoom: false,
        })),
      });
      setPdfFileLabel(file.name || 'Stundenplan.pdf');
      setPdfUnchecked(new Set());
    } catch (caught) {
      setError(
        caught?.userMessage ||
          'Das PDF konnte nicht gelesen werden. Bitte exportiere den Stundenplan erneut.',
      );
    } finally {
      setBusy('');
    }
  };

  const updatePdfRow = (uid, field, value) => {
    setPdf((current) => {
      if (!current) return current;
      return {
        ...current,
        rows: current.rows.map((row) => {
          if (row.uid !== uid) return row;
          const next = { ...row, [field]: value };
          const uncertain = new Set(Array.isArray(row.uncertain) ? row.uncertain : []);
          if (field === 'day' && PDF_DAY_VALUES.includes(value)) uncertain.delete('day');
          if (field === 'subject' && String(value).trim()) uncertain.delete('subject');
          if (field === 'room' && String(value).trim()) {
            uncertain.delete('room');
            next.noRoom = false;
          }
          if (field === 'start' && /^\d{2}:\d{2}$/.test(value)) uncertain.delete('start');
          if (field === 'end' && /^\d{2}:\d{2}$/.test(value)) uncertain.delete('end');
          next.uncertain = [...uncertain];
          return next;
        }),
      };
    });
  };

  const togglePdfNoRoom = (uid, checked) => {
    setPdf((current) => {
      if (!current) return current;
      return {
        ...current,
        rows: current.rows.map((row) => {
          if (row.uid !== uid) return row;
          const uncertain = new Set(Array.isArray(row.uncertain) ? row.uncertain : []);
          if (checked) {
            uncertain.delete('room');
            return { ...row, room: '', noRoom: true, uncertain: [...uncertain] };
          }
          if ((row.originalUncertain || []).includes('room')) uncertain.add('room');
          return { ...row, noRoom: false, uncertain: [...uncertain] };
        }),
      };
    });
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
    const uids = Object.entries(selected)
      .filter(([, value]) => value === true)
      .map(([uid]) => uid);
    if (!uids.length) {
      setError('Wähle mindestens einen Eintrag aus, den du übernehmen möchtest.');
      return;
    }
    setBusy('apply');
    let outcome = null;
    try {
      outcome = await onImport?.(plan, { uids });
    } catch {
      outcome = null;
    } finally {
      setBusy('');
    }
    if (!outcome?.summary) {
      setError('Der Import konnte nicht gespeichert werden.');
      return;
    }
    setResult(summaryAfterImport(outcome.summary, plan.sourceLabel || ICS_SOURCE_LABEL));
    setPlan(null);
    setSelected({});
    setUrl('');
    setFileLabel('');
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const applyPdf = async () => {
    if (!pdf || !pdfPlan?.ok) return;
    if (pdfPlan.questionsRemaining > 0) {
      setError(
        'Bitte beantworte zuerst die markierten Fragen. Die App rät nicht bei unklaren Stellen.',
      );
      return;
    }
    const pickable = (pdfPlan.items.timetable || []).filter(
      (item) => !item.needsAnswer && (!item.duplicate || item.willUpdate),
    );
    const uids = pickable
      .filter((item) => !pdfUnchecked.has(item.uid))
      .map((item) => item.uid);
    if (!uids.length) {
      setError('Wähle mindestens eine Stunde aus, die du übernehmen möchtest.');
      return;
    }
    setBusy('pdf-apply');
    let outcome = null;
    try {
      outcome = await onImport?.(pdfPlan, { uids });
    } catch {
      outcome = null;
    } finally {
      setBusy('');
    }
    if (!outcome?.summary) {
      setError('Der Import konnte nicht gespeichert werden.');
      return;
    }
    setResult(summaryAfterImport(outcome.summary, pdfPlan.sourceLabel));
    setPdf(null);
    setPdfFileLabel('');
    setPdfUnchecked(new Set());
    setError('');
    if (pdfRef.current) pdfRef.current.value = '';
  };

  const cancelPreview = () => {
    setPlan(null);
    setSelected({});
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const cancelPdfPreview = () => {
    setPdf(null);
    setPdfFileLabel('');
    setPdfUnchecked(new Set());
    setError('');
    if (pdfRef.current) pdfRef.current.value = '';
  };

  const toggleGroup = (group, value) => {
    setSelected((previous) => {
      const next = { ...previous };
      for (const item of plan?.items?.[group] || []) {
        if (item.needsAnswer) continue;
        if (!item.duplicate || item.willUpdate) next[item.uid] = value;
      }
      return next;
    });
  };

  const toggleItem = (uid, value) => {
    setSelected((previous) => ({ ...previous, [uid]: value }));
  };

  const pdfItems = pdfPlan?.items?.timetable || [];
  const pdfPickable = pdfItems.filter(
    (item) => !item.needsAnswer && (!item.duplicate || item.willUpdate),
  );
  const pdfSelected = pdfPickable.filter((item) => !pdfUnchecked.has(item.uid));
  const pdfAllChecked = pdfPickable.length > 0 && pdfSelected.length === pdfPickable.length;
  const pdfCounts = groupCounts(pdfItems);
  const pdfItemByUid = new Map(pdfItems.map((item) => [item.uid, item]));

  const togglePdfItem = (uid, value) => {
    setPdfUnchecked((previous) => {
      const next = new Set(previous);
      if (value) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const toggleAllPdf = (value) => {
    setPdfUnchecked((previous) => {
      const next = new Set(previous);
      for (const item of pdfPickable) {
        if (value) next.delete(item.uid);
        else next.add(item.uid);
      }
      return next;
    });
  };

  const icsDuplicateCount = plan
    ? GROUPS.reduce(
        (sum, group) =>
          sum +
          (plan.items?.[group] || []).filter((item) => item.duplicate && !item.willUpdate).length,
        0,
      )
    : 0;
  const icsUpdateCount = plan
    ? GROUPS.reduce(
        (sum, group) => sum + (plan.items?.[group] || []).filter((item) => item.willUpdate).length,
        0,
      )
    : 0;
  const icsSelectedCount = plan
    ? GROUPS.reduce(
        (sum, group) =>
          sum +
          (plan.items?.[group] || []).filter(
            (item) =>
              !item.needsAnswer &&
              (!item.duplicate || item.willUpdate) &&
              Boolean(selected[item.uid]),
          ).length,
        0,
      )
    : 0;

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
          <strong>Kalender &amp; Stundenplan importieren (ICS oder WebUntis-PDF)</strong>
        </span>
        <span className="dc-fold__meta">
          Termine, Klausuren und Stundenplan aus WebUntis, IServ oder jeder Kalender-App – Vorschau
          vor dem Übernehmen, alles bleibt auf diesem Gerät.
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
          <div className="dc-ics__source dc-ics__source--pdf">
            <label htmlFor="dc-pdf-file" className="dc-ics__label">
              <FileText size={15} aria-hidden="true" />
              WebUntis-Stundenplan als PDF
            </label>
            <input
              ref={pdfRef}
              id="dc-pdf-file"
              type="file"
              aria-label="WebUntis-Stundenplan als PDF auswählen"
              accept=".pdf,application/pdf"
              onChange={handlePdfFile}
              data-pdf-file
            />
            <p className="dc-ics__small">
              Liest Fächer, Räume und Zeiten lokal. Unklare Stellen fragt die App ab, statt zu
              raten. Testdatei: docs/testdateien/round27/webuntis-stundenplan-test.pdf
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
                    ? `${plan.totalNew} neue Einträge${icsDuplicateCount ? `, ${icsDuplicateCount} doppelt` : ''}`
                    : icsUpdateCount
                      ? `${icsUpdateCount} ${icsUpdateCount === 1 ? 'Eintrag wird' : 'Einträge werden'} aktualisiert`
                      : 'Alle Einträge sind schon vorhanden.'}
                  {icsUpdateCount && plan.totalNew ? ` · ${icsUpdateCount} aktualisiert` : ''}
                  {plan.counts.subjectsNew
                    ? ` · ${plan.counts.subjectsNew} ${plan.counts.subjectsNew === 1 ? 'neues Fach wird' : 'neue Fächer werden'} angelegt`
                    : ''}
                  {plan.skipped ? ` · ${plan.skipped} unlesbare Zeilen übersprungen` : ''}
                  {plan.truncated
                    ? ` · ${plan.truncated} weitere wegen Größe nicht gelesen`
                    : ''}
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
              items={plan.items.events}
              selected={selected}
              onToggleAll={(value) => toggleGroup('events', value)}
              onToggleItem={toggleItem}
              renderMeta={(item) =>
                `${item.date}${item.allDay ? ' · Ganztägig' : item.start ? ` · ${item.start}${item.end ? `–${item.end}` : ''}` : ''}${
                  item.subjectName ? ` · Fach ${item.subjectName}` : ''
                }`
              }
            />
            <PreviewGroup
              group="exams"
              title="Klausuren"
              count={plan.counts.exams}
              items={plan.items.exams}
              selected={selected}
              onToggleAll={(value) => toggleGroup('exams', value)}
              onToggleItem={toggleItem}
              renderMeta={(item) =>
                `${item.date} · ${item.subjectName}${item.newSubject ? ' (neues Fach)' : ''}${
                  item.room ? ` · Raum ${item.room}` : ''
                }`
              }
            />
            <PreviewGroup
              group="timetable"
              title="Stundenplan"
              count={plan.counts.timetable}
              items={plan.items.timetable}
              selected={selected}
              onToggleAll={(value) => toggleGroup('timetable', value)}
              onToggleItem={toggleItem}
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
                disabled={icsSelectedCount === 0 || busy === 'apply'}
                data-ics-apply
              >
                <Upload size={15} aria-hidden="true" />
                {icsSelectedCount
                  ? `${icsSelectedCount} ${icsSelectedCount === 1 ? 'Eintrag' : 'Einträge'} übernehmen`
                  : 'Nichts ausgewählt'}
              </button>
              <span className="dc-ics__small">
                Zusammenführen statt Überschreiben: Bestehende Einträge bleiben erhalten, doppelte
                werden übersprungen.
              </span>
            </div>
          </div>
        ) : null}

        {pdf && pdfPlan?.ok ? (
          <div className="dc-ics__preview dc-pdf-preview" data-pdf-preview>
            <div className="dc-ics__preview-head">
              <div>
                <strong>Vorschau Stundenplan-PDF{pdfFileLabel ? `: ${pdfFileLabel}` : ''}</strong>
                <p>
                  {pdfParPlanSummary(pdfPlan, pdfCounts, pdfPickable, pdfSelected)}
                </p>
                {pdf.parsed.testFile ? (
                  <p className="dc-pdf-testfile" data-pdf-testfile>
                    Testdatei erkannt: Dieser nachgebaute Plan ist kein echter WebUntis-Export.
                  </p>
                ) : null}
                {pdf.parsed.title ? (
                  <p className="dc-ics__small">Im PDF: {pdf.parsed.title}</p>
                ) : null}
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={cancelPdfPreview}>
                Abbrechen
              </button>
            </div>

            <div className="dc-pdf-head">
              <label className="dc-ics-check">
                <input
                  type="checkbox"
                  ref={(node) => {
                    if (node) {
                      node.indeterminate =
                        pdfPickable.length > 0 &&
                        pdfSelected.length > 0 &&
                        pdfSelected.length < pdfPickable.length;
                    }
                  }}
                  checked={pdfAllChecked}
                  disabled={pdfPickable.length === 0}
                  onChange={(event) => toggleAllPdf(event.target.checked)}
                  data-pdf-toggle-all
                />
                <span>
                  <strong>Alle Stunden</strong>{' '}
                  <small>
                    {pdfCounts.fresh} neu
                    {pdfCounts.updates ? ` · ${pdfCounts.updates} aktualisiert` : ''}
                    {pdfCounts.duplicates ? ` · ${pdfCounts.duplicates} doppelt` : ''}
                  </small>
                </span>
              </label>
            </div>

            <ul className="dc-pdf-list">
              {pdf.rows.map((row) => {
                const item = pdfItemByUid.get(row.uid);
                const needsAnswer = Boolean(item?.needsAnswer);
                const missing = item?.missing || [];
                const selectable = Boolean(item) && !needsAnswer && (!item.duplicate || item.willUpdate);
                const isChecked = selectable && !pdfUnchecked.has(row.uid);
                const uncertain = Array.isArray(row.uncertain) ? row.uncertain : [];
                const rowClass = [
                  'dc-pdf-row',
                  needsAnswer ? 'is-open' : '',
                  item?.duplicate ? 'is-duplicate' : '',
                  isChecked ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <li
                    key={row.uid}
                    className={rowClass}
                    data-pdf-row
                    data-pdf-uncertain={needsAnswer ? 'true' : 'false'}
                    data-pdf-row-label={row.rawSubject || row.subject || ''}
                  >
                    <div className="dc-pdf-row__pick">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={!selectable}
                        onChange={(event) => togglePdfItem(row.uid, event.target.checked)}
                        aria-label={`Stunde ${row.rawSubject || row.subject || ''} übernehmen`}
                        data-pdf-item-check
                      />
                    </div>
                    <label className="dc-pdf-field">
                      <span>Tag</span>
                      <select
                        value={row.day || ''}
                        onChange={(event) => updatePdfRow(row.uid, 'day', event.target.value)}
                        data-pdf-field="day"
                        aria-label="Tag"
                      >
                        {!PDF_DAY_VALUES.includes(row.day) ? <option value="">Bitte wählen</option> : null}
                        {PDF_DAY_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="dc-pdf-field dc-pdf-field--time">
                      <span>Von</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        placeholder="07:45"
                        value={row.start || ''}
                        onChange={(event) => updatePdfRow(row.uid, 'start', event.target.value.trim())}
                        data-pdf-field="start"
                        aria-label="Beginn"
                      />
                    </label>
                    <label className="dc-pdf-field dc-pdf-field--time">
                      <span>Bis</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        placeholder="08:30"
                        value={row.end || ''}
                        onChange={(event) => updatePdfRow(row.uid, 'end', event.target.value.trim())}
                        data-pdf-field="end"
                        aria-label="Ende"
                      />
                    </label>
                    <label className="dc-pdf-field dc-pdf-field--subject">
                      <span>Fach</span>
                      <input
                        type="text"
                        maxLength={60}
                        placeholder="Fach"
                        value={row.subject || ''}
                        onChange={(event) => updatePdfRow(row.uid, 'subject', event.target.value)}
                        data-pdf-field="subject"
                        aria-label="Fach"
                      />
                    </label>
                    <label className="dc-pdf-field dc-pdf-field--room">
                      <span>Raum</span>
                      <input
                        type="text"
                        maxLength={40}
                        placeholder={row.noRoom ? 'ohne Raum' : 'Raum'}
                        value={row.room || ''}
                        disabled={Boolean(row.noRoom)}
                        onChange={(event) => updatePdfRow(row.uid, 'room', event.target.value)}
                        data-pdf-field="room"
                        aria-label="Raum"
                      />
                    </label>
                    <div className="dc-pdf-row__status">
                      {needsAnswer ? (
                        <span className="dc-ics-state is-open">Bitte klären</span>
                      ) : item?.duplicate ? (
                        <span className={`dc-ics-state ${item.willUpdate ? 'is-update' : 'is-duplicate'}`}>
                          {item.duplicateOf || 'Schon vorhanden'}
                        </span>
                      ) : (
                        <span className="dc-ics-state is-new" data-pdf-origin>
                          {pdfPlan.sourceLabel}
                        </span>
                      )}
                    </div>
                    {needsAnswer ? (
                      <div className="dc-pdf-questions">
                        {missing.includes('subject') ? (
                          <p className="dc-pdf-question" data-pdf-question="subject">
                            <CircleAlert size={14} aria-hidden="true" />
                            Fach unklar
                            {row.rawSubject ? ` (im PDF: „${row.rawSubject}“)` : ''} – welches Fach
                            gilt? Bitte oben eintragen.
                          </p>
                        ) : null}
                        {missing.includes('room') ? (
                          <div className="dc-pdf-question" data-pdf-question="room">
                            <CircleAlert size={14} aria-hidden="true" />
                            <span>
                              Raum unklar
                              {row.rawRoom ? ` (im PDF: „${row.rawRoom}“)` : ''} – bitte oben
                              eintragen oder „Kein Raum“ wählen.
                            </span>
                            <label className="dc-pdf-noroom">
                              <input
                                type="checkbox"
                                checked={Boolean(row.noRoom)}
                                onChange={(event) => togglePdfNoRoom(row.uid, event.target.checked)}
                                data-pdf-no-room
                              />
                              Kein Raum
                            </label>
                          </div>
                        ) : null}
                        {missing.includes('time') || missing.includes('start') || missing.includes('end') ? (
                          <p className="dc-pdf-question" data-pdf-question="time">
                            <CircleAlert size={14} aria-hidden="true" />
                            Uhrzeit unklar – bitte Beginn und Ende eintragen.
                          </p>
                        ) : null}
                        {missing.includes('day') ? (
                          <p className="dc-pdf-question" data-pdf-question="day">
                            <CircleAlert size={14} aria-hidden="true" />
                            Tag unklar – bitte oben auswählen.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div className="dc-ics__actions">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={applyPdf}
                disabled={
                  pdfPlan.questionsRemaining > 0 ||
                  pdfSelected.length === 0 ||
                  busy === 'pdf-apply'
                }
                data-pdf-apply
              >
                <Upload size={15} aria-hidden="true" />
                {pdfPlan.questionsRemaining > 0
                  ? `Erst ${pdfPlan.questionsRemaining} ${pdfPlan.questionsRemaining === 1 ? 'Stelle' : 'Stellen'} klären`
                  : pdfSelected.length > 0
                    ? `${pdfSelected.length} ${pdfSelected.length === 1 ? 'Stunde' : 'Stunden'} übernehmen`
                    : 'Nichts zu übernehmen'}
              </button>
              <span className="dc-ics__small">
                Zusammenführen statt Überschreiben: Erkannte Stunden werden mit Herkunft „
                {pdfPlan.sourceLabel}“ gespeichert. Unklare Zellen werden nie geraten.
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </details>
  );
}

function pdfParPlanSummary(plan, counts, pickable, selected) {
  const parts = [];
  const total = (plan.items.timetable || []).length;
  parts.push(`${total} ${total === 1 ? 'Stunde' : 'Stunden'} im PDF erkannt`);
  if (plan.questionsRemaining) {
    parts.push(
      `${plan.questionsRemaining} ${plan.questionsRemaining === 1 ? 'Stelle braucht' : 'Stellen brauchen'} deine Antwort`,
    );
  }
  if (counts.fresh) parts.push(`${counts.fresh} neu`);
  if (counts.updates) parts.push(`${counts.updates} aktualisiert`);
  if (counts.duplicates) parts.push(`${counts.duplicates} doppelt`);
  if (pickable.length && selected.length !== pickable.length) {
    parts.push(`${selected.length} ausgewählt`);
  }
  if (plan.skipped) parts.push(`${plan.skipped} unlesbare Zellen übersprungen`);
  return parts.join(' · ');
}
