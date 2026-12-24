import './css/lazy.css';
import { useState } from 'react';
import {
  Camera,
  Info,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { AiCost } from '../../src/components/AiPlanUi.jsx';
import { aiApi } from '../../src/lib/aiApi.js';
import { cleanUserText } from '../../src/lib/cleanInput.js';
import { DAYS } from '../../src/lib/dates.js';
import {
  NO_TIMETABLE_MESSAGE,
  PHOTO_PRIVACY_NOTE,
  clearUnclearField,
  timetableRowErrorText,
  timetableRowIssues,
} from '../../src/lib/photoImport.js';
import {
  batchCostLabel,
  combineTimetablePages,
  quotaShortageMessage,
} from '../../src/lib/fileIntake.js';
import { PhotoAiError, PhotoAiNotice, PhotoFieldLabel, usePhotoAi } from './photoUi.jsx';
import { PublicIntakePicker, usePublicIntake } from './PublicFilePicker.jsx';

function weekLabel(value) {
  if (value === 'every') return 'jede Woche';
  if (value === 'A') return 'A-Woche';
  if (value === 'B') return 'B-Woche';
  return `Woche ${value}`;
}

function gatherTimetable(files, outcomes) {
  const lessons = [];
  const notes = [];
  const warnings = [];
  const failed = [];
  let pageCount = 0;
  let fileCount = 0;
  files.forEach((file) => {
    const outcome = outcomes[file.id];
    if (!outcome) return;
    if (outcome.status === 'error') {
      failed.push({ name: file.name, message: outcome.message });
      return;
    }
    if (outcome.status !== 'done') return;
    fileCount += 1;
    pageCount += file.pages.length;
    lessons.push(...(outcome.lessons || []));
    if (outcome.notes && !notes.includes(outcome.notes)) notes.push(outcome.notes);
    (outcome.emptyPages || []).forEach((entry) => {
      warnings.push(`Seite ${entry.page} von ${file.pages.length} in „${file.name}“: Kein Stundenplan erkannt.`);
    });
  });
  return { lessons, notes: notes.join(' · '), warnings, failed, pageCount, fileCount };
}

function TimetablePhotoModal({
  quota,
  onRunAiAction,
  onApply,
  hasExisting = false,
  doneHint = '',
  onOpenPlans,
  onOpenSettings,
  onClose,
}) {
  const { ai, applyAiState } = usePhotoAi();
  const intake = usePublicIntake();
  const [step, setStep] = useState('pick');
  const [reading, setReading] = useState(false);
  const [readProgress, setReadProgress] = useState(null);
  const [aiError, setAiError] = useState(null);
  const [outcomes, setOutcomes] = useState({});
  const [reviewWarning, setReviewWarning] = useState('');
  const [reviewMeta, setReviewMeta] = useState({ fileCount: 0, pageCount: 0 });
  const [rows, setRows] = useState([]);
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState('add');
  const [result, setResult] = useState(null);

  const readyFiles = intake.readyFiles;
  const readyCount = readyFiles.length;
  const pendingFiles = readyFiles.filter((file) => outcomes[file.id]?.status !== 'done');
  const doneFiles = readyFiles.filter((file) => outcomes[file.id]?.status === 'done');
  const pendingCount = pendingFiles.length;
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const shortfall =
    pendingCount > 0 &&
    quota &&
    Number.isFinite(quota.remaining) &&
    quota.remaining > 0 &&
    quota.remaining < pendingCount
      ? quotaShortageMessage(pendingCount, quota.remaining)
      : '';
  const aiBlocked =
    ai.loading || ai.offline || !ai.hasKey || ai.limitReached || quotaBlocked || Boolean(shortfall);
  const canRead =
    readyCount > 0 &&
    !intake.preparing &&
    !reading &&
    ((pendingCount === 0 && doneFiles.length > 0) || !aiBlocked);

  const closeThen = (callback) => {
    onClose();
    callback?.();
  };

  const openReview = (gathered) => {
    const warningParts = [
      ...gathered.warnings,
      ...gathered.failed.map(
        (entry) => `„${entry.name}“ konnte nicht gelesen werden: ${entry.message} Die Aktion dafür wurde nicht berechnet.`,
      ),
    ];
    setRows(gathered.lessons);
    setNotes(gathered.notes);
    setReviewMeta({ fileCount: gathered.fileCount, pageCount: gathered.pageCount });
    setReviewWarning(warningParts.join(' '));
    setAiError(null);
    setStep('review');
  };

  const readAll = async () => {
    if (reading || !readyCount) return;
    const pending = readyFiles.filter((file) => outcomes[file.id]?.status !== 'done');
    if (!pending.length) {
      const gathered = gatherTimetable(readyFiles, outcomes);
      if (gathered.fileCount > 0) openReview(gathered);
      return;
    }
    if (!ai.hasKey) {
      setAiError({
        message:
          'Für die Erkennung per KI fehlt ein KI-Schlüssel. Trage ihn in den Einstellungen ein oder trage die Stunden von Hand ein.',
        code: 'missing_key',
      });
      return;
    }
    if (quotaBlocked) {
      setAiError({
        message:
          'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst den Stundenplan von Hand eintragen.',
        code: 'quota_exhausted',
      });
      return;
    }
    const needed = pending.length;
    if (quota && Number.isFinite(quota.remaining) && quota.remaining < needed) {
      setAiError({
        message: quotaShortageMessage(needed, quota.remaining),
        code: 'quota_exhausted',
      });
      return;
    }
    setReading(true);
    setAiError(null);
    setReviewWarning('');
    const nextOutcomes = { ...outcomes };
    let fatal = null;
    try {
      for (let fileIndex = 0; fileIndex < pending.length; fileIndex += 1) {
        const file = pending[fileIndex];
        setReadProgress({
          fileName: file.name,
          fileIndex: fileIndex + 1,
          fileCount: pending.length,
          page: 1,
          pages: file.pages.length,
          stage: 'start',
        });
        intake.setReading(file.id, 0);
        const task = async () => {
          const pageResults = [];
          for (let pageIndex = 0; pageIndex < file.pages.length; pageIndex += 1) {
            const page = file.pages[pageIndex];
            intake.setReading(file.id, pageIndex);
            setReadProgress({
              fileName: file.name,
              fileIndex: fileIndex + 1,
              fileCount: pending.length,
              page: pageIndex + 1,
              pages: file.pages.length,
              stage: 'reading',
            });
            const pageName =
              file.pages.length > 1
                ? `${file.name} – Seite ${pageIndex + 1} von ${file.pages.length}`
                : file.name;
            try {
              const data = await aiApi.readTimetablePhoto({
                mime: page.mime,
                base64: page.dataBase64,
                fileName: pageName,
              });
              if (data?.state) applyAiState(data.state);
              pageResults.push({
                page: pageIndex + 1,
                total: file.pages.length,
                lessons: Array.isArray(data?.result?.lessons) ? data.result.lessons : [],
                notes: data?.result?.notes || '',
              });
            } catch (err) {
              if (err?.data?.state) applyAiState(err.data.state);
              if (err?.code === 'empty_ai_result') {
                pageResults.push({
                  page: pageIndex + 1,
                  total: file.pages.length,
                  lessons: [],
                  notes: '',
                });
                continue;
              }
              throw err;
            }
          }
          const combined = combineTimetablePages(pageResults, { key: file.id });
          if (!combined.lessons.length) {
            const error = new Error(
              file.pages.length > 1
                ? 'Auf den Seiten dieses PDFs wurde kein Stundenplan erkannt. Bitte prüfe die Datei oder trage die Stunden von Hand ein.'
                : NO_TIMETABLE_MESSAGE,
            );
            error.code = 'empty_ai_result';
            throw error;
          }
          return combined;
        };
        try {
          const outcome = await (onRunAiAction ? onRunAiAction('timetable', task) : task());
          nextOutcomes[file.id] = { status: 'done', ...outcome };
        } catch (err) {
          if (err?.data?.state) applyAiState(err.data.state);
          nextOutcomes[file.id] = {
            status: 'error',
            message:
              err?.message ||
              'Der Stundenplan konnte nicht gelesen werden. Bitte versuche es noch einmal oder trage die Stunden von Hand ein.',
            code: err?.code || 'error',
          };
          if (
            ['missing_key', 'invalid_key', 'quota_exhausted', 'limit_reached', 'offline', 'network'].includes(
              err?.code,
            )
          ) {
            fatal = err;
          }
        } finally {
          intake.setReading(file.id, null);
        }
        setOutcomes({ ...nextOutcomes });
        if (fatal) break;
      }
    } finally {
      setReading(false);
      setReadProgress(null);
      for (const file of pending) intake.setReading(file.id, null);
    }
    setOutcomes({ ...nextOutcomes });
    const gathered = gatherTimetable(readyFiles, nextOutcomes);
    if (gathered.fileCount > 0) {
      openReview(gathered);
      return;
    }
    const failedFile = readyFiles.find((file) => nextOutcomes[file.id]?.status === 'error');
    const failedOutcome = failedFile ? nextOutcomes[failedFile.id] : null;
    setAiError({
      message:
        failedOutcome?.message ||
        fatal?.message ||
        'Der Stundenplan konnte nicht gelesen werden. Bitte versuche es noch einmal oder trage die Stunden von Hand ein.',
      code: failedOutcome?.code || fatal?.code || 'error',
    });
  };

  const updateRow = (id, field, value) => {
    setRows((previous) =>
      previous.map((row) => {
        if (row.id !== id) return row;
        const cleanValue =
          field === 'subject' || field === 'room'
            ? cleanUserText(value, {
                singleLine: true,
                maxLength: field === 'subject' ? 40 : 20,
              }).text
            : value;
        let next = { ...row, [field]: cleanValue };
        if (['day', 'start', 'end', 'subject', 'room', 'week'].includes(field)) {
          next = clearUnclearField(next, field);
        }
        return next;
      }),
    );
  };

  const removeRow = (id) => setRows((previous) => previous.filter((row) => row.id !== id));

  const addRow = () => {
    setRows((previous) => [
      ...previous,
      {
        id: `photo-lesson-new-${Date.now().toString(36)}-${previous.length}`,
        day: '',
        start: '',
        end: '',
        subject: '',
        room: '',
        week: 'every',
        unclear: [],
      },
    ]);
  };

  const weekValues = [
    ...new Set(['every', 'A', 'B', ...rows.map((row) => row.week).filter((value) => value && value !== 'every')]),
  ];
  const hasEmptyWeek = rows.some((row) => !row.week);
  const issueCount = rows.filter((row) => timetableRowIssues(row).length > 0).length;
  const unclearCount = rows.reduce((sum, row) => sum + (row.unclear?.length || 0), 0);

  const confirmUnclear = (id) => {
    setRows((previous) =>
      previous.map((row) => (row.id === id ? { ...row, unclear: [] } : row)),
    );
  };

  const applyRows = async () => {
    // Nothing is saved while a cell is still marked unclear, even an empty optional one.
    if (issueCount > 0 || unclearCount > 0 || rows.length === 0) return;
    const cleanedRows = rows.map((row) => ({
      day: row.day,
      start: row.start,
      end: row.end,
      subject: cleanUserText(row.subject, { singleLine: true, maxLength: 40 }).text.trim(),
      room: cleanUserText(row.room || '', { singleLine: true, maxLength: 20 }).text.trim(),
      week: row.week,
    }));
    if (cleanedRows.some((row) => !row.subject)) return;
    const outcome = await onApply(cleanedRows, mode);
    if (outcome?.error) {
      setAiError({ message: outcome.error, code: 'error' });
      return;
    }
    setAiError(null);
    setResult(outcome || { total: rows.length });
    setStep('done');
  };

  const title = 'Stundenplan abfotografieren';
  const subtitle =
    step === 'review'
      ? 'Erkannte Tabelle prüfen und bestätigen. Vorher wird nichts gespeichert.'
      : 'Fotos oder PDFs wählen. Die KI liest die Tabelle aus; du prüfst alles vor dem Speichern.';

  const fileNotes = {};
  readyFiles.forEach((file) => {
    const outcome = outcomes[file.id];
    if (!outcome) return;
    if (outcome.status === 'done') {
      fileNotes[file.id] = {
        tone: 'ok',
        text: `Gelesen: ${outcome.lessons?.length || 0} ${outcome.lessons?.length === 1 ? 'Stunde' : 'Stunden'}.`,
      };
    } else if (outcome.status === 'error') {
      fileNotes[file.id] = { tone: 'error', text: outcome.message };
    }
  });

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose} size="lg">
      {step === 'pick' ? (
        <div className="photo-flow">
          <p className="photo-flow__lead">
            Fotografiere deinen Stundenplan oder wähle Fotos, Screenshots oder PDFs. Die KI liest
            Wochentage, Stunden, Fächer und Räume aus – auch A/B-Wochen oder abweichende Wochen.
            Unklare Stellen bleiben leer und werden markiert.
          </p>
          <PhotoAiNotice
            ai={ai}
            quota={quota}
            onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
            onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
            manualText="Du kannst deinen Stundenplan auch von Hand eintragen; der Bereich Stundenplan bleibt offen."
          />
          <PublicIntakePicker
            intake={intake}
            disabled={reading}
            privacy={PHOTO_PRIVACY_NOTE}
            fileNotes={fileNotes}
            hint="Fotos oder PDFs auswählen – mehrere auf einmal oder per Ziehen auf die Seite."
          />
          {shortfall && ai.hasKey && !ai.limitReached ? (
            <PhotoAiError
              message={shortfall}
              code="quota_exhausted"
              onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
              onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
            />
          ) : null}
          {readyCount > 0 && pendingCount > 0 && aiBlocked && !shortfall && !ai.loading && !aiError ? (
            <p className="learn-quiet">
              Die Dateien bleiben nur zur Ansicht hier. Die Erkennung braucht KI-Zugang.
            </p>
          ) : null}
          {reading && readProgress ? (
            <p className="photo-read-progress" role="status">
              <RefreshCw size={14} className="learn-spin" aria-hidden="true" />
              <span>
                {readProgress.fileCount > 1
                  ? `Datei ${readProgress.fileIndex} von ${readProgress.fileCount}: `
                  : ''}
                {readProgress.stage === 'reading'
                  ? readProgress.pages > 1
                    ? `Seite ${readProgress.page} von ${readProgress.pages} wird gelesen …`
                    : 'Wird gelesen …'
                  : 'Wird vorbereitet …'}{' '}
                „{readProgress.fileName}“
              </span>
            </p>
          ) : null}
          <PhotoAiError
            message={aiError?.message}
            code={aiError?.code}
            onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
            onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
          />
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              Abbrechen
            </button>
            <span className="ai-action-stack ai-action-stack--toolbar photo-action-stack">
              <button
                type="button"
                className="btn btn--primary"
                onClick={readAll}
                disabled={!canRead}
              >
                {reading ? (
                  <RefreshCw size={16} className="learn-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={16} aria-hidden="true" />
                )}
                {reading
                  ? 'Wird gelesen …'
                  : pendingCount === 0 && doneFiles.length > 0
                    ? 'Ergebnisse ansehen'
                    : pendingCount === 1
                      ? 'Tabelle lesen'
                      : `${pendingCount} Dateien lesen`}
              </button>
              {pendingCount > 0 ? (
                <span className="photo-batch-cost" role="status">
                  {batchCostLabel(pendingCount)}
                </span>
              ) : null}
              {pendingCount > 0 ? <AiCost quota={quota} cost={pendingCount} /> : null}
            </span>
          </div>
        </div>
      ) : null}

      {step === 'review' ? (
        <div className="photo-flow photo-review">
          <div className="photo-review__head">
            <h3>Erkannte Tabelle prüfen</h3>
            <p>
              {rows.length} {rows.length === 1 ? 'Stunde' : 'Stunden'} aus {reviewMeta.fileCount}{' '}
              {reviewMeta.fileCount === 1 ? 'Datei' : 'Dateien'} ({reviewMeta.pageCount}{' '}
              {reviewMeta.pageCount === 1 ? 'Seite' : 'Seiten'}) erkannt. Unklare Zellen sind gelb
              markiert und mit „Unklar“ beschriftet. Erst „Stundenplan übernehmen“ speichert etwas.
            </p>
          </div>
          {notes ? (
            <p className="learn-quiet">
              <Info size={14} aria-hidden="true" /> Hinweis aus der Datei: {notes}
            </p>
          ) : null}
          {unclearCount > 0 || issueCount > 0 || reviewWarning ? (
            <div className="photo-warn" role="status">
              <TriangleAlert size={16} aria-hidden="true" />
              <p>
                {unclearCount > 0
                  ? `${unclearCount} ${unclearCount === 1 ? 'Zelle ist' : 'Zellen sind'} unklar markiert. Schreibe die Werte hinein oder bestätige leere Felder mit „Markierte Zellen bestätigen“. `
                  : ''}
                {issueCount > 0
                  ? `${issueCount} ${issueCount === 1 ? 'Zeile hat' : 'Zeilen haben'} noch fehlende oder ungültige Pflichtfelder. Bitte ergänze sie oder entferne die Zeile. `
                  : ''}
                {reviewWarning ? reviewWarning : unclearCount === 0 && issueCount === 0 ? 'Bitte prüfe die markierten Felder.' : ''}
              </p>
            </div>
          ) : null}
          <div className="photo-rows" role="group" aria-label="Erkannte Stunden bearbeiten">
            {rows.map((row, index) => {
              const issues = timetableRowIssues(row);
              const unclear = Array.isArray(row.unclear) ? row.unclear : [];
              const invalid = new Set(issues.map((issue) => issue.field));
              const base = `tt-${row.id}`;
              const errorText = timetableRowErrorText(row);
              return (
                <div
                  key={row.id}
                  role="group"
                  aria-label={`Stunde ${index + 1}`}
                  className={`photo-row${issues.length ? ' has-issues' : ''}${
                    unclear.length ? ' has-unclear' : ''
                  }`}
                >
                  <p className="photo-row__legend">Stunde {index + 1}</p>
                  <div className="photo-cell photo-cell--day">
                    <PhotoFieldLabel htmlFor={`${base}-day`} unclear={unclear.includes('day')}>
                      Wochentag
                    </PhotoFieldLabel>
                    <select
                      id={`${base}-day`}
                      value={row.day}
                      className={unclear.includes('day') ? 'is-unclear' : ''}
                      aria-invalid={invalid.has('day') || undefined}
                      onChange={(event) => updateRow(row.id, 'day', event.target.value)}
                    >
                      <option value="">Bitte wählen</option>
                      {DAYS.map((day) => (
                        <option key={day.key} value={day.key}>
                          {day.long}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="photo-cell photo-cell--time">
                    <PhotoFieldLabel htmlFor={`${base}-start`} unclear={unclear.includes('start')}>
                      Von
                    </PhotoFieldLabel>
                    <input
                      id={`${base}-start`}
                      type="time"
                      value={row.start}
                      className={unclear.includes('start') ? 'is-unclear' : ''}
                      aria-invalid={invalid.has('start') || undefined}
                      onChange={(event) => updateRow(row.id, 'start', event.target.value)}
                    />
                  </div>
                  <div className="photo-cell photo-cell--time">
                    <PhotoFieldLabel htmlFor={`${base}-end`} unclear={unclear.includes('end')}>
                      Bis
                    </PhotoFieldLabel>
                    <input
                      id={`${base}-end`}
                      type="time"
                      value={row.end}
                      className={unclear.includes('end') ? 'is-unclear' : ''}
                      aria-invalid={invalid.has('end') || undefined}
                      onChange={(event) => updateRow(row.id, 'end', event.target.value)}
                    />
                  </div>
                  <div className="photo-cell photo-cell--wide">
                    <PhotoFieldLabel htmlFor={`${base}-subject`} unclear={unclear.includes('subject')}>
                      Fach
                    </PhotoFieldLabel>
                    <input
                      id={`${base}-subject`}
                      type="text"
                      value={row.subject}
                      maxLength={60}
                      autoComplete="off"
                      placeholder="z. B. Mathematik"
                      className={unclear.includes('subject') ? 'is-unclear' : ''}
                      aria-invalid={invalid.has('subject') || undefined}
                      onChange={(event) => updateRow(row.id, 'subject', event.target.value)}
                    />
                  </div>
                  <div className="photo-cell">
                    <PhotoFieldLabel htmlFor={`${base}-room`} unclear={unclear.includes('room')}>
                      Raum (optional)
                    </PhotoFieldLabel>
                    <input
                      id={`${base}-room`}
                      type="text"
                      value={row.room}
                      maxLength={30}
                      autoComplete="off"
                      placeholder="z. B. B204"
                      className={unclear.includes('room') ? 'is-unclear' : ''}
                      onChange={(event) => updateRow(row.id, 'room', event.target.value)}
                    />
                  </div>
                  <div className="photo-cell">
                    <PhotoFieldLabel htmlFor={`${base}-week`} unclear={unclear.includes('week')}>
                      Woche
                    </PhotoFieldLabel>
                    <select
                      id={`${base}-week`}
                      value={row.week}
                      className={unclear.includes('week') ? 'is-unclear' : ''}
                      aria-invalid={invalid.has('week') || undefined}
                      onChange={(event) => updateRow(row.id, 'week', event.target.value)}
                    >
                      {hasEmptyWeek ? <option value="">Bitte wählen</option> : null}
                      {weekValues.map((value) => (
                        <option key={value} value={value}>
                          {weekLabel(value)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn--quiet photo-row__remove"
                    onClick={() => removeRow(row.id)}
                    aria-label={`Stunde ${index + 1} entfernen`}
                    title="Zeile entfernen"
                  >
                    <Trash2 size={16} />
                  </button>
                  {unclear.length > 0 && issues.length === 0 ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm photo-confirm-unclear"
                      onClick={() => confirmUnclear(row.id)}
                    >
                      Markierte Zellen bestätigen
                    </button>
                  ) : null}
                  {errorText ? (
                    <p className="form-error photo-row__error" role="alert">
                      {errorText}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <button type="button" className="btn btn--ghost btn--sm photo-add-row" onClick={addRow}>
            <Plus size={15} aria-hidden="true" />
            Zeile hinzufügen
          </button>

          {hasExisting ? (
            <fieldset className="learn-picker photo-mode">
              <legend>Vorhandene Stunden</legend>
              <div className="learn-type-options">
                <button
                  type="button"
                  className={`learn-choice${mode === 'add' ? ' is-active' : ''}`}
                  aria-pressed={mode === 'add'}
                  onClick={() => setMode('add')}
                >
                  Ergänzen
                </button>
                <button
                  type="button"
                  className={`learn-choice${mode === 'replace' ? ' is-active' : ''}`}
                  aria-pressed={mode === 'replace'}
                  onClick={() => setMode('replace')}
                >
                  Ersetzen
                </button>
              </div>
              <p className="learn-quiet">
                {mode === 'replace'
                  ? 'Die bisherigen Stunden im Wochenplan und frühere Foto-Wochen werden ersetzt. WebUntis-Stunden bleiben erhalten.'
                  : 'Bestehende Stunden bleiben. Gleiche Einträge werden nicht doppelt angelegt.'}
              </p>
            </fieldset>
          ) : null}

          <PhotoAiError
            message={aiError?.message}
            code={aiError?.code}
            onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
            onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
          />

          <div className="modal__actions modal__actions--split">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setAiError(null);
                setStep('pick');
              }}
            >
              Zurück zu den Dateien
            </button>
            <div className="modal__actions-right">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={applyRows}
                disabled={issueCount > 0 || unclearCount > 0 || rows.length === 0}
              >
                Stundenplan übernehmen
              </button>
            </div>
          </div>
          <p className="photo-save-note">
            Gespeichert wird erst mit „Stundenplan übernehmen“. Abbrechen ändert nichts.
          </p>
        </div>
      ) : null}

      {step === 'done' ? (
        <div className="photo-done">
          <span className="icon-tile tone-teal" aria-hidden="true">
            <Sparkles size={20} />
          </span>
          <h3>Stundenplan übernommen</h3>
          <p role="status">
            {doneHint
              ? `${result?.total ?? rows.length} ${(result?.total ?? rows.length) === 1 ? 'Stunde' : 'Stunden'} vorgemerkt. ${doneHint}`
              : `${result?.regularCount ?? 0} ${
                  (result?.regularCount ?? 0) === 1 ? 'Stunde' : 'Stunden'
                } im Wochenplan${
                  result?.weekCount
                    ? ` und ${result.weekCount} in abweichenden Wochen`
                    : ''
                } übernommen.${
                  result?.skipped ? ` ${result.skipped} gleiche Einträge gab es schon.` : ''
                }`}
          </p>
          <div className="modal__actions">
            <button type="button" className="btn btn--primary" onClick={onClose} data-autofocus>
              Fertig
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

/**
 * Public-only button and dialog: read timetable photos or PDFs, review the
 * editable table, then hand the confirmed rows to the parent for saving.
 */
export default function PhotoTimetableButton({
  quota,
  onRunAiAction,
  onApply,
  hasExisting = false,
  doneHint = '',
  onOpenPlans,
  onOpenSettings,
  triggerClassName = 'btn btn--soft',
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <span className="photo-trigger ai-action-stack ai-action-stack--toolbar">
        <button type="button" className={triggerClassName} onClick={() => setOpen(true)}>
          <Camera size={16} aria-hidden="true" />
          Stundenplan abfotografieren
        </button>
        <AiCost quota={quota} />
      </span>
      {open ? (
        <TimetablePhotoModal
          quota={quota}
          onRunAiAction={onRunAiAction}
          onApply={onApply}
          hasExisting={hasExisting}
          doneHint={doneHint}
          onOpenPlans={onOpenPlans}
          onOpenSettings={onOpenSettings}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
