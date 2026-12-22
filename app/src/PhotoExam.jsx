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
import { EXAM_TYPES, examTypeLabel } from '../../src/lib/learning.js';
import {
  NO_EXAM_MESSAGE,
  PHOTO_PRIVACY_NOTE,
  clearExamUnclearField,
  defaultExamTitle,
  examRowErrorText,
  examRowIssues,
} from '../../src/lib/photoImport.js';
import {
  PhotoAiError,
  PhotoAiNotice,
  PhotoFieldLabel,
  PhotoPickField,
  usePhotoAi,
  usePhotoPicker,
} from './photoUi.jsx';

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
  const picker = usePhotoPicker();
  const [step, setStep] = useState('pick');
  const [reading, setReading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [exams, setExams] = useState([]);
  const [selectedId, setSelectedId] = useState('');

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

  const readExam = async () => {
    if (reading || !picker.photo) return;
    if (!ai.hasKey) {
      setAiError({
        message:
          'Für die Foto-Erkennung fehlt ein KI-Schlüssel. Trage ihn in den Einstellungen ein oder trage den Termin von Hand ein.',
        code: 'missing_key',
      });
      return;
    }
    if (quotaBlocked) {
      setAiError({
        message:
          'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst den Termin von Hand eintragen oder Dayclear Pro ansehen.',
        code: 'quota_exhausted',
      });
      return;
    }
    setReading(true);
    setAiError(null);
    const photo = picker.photo;
    const task = () =>
      aiApi.readExamPhoto({
        mime: photo.mime,
        base64: photo.dataBase64,
        fileName: photo.name,
      });
    try {
      const data = await (onRunAiAction ? onRunAiAction('exam-photo', task) : task());
      if (data?.state) applyAiState(data.state);
      const list = Array.isArray(data?.result?.exams) ? data.result.exams : [];
      if (!list.length) {
        setAiError({ message: NO_EXAM_MESSAGE, code: 'empty_ai_result' });
        return;
      }
      setExams(list);
      setSelectedId(list[0].id);
      setStep('review');
    } catch (err) {
      if (err?.data?.state) applyAiState(err.data.state);
      setAiError({
        message:
          err?.message ||
          'Der Prüfungstermin konnte nicht gelesen werden. Bitte versuche es noch einmal oder trage den Termin von Hand ein.',
        code: err?.code || 'error',
      });
    } finally {
      setReading(false);
    }
  };

  const updateExam = (id, field, value) => {
    setExams((previous) =>
      previous.map((exam) => {
        if (exam.id !== id) return exam;
        let next = { ...exam, [field]: value };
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
    onApply(
      selectedExams.map((exam) => ({
        subject: exam.subject.trim(),
        date: exam.date,
        type: exam.type,
        title: defaultExamTitle(exam),
        note: (exam.note || '').trim(),
      })),
    );
    onClose();
  };

  const title = 'Prüfungstermin abfotografieren';
  const subtitle =
    step === 'review'
      ? 'Erkannte Angaben prüfen und in das Formular übernehmen. Vorher wird nichts gespeichert.'
      : 'Foto vom Elternbrief, Aushang oder einer Nachricht wählen. Die KI liest Fach und Termin; du prüfst alles vor dem Übernehmen.';

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose} size="lg">
      {step === 'pick' ? (
        <div className="photo-flow">
          <p className="photo-flow__lead">
            Fotografiere den Elternbrief, den Aushang oder einen Screenshot der Nachricht. Die KI
            liest Fach, Datum und Art heraus. Fehlende oder unklare Angaben bleiben leer und
            werden markiert.
          </p>
          <PhotoAiNotice
            ai={ai}
            quota={quota}
            onOpenSettings={onOpenSettings ? () => closeThen(onOpenSettings) : undefined}
            onOpenPlans={onOpenPlans ? () => closeThen(onOpenPlans) : undefined}
            manualText="Du kannst den Termin auch von Hand eintragen."
          />
          <PhotoPickField
            picker={picker}
            disabled={reading}
            privacy={PHOTO_PRIVACY_NOTE}
            hint="Foto oder Screenshot wählen (JPG, PNG oder WebP, höchstens 25 MB). Das Bild wird auf dem Gerät auf höchstens 1600 px verkleinert."
          />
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
                onClick={readExam}
                disabled={!canRead}
              >
                {reading ? (
                  <RefreshCw size={16} className="learn-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={16} aria-hidden="true" />
                )}
                {reading ? 'Termin wird gelesen …' : 'Termin erkennen'}
              </button>
              <AiCost quota={quota} />
            </span>
          </div>
        </div>
      ) : null}

      {step === 'review' ? (
        <div className="photo-flow photo-review">
          <div className="photo-review__head">
            <h3>Erkannte Angaben prüfen</h3>
            <p>
              {exams.length} {exams.length === 1 ? 'Termin' : 'Termine'} erkannt. Unklare Zellen
              sind gelb markiert und mit „Unklar“ beschriftet. {applyHint}
            </p>
          </div>
          {unclearCount > 0 || invalidExams.length > 0 ? (
            <div className="photo-warn" role="status">
              <TriangleAlert size={16} aria-hidden="true" />
              <p>
                {unclearCount > 0
                  ? `${unclearCount} ${unclearCount === 1 ? 'Zelle ist' : 'Zellen sind'} unklar markiert. Schreibe die Werte hinein oder bestätige leere Felder mit „Markierte Zellen bestätigen“. `
                  : ''}
                {invalidExams.length > 0
                  ? 'Bitte ergänze die fehlenden Pflichtfelder oder entferne den Termin.'
                  : unclearCount > 0
                    ? ''
                    : 'Bitte prüfe die markierten Felder.'}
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
              Zurück zum Foto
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
 * Public-only button and dialog: read an exam date from a photo and hand the
 * confirmed fields to the form or the setup list.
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
