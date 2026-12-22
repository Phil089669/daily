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
import { DAYS } from '../../src/lib/dates.js';
import {
  NO_TIMETABLE_MESSAGE,
  PHOTO_PRIVACY_NOTE,
  clearUnclearField,
  timetableRowErrorText,
  timetableRowIssues,
} from '../../src/lib/photoImport.js';
import {
  PhotoAiError,
  PhotoAiNotice,
  PhotoFieldLabel,
  PhotoPickField,
  usePhotoAi,
  usePhotoPicker,
} from './photoUi.jsx';

function weekLabel(value) {
  if (value === 'every') return 'jede Woche';
  if (value === 'A') return 'A-Woche';
  if (value === 'B') return 'B-Woche';
  return `Woche ${value}`;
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
  const picker = usePhotoPicker();
  const [step, setStep] = useState('pick');
  const [reading, setReading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [rows, setRows] = useState([]);
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState('add');
  const [result, setResult] = useState(null);

  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const photoReady = Boolean(picker.photo);
  const canRead =
    photoReady &&
    !picker.preparing &&
    !reading &&
    !ai.loading &&
    !ai.offline &&
    ai.hasKey &&
    !ai.limitReached &&
    !quotaBlocked;

  const closeThen = (callback) => {
    onClose();
    callback?.();
  };

  const readTable = async () => {
    if (reading || !picker.photo) return;
    if (!ai.hasKey) {
      setAiError({
        message:
          'Für die Foto-Erkennung fehlt ein KI-Schlüssel. Trage ihn in den Einstellungen ein oder trage die Stunden von Hand ein.',
        code: 'missing_key',
      });
      return;
    }
    if (quotaBlocked) {
      setAiError({
        message:
          'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst den Stundenplan von Hand eintragen oder Dayclear Pro ansehen.',
        code: 'quota_exhausted',
      });
      return;
    }
    setReading(true);
    setAiError(null);
    const photo = picker.photo;
    const task = () =>
      aiApi.readTimetablePhoto({
        mime: photo.mime,
        base64: photo.dataBase64,
        fileName: photo.name,
      });
    try {
      const data = await (onRunAiAction ? onRunAiAction('timetable', task) : task());
      if (data?.state) applyAiState(data.state);
      const lessons = Array.isArray(data?.result?.lessons) ? data.result.lessons : [];
      if (!lessons.length) {
        setAiError({ message: NO_TIMETABLE_MESSAGE, code: 'empty_ai_result' });
        return;
      }
      setRows(lessons);
      setNotes(data?.result?.notes || '');
      setStep('review');
    } catch (err) {
      if (err?.data?.state) applyAiState(err.data.state);
      setAiError({
        message:
          err?.message ||
          'Der Stundenplan konnte nicht gelesen werden. Bitte versuche es noch einmal oder trage die Stunden von Hand ein.',
        code: err?.code || 'error',
      });
    } finally {
      setReading(false);
    }
  };

  const updateRow = (id, field, value) => {
    setRows((previous) =>
      previous.map((row) => {
        if (row.id !== id) return row;
        let next = { ...row, [field]: value };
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

  const applyRows = () => {
    // Nothing is saved while a cell is still marked unclear, even an empty optional one.
    if (issueCount > 0 || unclearCount > 0 || rows.length === 0) return;
    const outcome = onApply(
      rows.map((row) => ({
        day: row.day,
        start: row.start,
        end: row.end,
        subject: row.subject.trim(),
        room: (row.room || '').trim(),
        week: row.week,
      })),
      mode,
    );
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
      : 'Foto oder Screenshot wählen. Die KI liest die Tabelle aus; du prüfst alles vor dem Speichern.';

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose} size="lg">
      {step === 'pick' ? (
        <div className="photo-flow">
          <p className="photo-flow__lead">
            Fotografiere deinen Stundenplan oder wähle einen Screenshot. Die KI liest Wochentage,
            Stunden, Fächer und Räume aus – auch A/B-Wochen oder abweichende Wochen. Unklare
            Stellen bleiben leer und werden markiert.
          </p>
          <PhotoAiNotice
            ai={ai}
            quota={quota}
            onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
            onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
            manualText="Du kannst deinen Stundenplan auch von Hand eintragen; der Bereich Stundenplan bleibt offen."
          />
          <PhotoPickField
            picker={picker}
            disabled={reading}
            privacy={PHOTO_PRIVACY_NOTE}
            hint="Foto oder Screenshot wählen (JPG, PNG oder WebP, höchstens 25 MB). Das Bild wird auf dem Gerät auf höchstens 1600 px verkleinert."
          />
          {picker.photo && !canRead && !ai.loading && !aiError ? (
            <p className="learn-quiet">
              {ai.offline || !ai.hasKey || ai.limitReached || quotaBlocked
                ? 'Das Foto bleibt nur zur Ansicht hier. Die Erkennung braucht KI-Zugang.'
                : ''}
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
            <span className="ai-action-stack ai-action-stack--toolbar">
              <button
                type="button"
                className="btn btn--primary"
                onClick={readTable}
                disabled={!canRead}
              >
                {reading ? (
                  <RefreshCw size={16} className="learn-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={16} aria-hidden="true" />
                )}
                {reading ? 'Tabelle wird gelesen …' : 'Tabelle lesen'}
              </button>
              <AiCost quota={quota} />
            </span>
          </div>
        </div>
      ) : null}

      {step === 'review' ? (
        <div className="photo-flow photo-review">
          <div className="photo-review__head">
            <h3>Erkannte Tabelle prüfen</h3>
            <p>
              {rows.length} {rows.length === 1 ? 'Stunde' : 'Stunden'} erkannt. Unklare Zellen sind
              gelb markiert und mit „Unklar“ beschriftet. Erst „Stundenplan übernehmen“ speichert
              etwas.
            </p>
          </div>
          {notes ? (
            <p className="learn-quiet">
              <Info size={14} aria-hidden="true" /> Hinweis aus dem Foto: {notes}
            </p>
          ) : null}
          {unclearCount > 0 || issueCount > 0 ? (
            <div className="photo-warn" role="status">
              <TriangleAlert size={16} aria-hidden="true" />
              <p>
                {unclearCount > 0
                  ? `${unclearCount} ${unclearCount === 1 ? 'Zelle ist' : 'Zellen sind'} unklar markiert. Schreibe die Werte hinein oder bestätige leere Felder mit „Markierte Zellen bestätigen“. `
                  : ''}
                {issueCount > 0
                  ? `${issueCount} ${issueCount === 1 ? 'Zeile hat' : 'Zeilen haben'} noch fehlende oder ungültige Pflichtfelder. Bitte ergänze sie oder entferne die Zeile.`
                  : unclearCount > 0
                    ? ''
                    : 'Bitte prüfe die markierten Felder.'}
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
              Zurück zum Foto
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
 * Public-only button and dialog: read a timetable photo, review the editable
 * table, then hand the confirmed rows to the parent for saving.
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
