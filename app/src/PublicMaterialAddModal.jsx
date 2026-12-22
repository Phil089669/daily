import { useEffect, useState } from 'react';
import {
  ImagePlus,
  Info,
  NotebookPen,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { AiCost } from '../../src/components/AiPlanUi.jsx';
import { aiApi } from '../../src/lib/aiApi.js';
import { learnApi } from '../../src/lib/learnApi.js';
import { cleanAndNotify } from '../../src/lib/cleanInput.js';
import {
  fileChecksumFor,
  findDuplicateFileMaterial,
  findDuplicateMaterial,
} from '../../src/lib/library.js';
import { formatWeekdayDate } from '../../src/lib/dates.js';
import { examDisplayTitle, getAllExams, textPreview } from '../../src/lib/learning.js';
import { PHOTO_PRIVACY_NOTE_LOCAL } from '../../src/lib/photoImport.js';
import {
  baseNameFromFile,
  batchCostLabel,
  materialPageTitle,
  quotaShortageMessage,
} from '../../src/lib/fileIntake.js';
import { PhotoAiError, PhotoAiNotice } from './photoUi.jsx';
import { PublicIntakePicker, usePublicIntake } from './PublicFilePicker.jsx';

const MAX_TEXT = 30000;

/**
 * Public-only "Material hinzufügen" dialog. Photos (JPG, PNG, WebP, HEIC) and
 * PDFs (also several at once, also by drag and drop) are converted to JPEG
 * pages on the device, can be read by the AI once per file, and are saved
 * locally together with the previewed text. A multi-page PDF becomes one
 * image material per page.
 */
export default function PublicMaterialAddModal({
  state,
  learning,
  ai,
  quota = null,
  onRunAiAction,
  onAiState,
  onNavigate,
  onCreatedMany,
  onOpenExisting,
  onClose,
}) {
  const [mode, setMode] = useState('files');
  const intake = usePublicIntake();
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [subjectId, setSubjectId] = useState(learning.subjects[0]?.id || '');
  const [examId, setExamId] = useState('');
  const [text, setText] = useState('');
  const [texts, setTexts] = useState({});
  const [recognizing, setRecognizing] = useState(false);
  const [readProgress, setReadProgress] = useState(null);
  const [aiError, setAiError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState(null);

  const exams = getAllExams(state);
  const examOptions = subjectId
    ? exams.filter((exam) => exam.subjectId === subjectId)
    : exams;

  const readyFiles = intake.readyFiles;
  const pendingFiles = readyFiles.filter((file) => texts[file.id]?.status !== 'done');
  const doneFiles = readyFiles.filter((file) => texts[file.id]?.status === 'done');
  const pendingCount = pendingFiles.length;

  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const hasKey = Boolean(ai?.hasKey);
  const aiReady = Boolean(
    ai && !ai.loading && !ai.offline && hasKey && !ai.limitReached && !quotaBlocked,
  );
  const shortfall =
    pendingCount > 0 && aiReady && quota && quota.remaining < pendingCount
      ? quotaShortageMessage(pendingCount, quota.remaining)
      : '';
  const canRecognize =
    aiReady &&
    !shortfall &&
    pendingCount > 0 &&
    !intake.preparing &&
    !recognizing &&
    !busy;

  useEffect(() => {
    if (titleTouched) return;
    if (readyFiles.length === 1) setTitle(baseNameFromFile(readyFiles[0].name));
    else setTitle('');
  }, [readyFiles, titleTouched]);

  const goTo = (view) => {
    onClose();
    onNavigate?.(view);
  };

  const switchMode = (next) => {
    if (busy || recognizing || intake.preparing || next === mode) return;
    setMode(next);
    setError('');
    setDuplicate(null);
    setAiError(null);
  };

  const changeSubject = (value) => {
    setSubjectId(value);
    if (examId && !exams.some((exam) => exam.id === examId && (!value || exam.subjectId === value))) {
      setExamId('');
    }
  };

  const recognizeAll = async () => {
    if (recognizing || intake.preparing) return;
    if (!hasKey) {
      setAiError({
        message:
          'Für die Text-Erkennung fehlt ein KI-Schlüssel. Du kannst die Bilder trotzdem speichern und den Text später von Hand einfügen.',
        code: 'missing_key',
      });
      return;
    }
    if (quotaBlocked) {
      setAiError({
        message:
          'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst die Bilder trotzdem speichern und den Text von Hand einfügen.',
        code: 'quota_exhausted',
      });
      return;
    }
    const pending = readyFiles.filter((file) => texts[file.id]?.status !== 'done');
    if (!pending.length) return;
    if (quota && Number.isFinite(quota.remaining) && quota.remaining < pending.length) {
      setAiError({
        message: quotaShortageMessage(pending.length, quota.remaining),
        code: 'quota_exhausted',
      });
      return;
    }
    setRecognizing(true);
    setAiError(null);
    const nextTexts = { ...texts };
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
        const task = async () => {
          const pageTexts = [];
          for (let pageIndex = 0; pageIndex < file.pages.length; pageIndex += 1) {
            const page = file.pages[pageIndex];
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
              const data = await aiApi.extractPhotoText({
                mime: page.mime,
                base64: page.dataBase64,
                fileName: pageName,
              });
              if (data?.state) onAiState?.(data.state);
              const cleanText = String(data?.text || '').trim().slice(0, MAX_TEXT);
              pageTexts.push({ text: cleanText, empty: !cleanText });
            } catch (err) {
              if (err?.data?.state) onAiState?.(err.data.state);
              if (err?.code === 'empty_ai_result') {
                pageTexts.push({ text: '', empty: true });
                continue;
              }
              throw err;
            }
          }
          if (!pageTexts.some((entry) => entry.text)) {
            const emptyError = new Error(
              file.pages.length > 1
                ? 'Auf den Seiten dieses PDFs wurde kein lesbarer Text erkannt. Du kannst die Bilder trotzdem speichern und den Text von Hand einfügen.'
                : 'Auf dem Foto wurde kein lesbarer Text erkannt. Du kannst es trotzdem speichern und den Text von Hand einfügen.',
            );
            emptyError.code = 'empty_ai_result';
            throw emptyError;
          }
          return pageTexts;
        };
        try {
          const pageTexts = await (onRunAiAction ? onRunAiAction('extract', task) : task());
          nextTexts[file.id] = { status: 'done', pageTexts };
        } catch (err) {
          if (err?.data?.state) onAiState?.(err.data.state);
          nextTexts[file.id] = {
            status: 'error',
            pageTexts: [],
            error:
              err?.message ||
              'Der Text konnte nicht erkannt werden. Bitte versuche es noch einmal oder füge den Text von Hand ein.',
            code: err?.code || 'error',
          };
          if (
            ['missing_key', 'invalid_key', 'quota_exhausted', 'limit_reached', 'offline', 'network'].includes(
              err?.code,
            )
          ) {
            fatal = err;
          }
        }
        setTexts({ ...nextTexts });
        if (fatal) break;
      }
    } finally {
      setRecognizing(false);
      setReadProgress(null);
    }
  };

  const submitFiles = async () => {
    const files = readyFiles;
    if (!files.length) {
      setError('Bitte wähle zuerst ein Foto oder PDF aus.');
      return;
    }
    const seenPages = new Set();
    for (const file of files) {
      for (const page of file.pages) {
        if (seenPages.has(page.dataBase64)) {
          setError(`„${file.name}“ ist doppelt in der Auswahl. Bitte entferne die doppelte Datei.`);
          return;
        }
        seenPages.add(page.dataBase64);
        const existingFile = findDuplicateFileMaterial(learning, page.dataBase64);
        if (existingFile) {
          setDuplicate(existingFile);
          return;
        }
      }
      const textState = texts[file.id];
      if (textState?.status === 'done') {
        for (const pageText of textState.pageTexts) {
          const clean = String(pageText.text || '').trim();
          if (!clean) continue;
          const existingText = findDuplicateMaterial(learning, clean);
          if (existingText) {
            setDuplicate(existingText);
            return;
          }
        }
      }
    }
    setBusy(true);
    const uploadedIds = [];
    try {
      const records = [];
      const customTitle = titleTouched
        ? cleanAndNotify(title, { singleLine: true, maxLength: 80 })
        : '';
      for (const file of files) {
        const textState = texts[file.id];
        for (let pageIndex = 0; pageIndex < file.pages.length; pageIndex += 1) {
          const page = file.pages[pageIndex];
          const data = await learnApi.uploadFile({
            name: page.name,
            mime: page.mime,
            dataBase64: page.dataBase64,
          });
          uploadedIds.push(data.file.fileId);
          const pageText =
            textState?.status === 'done'
              ? String(textState.pageTexts[pageIndex]?.text || '').trim().slice(0, MAX_TEXT)
              : '';
          records.push({
            title: materialPageTitle({
              customTitle,
              fileName: file.name,
              pageIndex,
              pageCount: file.pages.length,
              fileCount: files.length,
            }),
            subjectId,
            examId: examId || null,
            kind: 'image',
            text: pageText,
            textOrigin: pageText ? 'ai' : 'none',
            fileChecksum: fileChecksumFor(page.dataBase64),
            fileId: data.file.fileId,
            fileName: data.file.name,
            mime: data.file.mime,
            size: data.file.size,
          });
        }
      }
      onCreatedMany(records);
    } catch (err) {
      for (const fileId of uploadedIds) {
        try {
          await learnApi.deleteFile(fileId);
        } catch {
          // Best effort: no half-saved batch stays behind.
        }
      }
      setError(
        err?.message ||
          'Die Materialien konnten nicht gespeichert werden. Bitte versuche es noch einmal.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || recognizing || intake.preparing) return;
    setError('');
    setDuplicate(null);
    if (!subjectId && !examId) {
      setError('Bitte wähle ein Fach oder eine Arbeit aus.');
      return;
    }
    if (mode === 'text') {
      const cleanText = cleanAndNotify(text, { maxLength: MAX_TEXT }).trim();
      if (!cleanText) {
        setError('Bitte füge den Text ein.');
        return;
      }
      const existing = findDuplicateMaterial(learning, cleanText);
      if (existing) {
        setDuplicate(existing);
        return;
      }
      onCreatedMany([
        {
          title: cleanAndNotify(title, { singleLine: true, maxLength: 80 }) || 'Notiz',
          subjectId,
          examId: examId || null,
          kind: 'text',
          text: cleanText,
          textOrigin: 'manual',
          fileId: null,
          fileName: '',
          mime: '',
          size: 0,
        },
      ]);
      return;
    }
    await submitFiles();
  };

  const fileNotes = {};
  readyFiles.forEach((file) => {
    const result = texts[file.id];
    if (!result) return;
    if (result.status === 'done') {
      const chars = result.pageTexts.reduce((sum, entry) => sum + (entry.text?.length || 0), 0);
      const emptyPages = result.pageTexts.filter((entry) => entry.empty).length;
      fileNotes[file.id] = {
        tone: 'ok',
        text: `Text erkannt: ${chars.toLocaleString('de-DE')} Zeichen${
          emptyPages ? `, ${emptyPages} ${emptyPages === 1 ? 'Seite' : 'Seiten'} ohne Text` : ''
        }.`,
      };
    } else if (result.status === 'error') {
      fileNotes[file.id] = { tone: 'error', text: result.error };
    }
  });

  const progressText = (() => {
    if (!readProgress) return '';
    const prefix =
      readProgress.fileCount > 1
        ? `Datei ${readProgress.fileIndex} von ${readProgress.fileCount}: `
        : '';
    const action =
      readProgress.stage === 'reading'
        ? readProgress.pages > 1
          ? `Seite ${readProgress.page} von ${readProgress.pages} wird gelesen …`
          : 'Text wird gelesen …'
        : 'Wird vorbereitet …';
    return `${prefix}${action} „${readProgress.fileName}“`;
  })();

  const singlePending = pendingCount === 1 ? pendingFiles[0] : null;
  const recognizeLabel = recognizing
    ? 'Text wird erkannt …'
    : singlePending && doneFiles.length === 0
      ? singlePending.pdf
        ? 'Text aus PDF erkennen'
        : 'Text aus Foto erkennen'
      : singlePending
        ? 'Noch 1 Datei erkennen'
        : doneFiles.length === 0
          ? `Text aus ${pendingCount} Dateien erkennen`
          : `Noch ${pendingCount} Dateien erkennen`;

  const subtitle = 'Foto, HEIC, PDF oder Text – bleibt in diesem Browser.';

  return (
    <Modal title="Material hinzufügen" subtitle={subtitle} onClose={onClose} size="lg">
      <form className="form-stack" onSubmit={handleSubmit}>
        <fieldset className="learn-picker">
          <legend>Art des Materials</legend>
          <div className="learn-type-options learn-type-options--2">
            <button
              type="button"
              className={`learn-choice${mode === 'files' ? ' is-active' : ''}`}
              aria-pressed={mode === 'files'}
              onClick={() => switchMode('files')}
              disabled={busy || recognizing || intake.preparing}
            >
              <ImagePlus size={16} aria-hidden="true" />
              Foto / PDF
            </button>
            <button
              type="button"
              className={`learn-choice${mode === 'text' ? ' is-active' : ''}`}
              aria-pressed={mode === 'text'}
              onClick={() => switchMode('text')}
              disabled={busy || recognizing || intake.preparing}
            >
              <NotebookPen size={16} aria-hidden="true" />
              Text
            </button>
          </div>
        </fieldset>

        {mode === 'files' ? (
          <div className="learn-upload">
            <PublicIntakePicker
              intake={intake}
              disabled={recognizing || busy}
              privacy={PHOTO_PRIVACY_NOTE_LOCAL}
              fileNotes={fileNotes}
              hint="Fotos (JPG, PNG, WebP, HEIC) oder PDFs (höchstens 10 Seiten pro PDF) wählen – mehrere auf einmal oder per Ziehen auf die Seite. Das Gerät wandelt HEIC-Fotos und PDF-Seiten in Bilder um und verkleinert sie auf höchstens 1600 px."
            />
            {readyFiles.length > 0 ? (
              <PhotoAiNotice
                ai={ai}
                quota={quota}
                onOpenSettings={() => goTo('settings')}
                onOpenPlans={() => goTo('plans')}
                manualText="Du kannst die Bilder trotzdem speichern und den Text später von Hand einfügen."
              />
            ) : null}
            {readyFiles.length > 0 ? (
              <div className="material-recognize">
                {shortfall ? (
                  <PhotoAiError
                    message={shortfall}
                    code="quota_exhausted"
                    onOpenSettings={() => goTo('settings')}
                    onOpenPlans={() => goTo('plans')}
                  />
                ) : null}
                {aiReady && pendingCount > 0 ? (
                  <span className="ai-action-stack ai-action-stack--toolbar">
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={recognizeAll}
                      disabled={!canRecognize}
                    >
                      {recognizing ? (
                        <RefreshCw size={15} className="learn-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles size={15} aria-hidden="true" />
                      )}
                      {recognizeLabel}
                    </button>
                    <span className="photo-batch-cost" role="status">
                      {batchCostLabel(pendingCount)}
                    </span>
                    <AiCost quota={quota} cost={pendingCount} />
                  </span>
                ) : null}
                {recognizing ? (
                  <p className="learn-quiet photo-read-progress" role="status">
                    <RefreshCw size={14} className="learn-spin" aria-hidden="true" />
                    <span>{progressText || 'Text wird gelesen …'}</span>
                  </p>
                ) : null}
                {doneFiles.length > 0 ? (
                  <div className="photo-texts" aria-label="Erkannter Text">
                    {doneFiles.map((file) => {
                      const result = texts[file.id];
                      const chars = result.pageTexts.reduce(
                        (sum, entry) => sum + (entry.text?.length || 0),
                        0,
                      );
                      return (
                        <div key={file.id} className="material-recognize__preview photo-text-preview">
                          <strong>
                            {file.name} · Erkannter Text ({chars.toLocaleString('de-DE')} Zeichen)
                          </strong>
                          {file.pages.length > 1 ? (
                            <ul className="photo-text-pages">
                              {result.pageTexts.map((entry, index) => (
                                <li key={index}>
                                  <b>
                                    Seite {index + 1} von {file.pages.length}
                                  </b>
                                  <p>{entry.text ? textPreview(entry.text, 200) : 'Kein Text erkannt.'}</p>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>{textPreview(result.pageTexts[0]?.text || '', 260)}</p>
                          )}
                          <small>
                            Wird mit dem Material gespeichert. Den ganzen Text kannst du danach
                            prüfen und ändern.
                          </small>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                {pendingCount === 0 && doneFiles.length > 0 ? (
                  <p className="learn-quiet" role="status">
                    Alle Texte erkannt. Prüfe die Vorschau und speichere dann. Speichern kostet
                    keine Aktion.
                  </p>
                ) : null}
                {pendingCount > 0 && aiReady && !recognizing ? (
                  <p className="learn-quiet">
                    Text-Erkennung: 1 Aktion pro Datei. Speichern kostet keine Aktion.
                  </p>
                ) : null}
                <PhotoAiError
                  message={aiError?.message}
                  code={aiError?.code}
                  onOpenSettings={() => goTo('settings')}
                  onOpenPlans={() => goTo('plans')}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === 'text' ? (
          <div className="field">
            <label htmlFor="learn-material-input-text">Text oder Notizen</label>
            <textarea
              id="learn-material-input-text"
              rows={6}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError('');
                setDuplicate(null);
              }}
              placeholder="Schreibe oder füge hier den Stoff ein, z. B. Merksätze, Formeln oder eine Zusammenfassung."
              maxLength={MAX_TEXT}
            />
            <p className="field__hint">
              {text.length.toLocaleString('de-DE')} / {MAX_TEXT.toLocaleString('de-DE')} Zeichen
            </p>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="learn-material-title">Titel</label>
          <input
            id="learn-material-title"
            type="text"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleTouched(true);
              setError('');
            }}
            placeholder={
              mode === 'files'
                ? 'Wird aus dem Dateinamen übernommen, wenn leer'
                : 'z. B. Merkblatt Ableitungen'
            }
            maxLength={80}
            autoComplete="off"
          />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="learn-material-subject">Fach</label>
            <select
              id="learn-material-subject"
              value={subjectId}
              onChange={(event) => changeSubject(event.target.value)}
            >
              <option value="">Ohne Fach</option>
              {learning.subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="learn-material-exam">Arbeit (optional)</label>
            <select
              id="learn-material-exam"
              value={examId}
              onChange={(event) => setExamId(event.target.value)}
            >
              <option value="">Keine bestimmte Arbeit</option>
              {examOptions.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {examDisplayTitle(exam)} · {formatWeekdayDate(exam.date)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="learn-quiet">
          {mode === 'files'
            ? 'Fotos (auch HEIC) und PDF-Seiten werden auf diesem Gerät in Bilder umgewandelt und bleiben in diesem Browser. Gespeichert werden nur diese Bilder, nicht das PDF. Die KI arbeitet direkt hier, wenn ein Schlüssel eingetragen ist.'
            : 'Texte bleiben in diesem Browser. Die KI arbeitet direkt hier, wenn ein Schlüssel eingetragen ist.'}
        </p>

        {duplicate ? (
          <div className="learn-reuse-offer" role="alert">
            <Info size={17} aria-hidden="true" />
            <div className="learn-reuse-offer__body">
              <p>
                Dieses Material ist schon vorhanden: „{duplicate.title}“. Es wird keine zweite
                Kopie angelegt.
              </p>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => onOpenExisting?.(duplicate.id)}
              >
                Vorhandenes Material öffnen
              </button>
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onClose}
            disabled={busy || recognizing}
          >
            Abbrechen
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || intake.preparing || recognizing}
          >
            {busy ? 'Wird gespeichert …' : 'Material speichern'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
