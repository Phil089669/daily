import './css/lazy.css';
import { useState } from 'react';
import {
  Camera,
  Info,
  RefreshCw,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { AiCost } from '../../src/components/AiPlanUi.jsx';
import { aiApi } from '../../src/lib/aiApi.js';
import { cleanUserText } from '../../src/lib/cleanInput.js';
import { EXAM_TYPES, examTypeLabel } from '../../src/lib/learning.js';
import {
  NO_EXAM_MESSAGE,
  PHOTO_PRIVACY_NOTE,
  clearExamUnclearField,
  defaultExamTitle,
  examRowErrorText,
  examRowIssues,
} from '../../src/lib/photoImport.js';
import { batchCostLabel, combineExamPages, quotaShortageMessage } from '../../src/lib/fileIntake.js';
import { PhotoAiError, PhotoAiNotice, PhotoFieldLabel, usePhotoAi } from './photoUi.jsx';
import { PublicIntakePicker, usePublicIntake } from './PublicFilePicker.jsx';

function gatherExams(files, outcomes) {
  const exams = [];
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
    exams.push(...(outcome.exams || []));
    (outcome.emptyPages || []).forEach((entry) => {
      warnings.push(`Seite ${entry.page} von ${file.pages.length} in „${file.name}“: Kein Prüfungstermin erkannt.`);
    });
  });
  return { exams, warnings, failed, pageCount, fileCount };
}

function ExamPhotoModal({
  quota,
  onRunAiAction,
  onApply,
  today = '',
  subjects = [],
  pickOne = false,
  applyHint = 'Die Angaben werden in das Formular übernommen. Gespeichert wird erst, wenn du den Termin anlegst.',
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
  const [exams, setExams] = useState([]);
  const [selectedId, setSelectedId] = useState('');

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
    setExams(gathered.exams);
    setSelectedId(gathered.exams[0]?.id || '');
    setReviewMeta({ fileCount: gathered.fileCount, pageCount: gathered.pageCount });
    setReviewWarning(warningParts.join(' '));
    setAiError(null);
    setStep('review');
  };

  const readAll = async () => {
    if (reading || !readyCount) return;
    const pending = readyFiles.filter((file) => outcomes[file.id]?.status !== 'done');
    if (!pending.length) {
      const gathered = gatherExams(readyFiles, outcomes);
      if (gathered.fileCount > 0) openReview(gathered);
      return;
    }
    if (!ai.hasKey) {
      setAiError({
        message:
          'Für die Erkennung per KI fehlt ein KI-Schlüssel. Trage ihn in den Einstellungen ein oder trage den Termin von Hand ein.',
        code: 'missing_key',
      });
      return;
    }
    if (quotaBlocked) {
      setAiError({
        message:
          'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst den Termin von Hand eintragen.',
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
              const data = await aiApi.readExamPhoto({
                mime: page.mime,
                base64: page.dataBase64,
                fileName: pageName,
              });
              if (data?.state) applyAiState(data.state);
              pageResults.push({
                page: pageIndex + 1,
                total: file.pages.length,
                exams: Array.isArray(data?.result?.exams) ? data.result.exams : [],
              });
            } catch (err) {
              if (err?.data?.state) applyAiState(err.data.state);
              if (err?.code === 'empty_ai_result') {
                pageResults.push({
                  page: pageIndex + 1,
                  total: file.pages.length,
                  exams: [],
                });
                continue;
              }
              throw err;
            }
          }
          const combined = combineExamPages(pageResults, { key: file.id });
          if (!combined.exams.length) {
            const error = new Error(
              file.pages.length > 1
                ? 'Auf den Seiten dieses PDFs wurde kein Prüfungstermin erkannt. Bitte prüfe die Datei oder trage den Termin von Hand ein.'
                : NO_EXAM_MESSAGE,
            );
            error.code = 'empty_ai_result';
            throw error;
          }
          return combined;
        };
        try {
          const outcome = await (onRunAiAction ? onRunAiAction('exam-photo', task) : task());
          nextOutcomes[file.id] = { status: 'done', ...outcome };
        } catch (err) {
          if (err?.data?.state) applyAiState(err.data.state);
          nextOutcomes[file.id] = {
            status: 'error',
            message:
              err?.message ||
              'Der Prüfungstermin konnte nicht gelesen werden. Bitte versuche es noch einmal oder trage den Termin von Hand ein.',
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
    const gathered = gatherExams(readyFiles, nextOutcomes);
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
        'Der Prüfungstermin konnte nicht gelesen werden. Bitte versuche es noch einmal oder trage den Termin von Hand ein.',
      code: failedOutcome?.code || fatal?.code || 'error',
    });
  };

  const updateExam = (id, field, value) => {
    setExams((previous) =>
      previous.map((exam) => {
        if (exam.id !== id) return exam;
        const cleanValue =
          field === 'subject' || field === 'title' || field === 'note'
            ? cleanUserText(value, {
                singleLine: field !== 'note',
                maxLength: field === 'note' ? 500 : 120,
              }).text
            : value;
        let next = { ...exam, [field]: cleanValue };
        if (['subject', 'date', 'type', 'title', 'note'].includes(field)) {
          next = clearExamUnclearField(next, field);
        }
        return next;
      }),
    );
  };

  const removeExam = (id) => {
    const next = exams.filter((exam) => exam.id !== id);
    setExams(next);
    if (selectedId === id) setSelectedId(next[0]?.id || '');
  };

  const confirmUnclear = (id) => {
    setExams((previous) =>
      previous.map((exam) => (exam.id === id ? { ...exam, unclear: [] } : exam)),
    );
  };

  const selectedExams = pickOne ? exams.filter((exam) => exam.id === selectedId) : exams;
  const invalidExams = selectedExams.filter((exam) => examRowIssues(exam, { today }).length > 0);
  const unclearCount = selectedExams.reduce((sum, exam) => sum + (exam.unclear?.length || 0), 0);
  const chooseOne = pickOne && exams.length > 1;

  const applyExams = () => {
    if (!selectedExams.length || invalidExams.length > 0 || unclearCount > 0) return;
    const cleanedExams = selectedExams.map((exam) => ({
      subject: cleanUserText(exam.subject, { singleLine: true, maxLength: 60 }).text.trim(),
      date: exam.date,
      type: exam.type,
      title: defaultExamTitle(exam),
      note: cleanUserText(exam.note || '', { maxLength: 300 }).text.trim(),
    }));
    if (cleanedExams.some((exam) => !exam.subject)) return;
    onApply(cleanedExams);
    onClose();
  };

  const title = 'Prüfungstermin abfotografieren';
  const subtitle =
    step === 'review'
      ? 'Erkannte Angaben prüfen und in das Formular übernehmen. Vorher wird nichts gespeichert.'
      : 'Foto oder PDF vom Elternbrief, Aushang oder einer Nachricht wählen. Die KI liest Fach und Termin; du prüfst alles vor dem Übernehmen.';

  const fileNotes = {};
  readyFiles.forEach((file) => {
    const outcome = outcomes[file.id];
    if (!outcome) return;
    if (outcome.status === 'done') {
      fileNotes[file.id] = {
        tone: 'ok',
        text: `Gelesen: ${outcome.exams?.length || 0} ${outcome.exams?.length === 1 ? 'Termin' : 'Termine'}.`,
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
            Fotografiere den Elternbrief, den Aushang oder einen Screenshot der Nachricht – oder
            wähle ein PDF. Die KI liest Fach, Datum und Art heraus. Fehlende oder unklare Angaben
            bleiben leer und werden markiert.
          </p>
          <PhotoAiNotice
            ai={ai}
            quota={quota}
            onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
            onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
            manualText="Du kannst den Termin auch von Hand eintragen."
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
                      ? 'Termin erkennen'
                      : `${pendingCount} Dateien erkennen`}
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
            <h3>Erkannte Angaben prüfen</h3>
            <p>
              {exams.length} {exams.length === 1 ? 'Termin' : 'Termine'} aus {reviewMeta.fileCount}{' '}
              {reviewMeta.fileCount === 1 ? 'Datei' : 'Dateien'} ({reviewMeta.pageCount}{' '}
              {reviewMeta.pageCount === 1 ? 'Seite' : 'Seiten'}) erkannt. Unklare Zellen sind gelb
              markiert und mit „Unklar“ beschriftet. {applyHint}
            </p>
          </div>
          {unclearCount > 0 || invalidExams.length > 0 || reviewWarning ? (
            <div className="photo-warn" role="status">
              <TriangleAlert size={16} aria-hidden="true" />
              <p>
                {unclearCount > 0
                  ? `${unclearCount} ${unclearCount === 1 ? 'Zelle ist' : 'Zellen sind'} unklar markiert. Schreibe die Werte hinein oder bestätige leere Felder mit „Markierte Zellen bestätigen“. `
                  : ''}
                {invalidExams.length > 0
                  ? 'Bitte ergänze die fehlenden Pflichtfelder oder entferne den Termin. '
                  : ''}
                {reviewWarning ? reviewWarning : unclearCount === 0 && invalidExams.length === 0 ? 'Bitte prüfe die markierten Felder.' : ''}
              </p>
            </div>
          ) : null}
          <div className="photo-exams" role="group" aria-label="Erkannte Prüfungstermine bearbeiten">
            {exams.map((exam, index) => {
              const issues = examRowIssues(exam, { today });
              const unclear = Array.isArray(exam.unclear) ? exam.unclear : [];
              const invalid = new Set(issues.map((issue) => issue.field));
              const base = `pe-${exam.id}`;
              const errorText = examRowErrorText(exam, { today });
              return (
                <div
                  key={exam.id}
                  role="group"
                  aria-label={`Termin ${index + 1}`}
                  className={`photo-exam-card${issues.length ? ' has-issues' : ''}${
                    unclear.length ? ' has-unclear' : ''
                  }`}
                >
                  <p className="photo-row__legend">
                    Termin {index + 1}
                    {pickOne && exams.length === 1 ? '' : exams.length > 1 ? ` von ${exams.length}` : ''}
                  </p>
                  {chooseOne ? (
                    <label className="photo-exam-pick">
                      <input
                        type="radio"
                        name="photo-exam-pick"
                        checked={selectedId === exam.id}
                        onChange={() => setSelectedId(exam.id)}
                      />
                      <span>Diesen Termin übernehmen</span>
                    </label>
                  ) : null}
                  <div className="photo-exam-grid">
                    <div className="photo-cell">
                      <PhotoFieldLabel htmlFor={`${base}-subject`} unclear={unclear.includes('subject')}>
                        Fach
                      </PhotoFieldLabel>
                      <input
                        id={`${base}-subject`}
                        type="text"
                        value={exam.subject}
                        list={subjects.length ? 'photo-exam-subjects' : undefined}
                        maxLength={40}
                        autoComplete="off"
                        placeholder="z. B. Mathematik"
                        className={unclear.includes('subject') ? 'is-unclear' : ''}
                        aria-invalid={invalid.has('subject') || undefined}
                        onChange={(event) => updateExam(exam.id, 'subject', event.target.value)}
                      />
                    </div>
                    <div className="photo-cell">
                      <PhotoFieldLabel htmlFor={`${base}-date`} unclear={unclear.includes('date')}>
                        Datum
                      </PhotoFieldLabel>
                      <input
                        id={`${base}-date`}
                        type="date"
                        value={exam.date}
                        className={unclear.includes('date') ? 'is-unclear' : ''}
                        aria-invalid={invalid.has('date') || undefined}
                        onChange={(event) => updateExam(exam.id, 'date', event.target.value)}
                      />
                    </div>
                    <div className="photo-cell">
                      <PhotoFieldLabel htmlFor={`${base}-type`} unclear={unclear.includes('type')}>
                        Art
                      </PhotoFieldLabel>
                      <select
                        id={`${base}-type`}
                        value={exam.type}
                        className={unclear.includes('type') ? 'is-unclear' : ''}
                        aria-invalid={invalid.has('type') || undefined}
                        onChange={(event) => updateExam(exam.id, 'type', event.target.value)}
                      >
                        <option value="">Bitte wählen</option>
                        {EXAM_TYPES.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="photo-cell photo-cell--wide">
                      <PhotoFieldLabel htmlFor={`${base}-title`} unclear={unclear.includes('title')}>
                        Titel (optional)
                      </PhotoFieldLabel>
                      <input
                        id={`${base}-title`}
                        type="text"
                        value={exam.title}
                        maxLength={100}
                        autoComplete="off"
                        placeholder={`Wird sonst: ${defaultExamTitle(exam)}`}
                        className={unclear.includes('title') ? 'is-unclear' : ''}
                        onChange={(event) => updateExam(exam.id, 'title', event.target.value)}
                      />
                    </div>
                    <div className="photo-cell photo-cell--full">
                      <PhotoFieldLabel htmlFor={`${base}-note`} unclear={unclear.includes('note')}>
                        Notiz (optional)
                      </PhotoFieldLabel>
                      <textarea
                        id={`${base}-note`}
                        rows={2}
                        value={exam.note}
                        maxLength={300}
                        placeholder="Raum, Themen oder Hinweise aus dem Brief"
                        className={unclear.includes('note') ? 'is-unclear' : ''}
                        onChange={(event) => updateExam(exam.id, 'note', event.target.value)}
                      />
                    </div>
                  </div>
                  {unclear.length > 0 && issues.length === 0 ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm photo-confirm-unclear"
                      onClick={() => confirmUnclear(exam.id)}
                    >
                      Markierte Zellen bestätigen
                    </button>
                  ) : null}
                  {exams.length > 1 ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm photo-exam-remove"
                      onClick={() => removeExam(exam.id)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Termin entfernen
                    </button>
                  ) : null}
                  {errorText ? (
                    <p className="form-error photo-row__error" role="alert">
                      {errorText}
                    </p>
                  ) : null}
                  {!errorText && exam.type ? (
                    <p className="learn-quiet">Art: {examTypeLabel(exam.type)}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
          {subjects.length ? (
            <datalist id="photo-exam-subjects">
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.name} />
              ))}
            </datalist>
          ) : null}
          {exams.length > 1 && !chooseOne ? (
            <p className="learn-quiet">
              <Info size={14} aria-hidden="true" /> Alle geprüften Termine werden übernommen.
              Nicht passende kannst du vorher entfernen.
            </p>
          ) : null}
          <PhotoAiError
            message={aiError?.message}
            code={aiError?.code}
            onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
            onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
          />
          <div className="modal__actions modal__actions--split">
            <button type="button" className="btn btn--ghost" onClick={() => setStep('pick')}>
              Zurück zu den Dateien
            </button>
            <div className="modal__actions-right">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={applyExams}
                disabled={!selectedExams.length || invalidExams.length > 0 || unclearCount > 0}
              >
                {selectedExams.length === 1 ? 'Termin übernehmen' : 'Termine übernehmen'}
              </button>
            </div>
          </div>
          <p className="photo-save-note">
            Übernommen wird erst mit diesem Klick. Gespeichert wird danach im Formular. Abbrechen
            ändert nichts.
          </p>
        </div>
      ) : null}
    </Modal>
  );
}

/**
 * Public-only button and dialog: read exam dates from photos or PDFs and hand
 * the confirmed fields to the form or the setup list.
 */
export default function PhotoExamButton({
  quota,
  onRunAiAction,
  onApply,
  today = '',
  subjects = [],
  pickOne = false,
  applyHint,
  onOpenPlans,
  onOpenSettings,
  triggerClassName = 'btn btn--soft btn--sm',
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <span className="photo-trigger ai-action-stack ai-action-stack--toolbar">
        <button type="button" className={triggerClassName} onClick={() => setOpen(true)}>
          <Camera size={16} aria-hidden="true" />
          Prüfungstermin abfotografieren
        </button>
        <AiCost quota={quota} />
      </span>
      {open ? (
        <ExamPhotoModal
          quota={quota}
          onRunAiAction={onRunAiAction}
          onApply={onApply}
          today={today}
          subjects={subjects}
          pickOne={pickOne}
          applyHint={applyHint}
          onOpenPlans={onOpenPlans}
          onOpenSettings={onOpenSettings}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
