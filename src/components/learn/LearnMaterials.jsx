import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  FileText,
  FolderOpen,
  ImagePlus,
  Info,
  NotebookPen,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import { AiCost } from '../AiPlanUi.jsx';
import { SubjectBadge } from './SubjectGlyph.jsx';
import { formatWeekdayDate } from '../../lib/dates.js';
import { learnApi, learnFileUrl } from '../../lib/learnApi.js';
import { pickText, STATIC_HOSTED } from '../../lib/runtime.js';
import { IS_PUBLIC_APP } from '../../lib/appVariant.js';
import {
  fileChecksumFor,
  findDuplicateFileMaterial,
  findDuplicateMaterial,
} from '../../lib/library.js';
import {
  costLine,
  examDisplayTitle,
  formatFileSize,
  getAllExams,
  learnId,
  materialKindLabel,
  normalizeLearning,
  nowIso,
  textPreview,
} from '../../lib/learning.js';
import { prepareImageForUpload, preparePdfForUpload } from '../../lib/media.js';
import { aiApi } from '../../lib/aiApi.js';
import { PHOTO_ACCEPT, PHOTO_PRIVACY_NOTE } from '../../lib/photoImport.js';

const MAX_TEXT = 30000;

function baseFromName(name) {
  const base = String(name || '')
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return base.slice(0, 80);
}

function MaterialAddModal({
  state,
  learning,
  imageUnavailable,
  pdfUnavailable,
  onCreated,
  onOpenExisting,
  onClose,
  ai,
  quota = null,
  onRunAiAction,
  onAiState,
  onNavigate,
}) {
  const [mode, setMode] = useState(imageUnavailable ? 'text' : 'image');
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [subjectId, setSubjectId] = useState(learning.subjects[0]?.id || '');
  const [examId, setExamId] = useState('');
  const [text, setText] = useState('');
  const [textOrigin, setTextOrigin] = useState('none');
  const [file, setFile] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [recognizing, setRecognizing] = useState(false);
  const [recognizeError, setRecognizeError] = useState(null);
  const imageRef = useRef(null);
  const cameraRef = useRef(null);
  const pdfRef = useRef(null);
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const aiReady = Boolean(ai && !ai.loading && !ai.offline && ai.hasKey && !ai.limitReached && !quotaBlocked);

  const exams = getAllExams(state);
  const examOptions = subjectId ? exams.filter((exam) => exam.subjectId === subjectId) : exams;

  const switchMode = (next) => {
    if (busy || preparing || recognizing || next === mode) return;
    setMode(next);
    setFile(null);
    setFileError('');
    setError('');
    setText('');
    setTextOrigin('none');
    setRecognizeError(null);
  };

  const applyPicked = (prepared, kind) => {
    setFile({
      ...prepared,
      kind,
      previewUrl: kind === 'image' ? `data:${prepared.mime};base64,${prepared.dataBase64}` : '',
    });
    if (!titleTouched) setTitle(baseFromName(prepared.name));
  };

  const pickImage = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    setFileError('');
    setError('');
    setRecognizeError(null);
    setPreparing(true);
    try {
      const prepared = await prepareImageForUpload(picked);
      applyPicked(prepared, 'image');
      setText('');
      setTextOrigin('none');
    } catch (err) {
      setFile(null);
      setFileError(
        IS_PUBLIC_APP
          ? 'Das Bild konnte nicht vorbereitet werden. Bitte wähle ein anderes Foto.'
          : err?.message || 'Das Bild konnte nicht vorbereitet werden.',
      );
    } finally {
      setPreparing(false);
    }
  };

  const recognizeText = async () => {
    if (!IS_PUBLIC_APP || !file || file.kind !== 'image' || recognizing) return;
    if (!ai?.hasKey) {
      setRecognizeError({
        message:
          'Für die Text-Erkennung fehlt ein KI-Schlüssel. Du kannst das Foto trotzdem speichern und den Text später von Hand einfügen.',
        code: 'missing_key',
      });
      return;
    }
    if (quotaBlocked) {
      setRecognizeError({
        message:
          'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst das Foto trotzdem speichern und den Text von Hand einfügen.',
        code: 'quota_exhausted',
      });
      return;
    }
    setRecognizing(true);
    setRecognizeError(null);
    const task = () =>
      aiApi.extractPhotoText({ mime: file.mime, base64: file.dataBase64, fileName: file.name });
    try {
      const data = await (onRunAiAction ? onRunAiAction('extract', task) : task());
      if (data?.state) onAiState?.(data.state);
      const cleanText = String(data?.text || '').trim().slice(0, MAX_TEXT);
      if (!cleanText) {
        setRecognizeError({
          message:
            'Auf dem Foto wurde kein lesbarer Text erkannt. Du kannst das Foto trotzdem speichern und den Text von Hand einfügen.',
          code: 'empty_ai_result',
        });
        return;
      }
      setText(cleanText);
      setTextOrigin('ai');
    } catch (err) {
      if (err?.data?.state) onAiState?.(err.data.state);
      setRecognizeError({
        message:
          err?.message ||
          'Der Text konnte nicht erkannt werden. Bitte versuche es noch einmal oder füge den Text von Hand ein.',
        code: err?.code || 'error',
      });
    } finally {
      setRecognizing(false);
    }
  };

  const pickPdf = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    setFileError('');
    setError('');
    setPreparing(true);
    try {
      const prepared = await preparePdfForUpload(picked);
      applyPicked(prepared, 'pdf');
    } catch (err) {
      setFile(null);
      setFileError(err?.message || 'Die PDF-Datei konnte nicht gelesen werden.');
    } finally {
      setPreparing(false);
    }
  };

  const changeSubject = (value) => {
    setSubjectId(value);
    if (examId && !exams.some((exam) => exam.id === examId && (!value || exam.subjectId === value))) {
      setExamId('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy || preparing) return;
    setError('');
    if (!subjectId && !examId) {
      setError('Bitte wähle ein Fach oder eine Arbeit aus.');
      return;
    }
    const cleanTitle =
      title.trim() ||
      (file ? baseFromName(file.name) : '') ||
      (mode === 'text' ? 'Notiz' : mode === 'pdf' ? 'PDF' : 'Foto');

    if (mode === 'text') {
      if (!text.trim()) {
        setError('Bitte füge den Text ein.');
        return;
      }
      const cleanText = text.trim().slice(0, MAX_TEXT);
      if (IS_PUBLIC_APP) {
        const existing = findDuplicateMaterial(learning, cleanText);
        if (existing) {
          setDuplicate(existing);
          return;
        }
      }
      onCreated({
        title: cleanTitle,
        subjectId,
        examId: examId || null,
        kind: 'text',
        text: cleanText,
        textOrigin: 'manual',
        fileId: null,
        fileName: '',
        mime: '',
        size: 0,
      });
      return;
    }

    if (!file) {
      setError(mode === 'pdf' ? 'Bitte wähle zuerst eine PDF-Datei aus.' : 'Bitte wähle zuerst ein Foto aus.');
      return;
    }

    if (IS_PUBLIC_APP) {
      const existingFile = findDuplicateFileMaterial(learning, file.dataBase64 || '');
      if (existingFile) {
        setDuplicate(existingFile);
        return;
      }
      const previewText = mode === 'image' ? text.trim().slice(0, MAX_TEXT) : '';
      if (previewText) {
        const existingText = findDuplicateMaterial(learning, previewText);
        if (existingText) {
          setDuplicate(existingText);
          return;
        }
      }
    }

    setBusy(true);
    try {
      const data = await learnApi.uploadFile({
        name: file.name,
        mime: file.mime,
        dataBase64: file.dataBase64,
      });
      const recognizedText =
        IS_PUBLIC_APP && mode === 'image' ? text.trim().slice(0, MAX_TEXT) : '';
      onCreated({
        title: cleanTitle,
        subjectId,
        examId: examId || null,
        kind: file.kind,
        text: recognizedText,
        textOrigin: recognizedText ? (textOrigin === 'ai' ? 'ai' : 'manual') : 'none',
        fileChecksum: fileChecksumFor(file.dataBase64 || ''),
        fileId: data.file.fileId,
        fileName: data.file.name,
        mime: data.file.mime,
        size: data.file.size,
      });
    } catch (err) {
      setError(err?.message || 'Die Datei konnte nicht gespeichert werden.');
    } finally {
      setBusy(false);
    }
  };

  const fileNotice =
    imageUnavailable || pdfUnavailable
      ? IS_PUBLIC_APP
        ? 'Fotos und Texte bleiben in diesem Browser. Die KI liest Fotos direkt hier aus, wenn du in den Einstellungen einen Schlüssel eingetragen hast.'
        : STATIC_HOSTED
          ? 'Fotos und Texte bleiben in diesem Browser. Die KI liest Fotos direkt hier aus, wenn du in den Einstellungen einen Schlüssel eingetragen hast. PDFs gehen in der PC-App.'
          : 'Die KI ist gerade nicht erreichbar. Text einfügen geht trotzdem. Fotos, PDFs und KI brauchst du am PC.'
      : '';

  return (
    <Modal
      title="Material hinzufügen"
      subtitle={
        STATIC_HOSTED
          ? 'Foto oder Text – bleibt in diesem Browser.'
          : imageUnavailable || pdfUnavailable
            ? 'Text einfügen – bleibt in diesem Browser.'
            : 'Foto, PDF oder Text – bleibt auf diesem PC.'
      }
      onClose={onClose}
      size="lg"
    >
      <form className="form-stack" onSubmit={handleSubmit}>
        {fileNotice ? (
          <div className="learn-hint" role="note">
            <Info size={17} aria-hidden="true" />
            <div>
              <p>{fileNotice}</p>
            </div>
          </div>
        ) : null}
        <fieldset className="learn-picker">
          <legend>Art des Materials</legend>
          <div className="learn-type-options learn-type-options--3">
            <button
              type="button"
              className={`learn-choice${mode === 'image' ? ' is-active' : ''}`}
              aria-pressed={mode === 'image'}
              onClick={() => switchMode('image')}
              disabled={imageUnavailable}
              title={imageUnavailable ? 'Fotos sind gerade nicht verfügbar' : undefined}
            >
              <ImagePlus size={16} aria-hidden="true" />
              Foto
            </button>
            <button
              type="button"
              className={`learn-choice${mode === 'pdf' ? ' is-active' : ''}`}
              aria-pressed={mode === 'pdf'}
              onClick={() => switchMode('pdf')}
              disabled={pdfUnavailable}
              title={
                pdfUnavailable
                  ? IS_PUBLIC_APP
                    ? 'PDFs sind in dieser Version nicht verfügbar'
                    : pickText('PDFs nur in der PC-App', 'PDFs nur in der PC-App')
                  : undefined
              }
            >
              <FileText size={16} aria-hidden="true" />
              PDF
            </button>
            <button
              type="button"
              className={`learn-choice${mode === 'text' ? ' is-active' : ''}`}
              aria-pressed={mode === 'text'}
              onClick={() => switchMode('text')}
            >
              <NotebookPen size={16} aria-hidden="true" />
              Text
            </button>
          </div>
        </fieldset>

        {mode === 'image' ? (
          <div className="learn-upload">
            <p className="learn-upload__hint">
              {IS_PUBLIC_APP
                ? 'Foto aus der Galerie wählen oder direkt mit der Handykamera aufnehmen.'
                : STATIC_HOSTED
                  ? 'Foto aus der Galerie wählen oder direkt mit der Handykamera aufnehmen. Das Bild wird auf höchstens 1600 px verkleinert (JPEG) und bleibt in diesem Browser.'
                  : 'Foto aus der Galerie wählen oder direkt mit der Handykamera aufnehmen. Bilder werden vor dem Speichern auf höchstens 1600 px verkleinert (JPEG).'}
            </p>
            {IS_PUBLIC_APP ? (
              <p className="photo-privacy">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>{PHOTO_PRIVACY_NOTE}</span>
              </p>
            ) : null}
            <div className="learn-upload__buttons">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => imageRef.current?.click()}
                disabled={preparing || busy}
              >
                <ImagePlus size={16} aria-hidden="true" />
                Bild auswählen
              </button>
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => cameraRef.current?.click()}
                disabled={preparing || busy}
              >
                <Camera size={16} aria-hidden="true" />
                Foto aufnehmen
              </button>
            </div>
            <input
              ref={imageRef}
              className="learn-hidden-input"
              type="file"
              accept={IS_PUBLIC_APP ? PHOTO_ACCEPT : 'image/*'}
              onChange={pickImage}
              tabIndex={-1}
              aria-hidden="true"
            />
            <input
              ref={cameraRef}
              className="learn-hidden-input"
              type="file"
              accept={IS_PUBLIC_APP ? PHOTO_ACCEPT : 'image/*'}
              capture="environment"
              onChange={pickImage}
              tabIndex={-1}
              aria-hidden="true"
            />
            {preparing ? (
              <p className="learn-quiet">
                <RefreshCw size={14} className="learn-spin" aria-hidden="true" />{' '}
                {IS_PUBLIC_APP ? 'Foto wird vorbereitet …' : 'Bild wird verkleinert …'}
              </p>
            ) : null}
            {file && file.kind === 'image' ? (
              <div className="learn-upload-preview">
                <img src={file.previewUrl} alt="Vorschau des gewählten Fotos" />
                <div>
                  <strong>{file.name}</strong>
                  <small>
                    {IS_PUBLIC_APP
                      ? `Foto · ${formatFileSize(file.size)}`
                      : `${file.width} × ${file.height} px · ${formatFileSize(file.size)} (verkleinert)`}
                  </small>
                </div>
              </div>
            ) : null}
            {fileError ? (
              <p className="form-error" role="alert">
                {fileError}
              </p>
            ) : null}
            {IS_PUBLIC_APP && file && file.kind === 'image' ? (
              <div className="material-recognize">
                {aiReady ? (
                  <span className="ai-action-stack ai-action-stack--toolbar">
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={recognizeText}
                      disabled={recognizing || busy || preparing}
                    >
                      {recognizing ? (
                        <RefreshCw size={15} className="learn-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles size={15} aria-hidden="true" />
                      )}
                      {recognizing
                        ? 'Text wird erkannt …'
                        : text.trim()
                          ? 'Text neu erkennen'
                          : 'Text aus Foto erkennen'}
                    </button>
                    <AiCost quota={quota} />
                  </span>
                ) : !ai?.loading ? (
                  <p className="learn-quiet">
                    {!ai || ai.offline
                      ? 'Die KI ist gerade nicht erreichbar. Du kannst das Foto trotzdem speichern und den Text von Hand einfügen.'
                      : !ai.hasKey
                        ? 'Text-Erkennung braucht deinen KI-Schlüssel in den Einstellungen. Du kannst das Foto trotzdem speichern und den Text später von Hand einfügen.'
                        : quotaBlocked
                          ? 'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Du kannst das Foto trotzdem speichern und den Text von Hand einfügen.'
                          : 'Das Monatslimit für KI ist erreicht. Du kannst das Foto trotzdem speichern und den Text von Hand einfügen.'}
                  </p>
                ) : null}
                {recognizing ? (
                  <p className="learn-quiet" role="status">
                    <RefreshCw size={14} className="learn-spin" aria-hidden="true" /> Text wird aus
                    dem Foto gelesen …
                  </p>
                ) : null}
                {text.trim() && textOrigin === 'ai' && !recognizing ? (
                  <div className="material-recognize__preview" role="status">
                    <strong>
                      Erkannter Text ({text.trim().length.toLocaleString('de-DE')} Zeichen)
                    </strong>
                    <p>{textPreview(text, 240)}</p>
                    <small>
                      Wird mit dem Material gespeichert. Den ganzen Text kannst du danach prüfen
                      und ändern.
                    </small>
                  </div>
                ) : null}
                {recognizeError ? (
                  <div className="photo-ai-error" role="alert">
                    <Info size={16} aria-hidden="true" />
                    <div>
                      <p>{recognizeError.message}</p>
                      {['missing_key', 'invalid_key'].includes(recognizeError.code) &&
                      onNavigate ? (
                        <button
                          type="button"
                          className="btn btn--soft btn--sm"
                          onClick={() => {
                            onClose();
                            onNavigate('settings');
                          }}
                        >
                          Zu den KI-Einstellungen
                        </button>
                      ) : null}
                      {recognizeError.code === 'quota_exhausted' && onNavigate ? (
                        <button
                          type="button"
                          className="btn btn--soft btn--sm"
                          onClick={() => {
                            onClose();
                            onNavigate('plans');
                          }}
                        >
                          Dayclear Pro ansehen
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === 'pdf' ? (
          <div className="learn-upload">
            <p className="learn-upload__hint">
              PDF-Arbeitsblätter oder Skripte bis 10 MB. Die Datei bleibt auf diesem PC.
            </p>
            <div className="learn-upload__buttons">
              <button
                type="button"
                className="btn btn--soft btn--sm"
                onClick={() => pdfRef.current?.click()}
                disabled={preparing || busy}
              >
                <FileText size={16} aria-hidden="true" />
                PDF auswählen
              </button>
            </div>
            <input
              ref={pdfRef}
              className="learn-hidden-input"
              type="file"
              accept="application/pdf,.pdf"
              onChange={pickPdf}
              tabIndex={-1}
              aria-hidden="true"
            />
            {preparing ? (
              <p className="learn-quiet">
                <RefreshCw size={14} className="learn-spin" aria-hidden="true" /> PDF wird gelesen …
              </p>
            ) : null}
            {file && file.kind === 'pdf' ? (
              <div className="learn-upload-preview learn-upload-preview--file">
                <span className="learn-material__preview tone-amber" aria-hidden="true">
                  <FileText size={26} />
                </span>
                <div>
                  <strong>{file.name}</strong>
                  <small>{formatFileSize(file.size)}</small>
                </div>
              </div>
            ) : null}
            {fileError ? (
              <p className="form-error" role="alert">
                {fileError}
              </p>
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
              file ? 'Wird aus dem Dateinamen übernommen, wenn leer' : 'z. B. Merkblatt Ableitungen'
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
          {IS_PUBLIC_APP
            ? 'Fotos und Texte bleiben in diesem Browser. Die KI arbeitet direkt hier, wenn ein Schlüssel eingetragen ist.'
            : STATIC_HOSTED
              ? 'Fotos und Texte bleiben in diesem Browser. Die KI arbeitet direkt hier, wenn ein Schlüssel eingetragen ist. Große PDFs gehen in der PC-App.'
              : imageUnavailable || pdfUnavailable
                ? 'Texte bleiben in diesem Browser. Fotos, PDFs und KI gibt es in der PC-App.'
                : 'Dateien werden nur auf diesem PC gespeichert. Texte kannst du danach mit KI auslesen oder von Hand einfügen.'}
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
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy || preparing}>
            {busy ? 'Wird gespeichert …' : 'Material speichern'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MaterialDetailModal({
  material,
  state,
  learning,
  mutate,
  onSaved,
  onOpenExisting,
  onClose,
  ai,
  onAiState,
  requestConfirm,
  autoExtract = false,
  quota = null,
  onRunAiAction,
  onNavigate,
}) {
  const isFile = material.kind !== 'text' && Boolean(material.fileId);
  const exams = getAllExams(state);
  const [title, setTitle] = useState(material.title);
  const [subjectId, setSubjectId] = useState(material.subjectId || '');
  const [examId, setExamId] = useState(material.examId || '');
  const [text, setText] = useState(material.text || '');
  const [origin, setOrigin] = useState(material.textOrigin || 'none');
  const [dirty, setDirty] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState('');
  const [extractError, setExtractError] = useState('');
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState(null);
  const startedRef = useRef(false);

  const examOptions = exams.filter(
    (exam) =>
      !subjectId ||
      exam.subjectId === subjectId ||
      exam.id === (material.examId || '') ||
      (exam.refId && exam.refId === (material.examId || '')),
  );
  const quotaBlocked = Boolean(quota && quota.remaining <= 0);
  const canExtract = isFile && ai.hasKey && !ai.limitReached && !ai.offline && !quotaBlocked;

  const startExtract = async () => {
    if (extracting) return;
    if (quotaBlocked) {
      setExtractError(
        'Alle KI-Aktionen für diesen Monat sind aufgebraucht. Füge den Text von Hand ein oder öffne „Dayclear Pro“ für die Pläne.',
      );
      return;
    }
    setExtracting(true);
    setExtractError('');
    setExtractNote('');
    try {
      const extract = () =>
        learnApi.extractText({
          fileId: material.fileId,
          name: material.fileName || material.title,
        });
      const data = await (onRunAiAction ? onRunAiAction('extract', extract) : extract());
      if (data.state) onAiState(data.state);
      setText(data.text || '');
      setOrigin('ai');
      setDirty(true);
      setExtractNote(`Text geholt. ${costLine(data.estimate)}. Prüfe ihn am Original und speichere.`);
    } catch (err) {
      if (err?.data?.state) onAiState(err.data.state);
      setExtractError(err?.message || 'Der Text konnte nicht geholt werden.');
    } finally {
      setExtracting(false);
    }
  };

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (autoExtract && canExtract) startExtract();
    // Run once when the dialog opens; later AI changes only update the hint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const requestClose = () => {
    if (!dirty) {
      onClose();
      return;
    }
    requestConfirm({
      title: 'Änderungen verwerfen?',
      message: 'Die Änderungen an diesem Material werden nicht gespeichert.',
      confirmLabel: 'Verwerfen',
      onConfirm: onClose,
    });
  };

  const changeSubject = (value) => {
    setSubjectId(value);
    setDirty(true);
    setError('');
    if (examId && !exams.some((exam) => exam.id === examId && (!value || exam.subjectId === value))) {
      setExamId('');
    }
  };

  const handleSave = (event) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Bitte gib einen Titel für das Material ein.');
      return;
    }
    if (!subjectId && !examId) {
      setError('Bitte wähle ein Fach oder eine Arbeit aus.');
      return;
    }
    if (material.kind === 'text' && !text.trim()) {
      setError('Der Text ist leer. Bitte füge einen Text ein oder lösche das Material.');
      return;
    }
    if (IS_PUBLIC_APP && text.trim()) {
      const existing = findDuplicateMaterial(learning, text.trim(), material.id);
      if (existing) {
        setDuplicate(existing);
        setError('');
        return;
      }
    }
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          materials: current.materials.map((entry) =>
            entry.id === material.id
              ? {
                  ...entry,
                  title: cleanTitle,
                  subjectId,
                  examId: examId || null,
                  text: text.trim(),
                  textOrigin: text.trim() ? (origin === 'ai' ? 'ai' : 'manual') : 'none',
                  updatedAt: now,
                }
              : entry,
          ),
        },
      };
    });
    onSaved('Material gespeichert.');
  };

  return (
    <Modal
      title="Material bearbeiten"
      subtitle={`${materialKindLabel(material.kind)}${material.fileName ? ` · ${material.fileName}` : ''}${
        material.size ? ` · ${formatFileSize(material.size)}` : ''
      }`}
      onClose={requestClose}
      size="lg"
    >
      <form className="form-stack" onSubmit={handleSave}>
        {isFile && material.kind === 'image' ? (
          <div className="learn-detail-preview">
            <img src={learnFileUrl(material.fileId)} alt={`Vorschau: ${material.title}`} />
          </div>
        ) : null}

        {isFile && material.kind === 'pdf' ? (
          <div className="learn-pdf-preview">
            <span className="icon-tile tone-amber" aria-hidden="true">
              <FileText size={19} />
            </span>
            <div className="learn-pdf-preview__text">
              <strong>PDF-Datei</strong>
              <small>{material.fileName || material.title}</small>
            </div>
            <a
              className="btn btn--soft btn--sm"
              href={learnFileUrl(material.fileId)}
              target="_blank"
              rel={IS_PUBLIC_APP ? 'noopener noreferrer' : 'noreferrer'}
            >
              PDF öffnen
            </a>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="learn-detail-title">Titel</label>
          <input
            id="learn-detail-title"
            type="text"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setDirty(true);
              setError('');
            }}
            maxLength={80}
            autoComplete="off"
          />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="learn-detail-subject">Fach</label>
            <select
              id="learn-detail-subject"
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
            <label htmlFor="learn-detail-exam">Arbeit (optional)</label>
            <select
              id="learn-detail-exam"
              value={examId}
              onChange={(event) => {
                setExamId(event.target.value);
                setDirty(true);
              }}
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

        <div className="learn-text-block">
          <div className="learn-text-block__head">
            <label htmlFor="learn-detail-text">
              {material.kind === 'text' ? 'Text' : 'Text aus dem Material'}
            </label>
            <span className="learn-count">
              {text.length.toLocaleString('de-DE')} / {MAX_TEXT.toLocaleString('de-DE')} Zeichen
            </span>
          </div>

          {isFile ? (
            <div className="learn-extract-row">
              {canExtract ? (
                <>
                  <span className="ai-action-stack">
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={startExtract}
                      disabled={extracting}
                    >
                      {extracting ? (
                        <RefreshCw size={15} className="learn-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles size={15} aria-hidden="true" />
                      )}
                      {extracting
                        ? 'Text wird geholt …'
                        : text.trim()
                          ? 'Text neu mit KI holen'
                          : 'Text mit KI holen'}
                    </button>
                    <AiCost quota={quota} />
                  </span>
                  <span className="learn-quiet">
                    {!IS_PUBLIC_APP && ai.providerName ? `Mit ${ai.providerName}. ` : ''}
                    Der Text wird aus dem {material.kind === 'pdf' ? 'PDF' : 'Foto'} gelesen.
                  </span>
                </>
              ) : (
                <span className="learn-quiet">
                  {ai.offline
                    ? pickText(
                        'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Du kannst den Text unten von Hand einfügen.',
                        'Die KI ist gerade nicht erreichbar. Du kannst den Text später von Hand einfügen.',
                      )
                    : !ai.hasKey
                      ? pickText(
                          'Ohne KI-Schlüssel: Füge den Text unten von Hand ein. Den Schlüssel trägst du in den Einstellungen ein.',
                          'Ohne KI-Schlüssel: Füge den Text unten von Hand ein.',
                        )
                      : quotaBlocked
                        ? (
                            <>
                              Alle KI-Aktionen für diesen Monat sind aufgebraucht. Füge den Text von
                              Hand ein.{' '}
                              <button
                                type="button"
                                className="text-link"
                                onClick={() => {
                                  onClose();
                                  onNavigate?.('plans');
                                }}
                              >
                                Dayclear Pro ansehen
                              </button>
                            </>
                          )
                        : 'Das Monatslimit ist erreicht: Füge den Text von Hand ein oder erhöhe das Limit in den Einstellungen.'}
                </span>
              )}
            </div>
          ) : null}

          {extractNote ? (
            <p className="learn-extract-note" role="status">
              {extractNote}
            </p>
          ) : null}
          {extractError ? (
            <p className="form-error" role="alert">
              {extractError}
            </p>
          ) : null}

          <textarea
            id="learn-detail-text"
            rows={9}
            value={text}
            onChange={(event) => {
              const value = event.target.value;
              setText(value);
              setDirty(true);
              setError('');
              setDuplicate(null);
              if (!value.trim()) setOrigin('none');
              else if (origin === 'none') setOrigin('manual');
            }}
            placeholder={
              isFile
                ? pickText(
                    'Hier erscheint der Text aus dem Foto. Du kannst ihn auch von Hand einfügen oder korrigieren.',
                    'Hier erscheint der Text aus dem Foto oder PDF. Du kannst ihn auch von Hand einfügen oder korrigieren.',
                  )
                : 'Text oder Notizen zu diesem Material'
            }
            maxLength={MAX_TEXT}
          />

          {isFile || origin === 'ai' ? (
            <p className="learn-disclaimer-inline">
              <TriangleAlert size={14} aria-hidden="true" />
              KI-Text kann Fehler enthalten, besonders bei Handschrift. Bitte mit dem Original
              abgleichen.
            </p>
          ) : null}
        </div>

        {duplicate ? (
          <div className="learn-reuse-offer" role="alert">
            <Info size={17} aria-hidden="true" />
            <div className="learn-reuse-offer__body">
              <p>
                Dieser Inhalt ist schon gespeichert als „{duplicate.title}“. Es wird keine zweite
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
          <button type="button" className="btn btn--ghost" onClick={requestClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary">
            Speichern
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MaterialCard({ material, subject, exam, ai, onOpen, onDelete, quota = null }) {
  const hasText = Boolean(material.text.trim());
  const originLabel =
    material.textOrigin === 'ai'
      ? 'Text per KI geholt'
      : material.textOrigin === 'manual'
        ? 'Text eingefügt'
        : '';
  const action = (() => {
    if (material.kind === 'text') {
      return { label: 'Text bearbeiten', autoExtract: false, icon: Pencil };
    }
    if (hasText) {
      return { label: 'Text prüfen', autoExtract: false, icon: Pencil };
    }
    if (ai.hasKey && !ai.limitReached && !ai.offline && !(quota && quota.remaining <= 0)) {
      return { label: 'Text mit KI holen', autoExtract: true, icon: Sparkles };
    }
    return { label: 'Text einfügen', autoExtract: false, icon: Pencil };
  })();
  const ActionIcon = action.icon;

  return (
    <article className="learn-material glass">
      <button
        type="button"
        className={`learn-material__preview${material.kind === 'pdf' ? ' tone-amber' : material.kind === 'text' ? ' tone-teal' : ''}`}
        onClick={() => onOpen(false)}
        aria-label={`Material „${material.title}“ öffnen`}
      >
        {material.kind === 'image' && material.fileId ? (
          <img src={learnFileUrl(material.fileId)} alt="" loading="lazy" />
        ) : material.kind === 'pdf' ? (
          <FileText size={26} aria-hidden="true" />
        ) : (
          <NotebookPen size={26} aria-hidden="true" />
        )}
      </button>

      <div className="learn-material__body">
        <div className="learn-material__top">
          <button
            type="button"
            className="learn-material__title"
            onClick={() => onOpen(false)}
            title="Material öffnen"
          >
            {material.title}
          </button>
          <div className="learn-material__icons">
            <button
              type="button"
              className="icon-btn icon-btn--soft"
              onClick={() => onOpen(false)}
              aria-label={`Material „${material.title}“ bearbeiten`}
              title="Material bearbeiten"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--quiet"
              onClick={() => onDelete(material)}
              aria-label={`Material „${material.title}“ löschen`}
              title="Material löschen"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        <div className="learn-material__meta">
          <span className="learn-pill">{materialKindLabel(material.kind)}</span>
          <SubjectBadge subject={subject} />
          {exam ? <span className="learn-material__exam">{examDisplayTitle(exam)}</span> : null}
        </div>

        {hasText ? (
          <>
            <p className="learn-material__excerpt">{textPreview(material.text, 170)}</p>
            <p className="learn-material__origin">
              {originLabel ? `${originLabel} · ` : ''}
              {material.text.trim().length.toLocaleString('de-DE')} Zeichen
            </p>
          </>
        ) : (
          <p className="learn-material__status">Noch kein Text. Ohne Text kann das Material nicht in Lernzettel einfließen.</p>
        )}

        <div className="learn-material__actions">
          <span className="ai-action-stack">
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onOpen(action.autoExtract)}
            >
              <ActionIcon size={15} aria-hidden="true" />
              {action.label}
            </button>
            {action.autoExtract ? <AiCost quota={quota} /> : null}
          </span>
        </div>
      </div>
    </article>
  );
}

export default function LearnMaterials({
  state,
  learning,
  mutate,
  requestConfirm,
  ai,
  onAiState,
  onNavigate,
  onOpenTab,
  openAddRequest = 0,
  onAddRequestHandled,
  quota = null,
  onRunAiAction,
  renderPublicMaterialModal,
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [filter, setFilter] = useState('all');
  const [feedback, setFeedback] = useState('');
  // Online photos work without a server (stored in this browser); PDFs stay PC-only.
  const imageUnavailable = !STATIC_HOSTED && ai.offline;
  const pdfUnavailable = STATIC_HOSTED || ai.offline;

  useEffect(() => {
    if (!openAddRequest) return;
    setAddOpen(true);
    if (onAddRequestHandled) onAddRequestHandled();
    // A new request from the learn overview opens the add dialog once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAddRequest]);

  const exams = getAllExams(state);
  const examLookup = new Map();
  for (const exam of exams) {
    examLookup.set(exam.id, exam);
    if (exam.refId) examLookup.set(exam.refId, exam);
  }
  const subjectLookup = new Map(learning.subjects.map((subject) => [subject.id, subject]));

  const materials = [...learning.materials].sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
  );
  const orphanMaterials = materials.filter((material) => !subjectLookup.has(material.subjectId));
  const visible = materials.filter((material) => {
    if (filter === 'all') return true;
    if (filter === 'none') return !subjectLookup.has(material.subjectId);
    return material.subjectId === filter;
  });

  const groups = [];
  for (const subject of learning.subjects) {
    if (filter !== 'all' && filter !== subject.id) continue;
    const items = visible.filter((material) => material.subjectId === subject.id);
    if (items.length) groups.push({ key: subject.id, subject, items });
  }
  const orphanVisible = visible.filter((material) => !subjectLookup.has(material.subjectId));
  if (orphanVisible.length) {
    groups.push({ key: 'none', subject: null, items: orphanVisible });
  }

  const withoutText = materials.filter((material) => !material.text.trim()).length;
  const detailMaterial = detail ? learning.materials.find((material) => material.id === detail.id) : null;

  const openExistingMaterial = (materialId) => {
    setAddOpen(false);
    setDetail({ id: materialId, autoExtract: false });
    setFeedback('Vorhandenes Material geöffnet.');
  };

  const addMaterial = (input) => {
    const existing = IS_PUBLIC_APP
      ? findDuplicateMaterial(learning, input.text || '')
      : null;
    if (existing) {
      openExistingMaterial(existing.id);
      return;
    }
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const record = {
        id: learnId('material'),
        ...input,
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      };
      return { learning: { ...current, materials: [record, ...current.materials] } };
    });
    setAddOpen(false);
    setFeedback('Material hinzugefügt.');
  };

  const addMaterials = (inputs) => {
    const list = Array.isArray(inputs) ? inputs.filter(Boolean) : [];
    if (!list.length) return;
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      const records = list.map((input) => ({
        id: learnId('material'),
        ...input,
        createdAt: now,
        updatedAt: now,
        source: 'local',
        externalId: null,
      }));
      return { learning: { ...current, materials: [...records, ...current.materials] } };
    });
    setAddOpen(false);
    setFeedback(list.length === 1 ? 'Material hinzugefügt.' : `${list.length} Materialien hinzugefügt.`);
  };

  const removeMaterial = (material) => {
    if (material.fileId) {
      learnApi.deleteFile(material.fileId).catch(() => {});
    }
    const now = nowIso();
    mutate((previous) => {
      const current = normalizeLearning(previous.learning);
      return {
        learning: {
          ...current,
          materials: current.materials.filter((entry) => entry.id !== material.id),
          cards: current.cards.map((card) =>
            (card.materialIds || []).includes(material.id)
              ? {
                  ...card,
                  materialIds: card.materialIds.filter((id) => id !== material.id),
                  updatedAt: now,
                }
              : card,
          ),
        },
      };
    });
    if (detail?.id === material.id) setDetail(null);
    setFeedback('Material gelöscht.');
  };

  const requestDelete = (material) => {
    requestConfirm({
      title: 'Material löschen?',
      message: `„${material.title}“ wird gelöscht${
        material.fileId
          ? STATIC_HOSTED
            ? ' und das Foto aus diesem Browser entfernt'
            : ' und die Datei von diesem PC entfernt'
          : ''
      }. Lernzettel behalten ihre Quellenangaben als Text.`,
      confirmLabel: 'Material löschen',
      onConfirm: () => removeMaterial(material),
    });
  };

  const lead = materials.length
    ? `${materials.length} ${materials.length === 1 ? 'Material' : 'Materialien'}${
        withoutText ? ` · ${withoutText} ohne Text` : ''
      }`
    : 'Noch keine Materialien.';

  if (learning.subjects.length === 0 && exams.length === 0) {
    return (
      <div className="learn-panel">
        <div className="glass panel-pad">
          <EmptyState
            icon={FolderOpen}
            tone="blue"
            title="Erst Fächer anlegen"
            text="Materialien hängen an einem Fach oder an einer Arbeit. Lege zuerst dein erstes Fach an."
          >
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => onOpenTab('subjects')}
            >
              <Plus size={16} aria-hidden="true" />
              Zu den Fächern
            </button>
          </EmptyState>
        </div>
      </div>
    );
  }

  return (
    <div className="learn-panel">
      <div className="view-toolbar">
        <p className="view-toolbar__lead">{lead}</p>
        <button type="button" className="btn btn--primary" onClick={() => setAddOpen(true)}>
          <Plus size={18} aria-hidden="true" />
          Material hinzufügen
        </button>
      </div>

      {materials.length > 0 &&
      !ai.loading &&
      (!ai.hasKey || ai.limitReached || ai.offline || (quota && quota.remaining <= 0)) ? (
        <div className="learn-hint" role="note">
          <Info size={17} aria-hidden="true" />
          <div>
            {ai.offline ? (
              <p>
                {pickText(
                  'Die KI-Einstellungen konnten in diesem Browser nicht geladen werden. Materialien und Texte funktionieren weiter. Lade die Seite neu, um die KI wieder zu verbinden.',
                  'Die KI ist gerade nicht erreichbar. Texte kannst du trotzdem von Hand einfügen; starte Tagesklar am PC neu.',
                )}
              </p>
            ) : !ai.hasKey ? (
              <p>
                {pickText(
                  'Für die KI fehlt ein KI-Schlüssel. Du kannst Materialien anlegen und den Text von Hand einfügen. Mit Schlüssel in den Einstellungen liest die KI Fotos aus und baut Lernzettel und Karten.',
                  'Für „Text mit KI holen“ fehlt ein KI-Schlüssel. Du kannst Materialien trotzdem anlegen und den Text von Hand einfügen.',
                )}{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  KI in den Einstellungen einrichten
                </button>
              </p>
            ) : quota && quota.remaining <= 0 ? (
              <p>
                Alle KI-Aktionen für diesen Monat sind aufgebraucht. Text kannst du weiterhin von
                Hand einfügen; gespeicherte Materialien bleiben nutzbar.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('plans')}>
                  Dayclear Pro ansehen
                </button>
              </p>
            ) : (
              <p>
                Das Monatslimit für KI ist erreicht. Text kannst du weiterhin von Hand einfügen;
                für die KI-Extraktion erhöhe das Limit in den Einstellungen.{' '}
                <button type="button" className="text-link" onClick={() => onNavigate('settings')}>
                  Zu den KI-Einstellungen
                </button>
              </p>
            )}
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p className="learn-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      {materials.length === 0 ? (
        <div className="glass panel-pad">
          <EmptyState
            icon={FolderOpen}
            tone="blue"
            title="Noch keine Materialien"
            text={
              IS_PUBLIC_APP
                ? 'Füge den Text deiner Unterlagen ein oder nimm ein Foto auf – beides bleibt in diesem Browser. Mit deinem KI-Schlüssel in den Einstellungen baut die KI daraus Lernzettel und Karten.'
                : STATIC_HOSTED
                  ? 'Füge den Text deiner Unterlagen ein oder nimm ein Foto auf – beides bleibt in diesem Browser. Mit deinem KI-Schlüssel in den Einstellungen baut die KI daraus Lernzettel und Karten. Große PDFs gehen in der PC-App.'
                  : imageUnavailable || pdfUnavailable
                    ? 'Die KI ist gerade nicht erreichbar. Text einfügen geht trotzdem. Fotos, PDFs und KI brauchst du am PC.'
                    : 'Füge Fotos, PDFs oder Texte hinzu – pro Fach oder pro Arbeit. Bilder werden vor dem Speichern verkleinert und bleiben nur auf diesem PC.'
            }
          >
            <button type="button" className="btn btn--soft btn--sm" onClick={() => setAddOpen(true)}>
              <Plus size={16} aria-hidden="true" />
              Erstes Material hinzufügen
            </button>
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="learn-filter-row">
            <div className="learn-filter">
              <label htmlFor="learn-material-filter">Fach</label>
              <select
                id="learn-material-filter"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="all">Alle Fächer</option>
                {learning.subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
                {orphanMaterials.length > 0 ? <option value="none">Ohne Fach</option> : null}
              </select>
            </div>
          </div>

          {groups.length === 0 ? (
            <div className="glass panel-pad">
              <EmptyState
                icon={FolderOpen}
                tone="blue"
                title="Keine Materialien in dieser Auswahl"
                text="Wähle ein anderes Fach oder zeige wieder alle Materialien an."
              >
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={() => setFilter('all')}
                >
                  Alle anzeigen
                </button>
              </EmptyState>
            </div>
          ) : (
            <div className="learn-material-groups">
              {groups.map((group) => (
                <section key={group.key} className="learn-material-group" aria-label={group.subject?.name || 'Ohne Fach'}>
                  <h3 className="learn-group-title">
                    {group.subject ? (
                      <>
                        <SubjectBadge subject={group.subject} />
                        <span className="learn-group-title__count">
                          {group.items.length} {group.items.length === 1 ? 'Material' : 'Materialien'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="learn-pill">Ohne Fach</span>
                        <span className="learn-group-title__count">
                          {group.items.length} {group.items.length === 1 ? 'Material' : 'Materialien'}
                        </span>
                      </>
                    )}
                  </h3>
                  <div className="learn-materials-grid">
                    {group.items.map((material) => {
                      const exam = material.examId ? examLookup.get(material.examId) || null : null;
                      return (
                        <MaterialCard
                          key={material.id}
                          material={material}
                          subject={subjectLookup.get(material.subjectId) || null}
                          exam={exam}
                          ai={ai}
                          quota={quota}
                          onOpen={(autoExtract) => setDetail({ id: material.id, autoExtract })}
                          onDelete={requestDelete}
                        />
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {addOpen ? (
        IS_PUBLIC_APP && renderPublicMaterialModal ? (
          renderPublicMaterialModal({
            state,
            learning,
            ai,
            quota,
            onRunAiAction,
            onAiState,
            onNavigate,
            onCreatedMany: addMaterials,
            onOpenExisting: openExistingMaterial,
            onClose: () => setAddOpen(false),
          })
        ) : (
          <MaterialAddModal
            state={state}
            learning={learning}
            imageUnavailable={imageUnavailable}
            pdfUnavailable={pdfUnavailable}
            onCreated={addMaterial}
            onOpenExisting={openExistingMaterial}
            onClose={() => setAddOpen(false)}
            ai={ai}
            quota={quota}
            onRunAiAction={onRunAiAction}
            onAiState={onAiState}
            onNavigate={onNavigate}
          />
        )
      ) : null}

      {detail && detailMaterial ? (
        <MaterialDetailModal
          key={`${detailMaterial.id}-${detail.autoExtract ? 'auto' : 'manual'}`}
          material={detailMaterial}
          state={state}
          learning={learning}
          mutate={mutate}
          ai={ai}
          onAiState={onAiState}
          requestConfirm={requestConfirm}
          autoExtract={detail.autoExtract}
          quota={quota}
          onRunAiAction={onRunAiAction}
          onNavigate={onNavigate}
          onSaved={(message) => {
            setDetail(null);
            setFeedback(message);
          }}
          onOpenExisting={openExistingMaterial}
          onClose={() => setDetail(null)}
        />
      ) : null}
    </div>
  );
}
