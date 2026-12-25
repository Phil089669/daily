import './css/lazy.css';
import { useEffect, useState } from 'react';
import { ImagePlus, Info, NotebookPen } from 'lucide-react';
import Modal from '../../src/components/Modal.jsx';
import { learnApi } from '../../src/lib/learnApi.js';
import { cleanAndNotify } from '../../src/lib/cleanInput.js';
import {
  fileChecksumFor,
  findDuplicateFileMaterial,
  findDuplicateMaterial,
} from '../../src/lib/library.js';
import { getAllExams } from '../../src/lib/learning.js';
import { PHOTO_PRIVACY_NOTE } from '../../src/lib/photoImport.js';
import {
  baseNameFromFile,
  materialPageTitle,
  quotaShortageMessage,
} from '../../src/lib/fileIntake.js';
import { PhotoAiNotice } from './photoUi.jsx';
import { PublicIntakePicker, usePublicIntake } from './PublicFilePicker.jsx';
import { selectedProposalTitles } from './topicImport.js';
import { MATERIAL_PRACTICE_AI_COST } from './materialPractice.js';
import { useMaterialRecognition } from './material/useMaterialRecognition.js';
import MaterialRecognitionSection from './material/MaterialRecognitionSection.jsx';
import MaterialTopicSection from './material/MaterialTopicSection.jsx';
import MaterialFields from './material/MaterialFields.jsx';
import { useMaterialTopics } from './material/useMaterialTopics.js';
import {
  MAX_TEXT,
  discardedPageCount,
  recognizedChars,
  recognizedTextOf,
} from './material/texts.js';

/**
 * Public-only "Material hinzufügen" dialog. Photos (JPG, PNG, WebP, HEIC) and
 * PDFs (also several at once, also by drag and drop) are converted to JPEG
 * pages on the device, can be read by the AI once per file or locally in the
 * browser, and are saved locally together with the previewed text. A
 * multi-page PDF becomes one image material per page; each page can be edited,
 * kept or discarded before saving.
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
  mutate,
  onPracticeStatus,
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
  const [recognizingMode, setRecognizingMode] = useState('');
  const [readProgress, setReadProgress] = useState(null);
  const [aiError, setAiError] = useState(null);
  const [localError, setLocalError] = useState(null);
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

  const {
    localOcrStarted,
    localNetwork,
    recognizeAll,
    recognizeLocalAll,
    updateRecognizedText,
    setPageIncluded,
  } = useMaterialRecognition({
    readyFiles,
    texts,
    setTexts,
    hasKey,
    quotaBlocked,
    quota,
    intakePreparing: intake.preparing,
    recognizing,
    setRecognizing,
    setRecognizingMode,
    setReadProgress,
    setAiError,
    setLocalError,
    onRunAiAction,
    onAiState,
  });

  const canRecognize =
    aiReady &&
    !shortfall &&
    pendingCount > 0 &&
    !intake.preparing &&
    !recognizing &&
    !busy;
  const canRecognizeLocal =
    pendingCount > 0 &&
    !intake.preparing &&
    !recognizing &&
    !busy &&
    localNetwork.ok;
  const sourceText =
    mode === 'text'
      ? text.trim()
      : doneFiles
          .map((file) => recognizedTextOf(texts[file.id]))
          .filter(Boolean)
          .join('\n\n')
          .trim();
  const hasSourceText = Boolean(sourceText);
  const selectedSubject = learning.subjects.find((subject) => subject.id === subjectId) || null;
  const {
    topicProposal,
    setTopicProposal,
    topicBusy,
    topicError,
    setTopicError,
    topicNotice,
    setTopicNotice,
    autoPractice,
    setAutoPractice,
    suggestTopics,
    runPracticeForRecords,
  } = useMaterialTopics({
    mode,
    subjectId,
    sourceText,
    aiReady,
    hasKey,
    quotaBlocked,
    selectedSubject,
    learning,
    exams,
    onRunAiAction,
    onAiState,
    onPracticeStatus,
    mutate,
  });
  const selectedTopics = topicProposal ? selectedProposalTitles(topicProposal.items) : [];
  const remainingActions =
    quota && Number.isFinite(quota.remaining) ? quota.remaining : null;
  const canAutoPractice = Boolean(
    aiReady &&
      selectedTopics.length > 0 &&
      (remainingActions === null || remainingActions >= MATERIAL_PRACTICE_AI_COST),
  );
  const autoPracticeOn = Boolean(topicProposal && autoPractice && canAutoPractice);
  const autoPracticeSubmit = autoPracticeOn;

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

  const handleUpdateText = (fileId, pageIndex, value) => {
    updateRecognizedText(fileId, pageIndex, value);
    setError('');
    setDuplicate(null);
  };

  const handleSetPageIncluded = (fileId, pageIndex, included) => {
    setPageIncluded(fileId, pageIndex, included);
    setError('');
    setDuplicate(null);
  };

  const pageDiscarded = (file, pageIndex) => {
    const textState = texts[file.id];
    return textState?.status === 'done' && textState.pageTexts[pageIndex]?.included === false;
  };

  const submitFiles = async () => {
    const practiceTopics = autoPracticeOn ? selectedTopics.slice() : [];
    const files = readyFiles;
    if (!files.length) {
      setError('Bitte wähle zuerst ein Foto oder PDF aus.');
      return;
    }
    const seenPages = new Set();
    let pagesToSave = 0;
    for (const file of files) {
      for (let pageIndex = 0; pageIndex < file.pages.length; pageIndex += 1) {
        if (pageDiscarded(file, pageIndex)) continue;
        pagesToSave += 1;
        const page = file.pages[pageIndex];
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
          if (pageText.included === false) continue;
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
    if (pagesToSave === 0) {
      setError('Bitte übernimm mindestens eine Seite oder wähle eine andere Datei.');
      return;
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
          if (pageDiscarded(file, pageIndex)) continue;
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
            textOrigin: pageText ? (textState?.source === 'ai' ? 'ai' : 'manual') : 'none',
            fileChecksum: fileChecksumFor(page.dataBase64),
            fileId: data.file.fileId,
            fileName: data.file.name,
            mime: data.file.mime,
            size: data.file.size,
          });
        }
      }
      const savedRecords = await onCreatedMany(records);
      if (practiceTopics.length) {
        void runPracticeForRecords(savedRecords, practiceTopics);
      }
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
      const savedRecords = await onCreatedMany([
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
      if (autoPracticeOn && selectedTopics.length) {
        void runPracticeForRecords(savedRecords, selectedTopics.slice());
      }
      return;
    }
    await submitFiles();
  };

  const fileNotes = {};
  readyFiles.forEach((file) => {
    const result = texts[file.id];
    if (!result) return;
    if (result.status === 'done') {
      const chars = recognizedChars(result);
      const emptyPages = result.pageTexts.filter(
        (entry) => entry.included !== false && entry.empty,
      ).length;
      const discarded = discardedPageCount(result);
      const parts = [`Text erkannt: ${chars.toLocaleString('de-DE')} Zeichen`];
      if (emptyPages) {
        parts.push(`${emptyPages} ${emptyPages === 1 ? 'Seite' : 'Seiten'} ohne Text`);
      }
      if (discarded) {
        parts.push(`${discarded} ${discarded === 1 ? 'Seite' : 'Seiten'} verworfen`);
      }
      fileNotes[file.id] = { tone: 'ok', text: `${parts.join(', ')}.` };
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
    if (readProgress.mode === 'local') {
      return `${prefix}${readProgress.text || 'Text wird lokal erkannt …'} „${readProgress.fileName}“`;
    }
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
  const localRecognizeLabel = recognizing && recognizingMode === 'local'
    ? 'Text wird lokal erkannt …'
    : singlePending && doneFiles.length === 0
      ? singlePending.pdf
        ? 'Text lokal aus PDF erkennen'
        : 'Text lokal aus Foto erkennen'
      : singlePending
        ? 'Noch 1 Datei lokal erkennen'
        : doneFiles.length === 0
          ? `Text lokal aus ${pendingCount} Dateien erkennen`
          : `Noch ${pendingCount} Dateien lokal erkennen`;

  const subtitle = 'Foto, PDF oder Text – bleibt in diesem Browser.';

  return (
    <Modal title="Material hinzufügen" subtitle={subtitle} onClose={onClose} size="lg">
      <form className="form-stack" onSubmit={handleSubmit}>
        <p className="dc-material-key-note" data-material-ai-note>
          <Info size={15} aria-hidden="true" />
          <span>
            {mode === 'files'
              ? 'Text aus Foto/PDF erkennen: lokal auf diesem Gerät kostenlos und ohne Schlüssel; mit KI-Schlüssel kostet die KI-Erkennung 1 Aktion pro Datei. Speichern kostet keine Aktion.'
              : 'Speichern und Text einfügen kosten keine Aktion. KI-Vorschläge, Karten und Quiz kosten je 1 Aktion und brauchen einen KI-Schlüssel.'}
          </span>
        </p>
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
              privacy={PHOTO_PRIVACY_NOTE}
              fileNotes={fileNotes}
              hint="Fotos oder PDFs auswählen – mehrere auf einmal oder per Ziehen auf die Seite."
            />
            {readyFiles.length > 0 ? (
              <PhotoAiNotice
                ai={ai}
                quota={quota}
                onOpenSettings={() => goTo('settings')}
                onOpenPlans={() => goTo('plans')}
                manualText="Du kannst den Text lokal auf diesem Gerät erkennen oder von Hand einfügen."
              />
            ) : null}
            {readyFiles.length > 0 ? (
              <MaterialRecognitionSection
                ai={ai}
                quota={quota}
                aiReady={aiReady}
                hasKey={hasKey}
                shortfall={shortfall}
                pendingCount={pendingCount}
                doneFiles={doneFiles}
                texts={texts}
                recognizing={recognizing}
                recognizingMode={recognizingMode}
                readProgress={readProgress}
                progressText={progressText}
                localError={localError}
                aiError={aiError}
                localNetwork={localNetwork}
                localOcrStarted={localOcrStarted}
                canRecognize={canRecognize}
                canRecognizeLocal={canRecognizeLocal}
                recognizeLabel={recognizeLabel}
                localRecognizeLabel={localRecognizeLabel}
                onRecognizeAll={recognizeAll}
                onRecognizeLocalAll={recognizeLocalAll}
                onUpdateText={handleUpdateText}
                onSetPageIncluded={handleSetPageIncluded}
                onOpenSettings={() => goTo('settings')}
                onOpenPlans={() => goTo('plans')}
              />
            ) : null}
          </div>
        ) : null}

        <MaterialFields
          mode={mode}
          text={text}
          onTextChange={(value) => {
            setText(value);
            setError('');
            setDuplicate(null);
          }}
          title={title}
          onTitleChange={(value) => {
            setTitle(value);
            setTitleTouched(true);
            setError('');
          }}
          subjectId={subjectId}
          onSubjectChange={changeSubject}
          examId={examId}
          onExamChange={setExamId}
          examOptions={examOptions}
          subjects={learning.subjects}
        />

        <MaterialTopicSection
          hasSourceText={hasSourceText}
          mode={mode}
          aiReady={aiReady}
          hasKey={hasKey}
          quotaBlocked={quotaBlocked}
          quota={quota}
          busy={busy}
          recognizing={recognizing}
          intakePreparing={intake.preparing}
          topicProposal={topicProposal}
          setTopicProposal={setTopicProposal}
          topicBusy={topicBusy}
          topicError={topicError}
          setTopicError={setTopicError}
          topicNotice={topicNotice}
          setTopicNotice={setTopicNotice}
          autoPractice={autoPractice}
          setAutoPractice={setAutoPractice}
          selectedTopics={selectedTopics}
          canAutoPractice={canAutoPractice}
          autoPracticeOn={autoPracticeOn}
          onSuggestTopics={suggestTopics}
          onOpenSettings={() => goTo('settings')}
          onOpenPlans={() => goTo('plans')}
        />

        {mode === 'text' ? <p className="learn-quiet">Deine Eingaben bleiben in deinem Browser.</p> : null}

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
            {busy
              ? autoPracticeSubmit
                ? 'Wird gespeichert und erstellt …'
                : 'Wird gespeichert …'
              : autoPracticeSubmit
                ? 'Speichern + Karten & Quiz'
                : 'Material speichern'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
