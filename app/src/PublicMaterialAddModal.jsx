import { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  Info,
  NotebookPen,
  RefreshCw,
  ScanText,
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
import { examDisplayTitle, getAllExams } from '../../src/lib/learning.js';
import { PHOTO_PRIVACY_NOTE } from '../../src/lib/photoImport.js';
import {
  baseNameFromFile,
  batchCostLabel,
  materialPageTitle,
  quotaShortageMessage,
} from '../../src/lib/fileIntake.js';
import { PhotoAiError, PhotoAiNotice } from './photoUi.jsx';
import { PublicIntakePicker, usePublicIntake } from './PublicFilePicker.jsx';
import TopicProposalList from './TopicProposalList.jsx';
import {
  buildTopicProposal,
  selectedProposalTitles,
  toggleProposalItem,
  updateProposalTitle,
} from './topicImport.js';
import {
  MATERIAL_PRACTICE_AI_COST,
  applyMaterialPractice,
  buildMaterialPracticeTopic,
  materialPracticeSources,
} from './materialPractice.js';
import { disposeLocalOcr, localOcrProgressText, recognizeImageText } from './localOcr.js';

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
  const localOcrUsedRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState(null);
  const [topicProposal, setTopicProposal] = useState(null);
  const [topicBusy, setTopicBusy] = useState(false);
  const [topicError, setTopicError] = useState(null);
  const [topicNotice, setTopicNotice] = useState('');
  const [autoPractice, setAutoPractice] = useState(true);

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
  const canRecognizeLocal =
    pendingCount > 0 && !intake.preparing && !recognizing && !busy;
  const sourceText =
    mode === 'text'
      ? text.trim()
      : doneFiles
          .flatMap((file) =>
            (texts[file.id]?.pageTexts || [])
              .map((pageText) => String(pageText.text || '').trim())
              .filter(Boolean),
          )
          .join('\n\n')
          .trim();
  const hasSourceText = Boolean(sourceText);
  const selectedSubject = learning.subjects.find((subject) => subject.id === subjectId) || null;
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

  useEffect(
    () => () => {
      if (localOcrUsedRef.current) void disposeLocalOcr();
    },
    [],
  );

  useEffect(() => {
    if (titleTouched) return;
    if (readyFiles.length === 1) setTitle(baseNameFromFile(readyFiles[0].name));
    else setTitle('');
  }, [readyFiles, titleTouched]);

  // A changed source invalidates an old topic proposal.
  useEffect(() => {
    setTopicProposal(null);
    setTopicError(null);
    setTopicNotice('');
  }, [mode, subjectId, sourceText]);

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
    setRecognizingMode('ai');
    setAiError(null);
    setLocalError(null);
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
          nextTexts[file.id] = { status: 'done', source: 'ai', pageTexts };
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
      setRecognizingMode('');
      setReadProgress(null);
    }
  };

  // Local text recognition on this device: no key, no AI action, no upload of
  // the image. Edited text stays editable before anything is saved.
  const recognizeLocalAll = async () => {
    if (recognizing || intake.preparing) return;
    const pending = readyFiles.filter((file) => texts[file.id]?.status !== 'done');
    if (!pending.length) return;
    setRecognizing(true);
    setRecognizingMode('local');
    setAiError(null);
    setLocalError(null);
    localOcrUsedRef.current = true;
    const nextTexts = { ...texts };
    let fatal = null;
    try {
      for (let fileIndex = 0; fileIndex < pending.length; fileIndex += 1) {
        const file = pending[fileIndex];
        const pageTexts = [];
        try {
          for (let pageIndex = 0; pageIndex < file.pages.length; pageIndex += 1) {
            const page = file.pages[pageIndex];
            setReadProgress({
              fileName: file.name,
              fileIndex: fileIndex + 1,
              fileCount: pending.length,
              page: pageIndex + 1,
              pages: file.pages.length,
              stage: 'reading',
              mode: 'local',
              text: 'Lokale Texterkennung wird geladen …',
            });
            const result = await recognizeImageText(`data:${page.mime};base64,${page.dataBase64}`, {
              onProgress: (message) => {
                const text = localOcrProgressText(message?.status, message?.progress);
                setReadProgress((previous) =>
                  previous && previous.mode === 'local' ? { ...previous, text } : previous,
                );
              },
            });
            pageTexts.push({ text: result.text, empty: result.empty });
          }
          if (!pageTexts.some((entry) => entry.text)) {
            const emptyError = new Error(
              file.pages.length > 1
                ? 'Auf den Seiten dieses PDFs wurde lokal kein lesbarer Text erkannt. Du kannst die Bilder trotzdem speichern und den Text von Hand einfügen.'
                : 'Auf dem Foto wurde lokal kein lesbarer Text erkannt. Du kannst es trotzdem speichern und den Text von Hand einfügen.',
            );
            emptyError.code = 'empty_local_result';
            throw emptyError;
          }
          nextTexts[file.id] = { status: 'done', source: 'local', pageTexts };
        } catch (err) {
          nextTexts[file.id] = {
            status: 'error',
            pageTexts: [],
            error:
              err?.message ||
              'Der Text konnte lokal nicht erkannt werden. Bitte versuche es noch einmal oder füge den Text von Hand ein.',
            code: err?.code || 'error',
          };
          if (err?.code === 'ocr_unavailable') fatal = err;
        }
        setTexts({ ...nextTexts });
        if (fatal) {
          setLocalError({ message: fatal.message, code: fatal.code });
          break;
        }
      }
    } finally {
      setRecognizing(false);
      setRecognizingMode('');
      setReadProgress(null);
    }
  };

  const updateRecognizedText = (fileId, pageIndex, value) => {
    setTexts((previous) => {
      const current = previous[fileId];
      if (!current || current.status !== 'done') return previous;
      return {
        ...previous,
        [fileId]: {
          ...current,
          pageTexts: current.pageTexts.map((entry, index) =>
            index === pageIndex ? { ...entry, text: value, empty: !value.trim() } : entry,
          ),
        },
      };
    });
    setError('');
    setDuplicate(null);
  };

  const suggestTopics = async () => {
    setTopicError(null);
    setTopicNotice('');
    if (!hasSourceText) {
      setTopicNotice(
        mode === 'files'
          ? 'Erkenne zuerst den Text aus dem Foto oder PDF. Danach kann die KI Themen vorschlagen.'
          : 'Füge zuerst Text ein. Danach kann die KI Themen vorschlagen.',
      );
      return;
    }
    if (!aiReady) {
      setTopicError({
        message: !hasKey
          ? 'Für den Themenvorschlag fehlt ein KI-Schlüssel. Du kannst das Material normal speichern.'
          : 'Für den Themenvorschlag sind gerade keine KI-Aktionen verfügbar. Du kannst das Material normal speichern.',
        code: !hasKey ? 'missing_key' : quotaBlocked ? 'quota_exhausted' : 'unavailable',
      });
      return;
    }
    setTopicBusy(true);
    const task = () =>
      aiApi.proposeTopics({
        subjectName: selectedSubject?.name || '',
        text: sourceText.slice(0, 12000),
      });
    try {
      const data = await (onRunAiAction ? onRunAiAction('topics', task) : task());
      if (data?.state) onAiState?.(data.state);
      const built = buildTopicProposal([], data?.result?.topics || []);
      if (!built.items.length) {
        setTopicProposal(null);
        setTopicError({
          message: built.duplicates
            ? 'Die KI hat nur doppelte Themen vorgeschlagen. Bitte versuche es noch einmal.'
            : 'Die KI hat keine Themen erkannt. Bitte prüfe das Material oder füge mehr Text ein.',
          code: 'empty_ai_result',
        });
        return;
      }
      setTopicProposal({ ...built, items: built.items });
      setAutoPractice(true);
      setTopicNotice(
        built.mergedDuplicates
          ? `${built.mergedDuplicates} ${
              built.mergedDuplicates === 1 ? 'doppelter Vorschlag wurde' : 'doppelte Vorschläge wurden'
            } zusammengelegt.`
          : '',
      );
    } catch (err) {
      if (err?.data?.state) onAiState?.(err.data.state);
      setTopicError({
        message:
          err?.message ||
          'Die KI konnte keine Themen vorschlagen. Bitte versuche es noch einmal.',
        code: err?.code || 'error',
      });
    } finally {
      setTopicBusy(false);
    }
  };

  const runPracticeForRecords = async (records, topicsSnapshot) => {
    const saved = Array.isArray(records) ? records : [];
    const material = saved.find((record) => record && String(record.text || '').trim());
    const topics = Array.isArray(topicsSnapshot) ? topicsSnapshot : [];
    if (!material || !topics.length) return;
    if (typeof mutate !== 'function') return;
    const sources = materialPracticeSources(material);
    if (!sources.length) return;
    const subject = learning.subjects.find((entry) => entry.id === material.subjectId) || null;
    const exam = exams.find((entry) => entry.id === material.examId) || null;
    const examTitle = exam ? examDisplayTitle(exam) : '';
    const topic = buildMaterialPracticeTopic(topics);
    onPracticeStatus?.(
      'Material gespeichert. Karteikarten und Quiz für die gewählten Themen werden erstellt …',
    );
    let cardsData = null;
    let quizData = null;
    const failures = [];
    try {
      const task = () => learnApi.generateCards({ topic, sources });
      const data = await (onRunAiAction ? onRunAiAction('cards', task) : task());
      if (data?.state) onAiState?.(data.state);
      cardsData = data;
    } catch (err) {
      if (err?.data?.state) onAiState?.(err.data.state);
      failures.push(`Karteikarten: ${err?.message || 'Die Karteikarten konnten nicht erstellt werden.'}`);
    }
    try {
      const task = () =>
        learnApi.generateQuiz({
          topic,
          subjectName: subject?.name || '',
          examTitle,
          sources,
        });
      const data = await (onRunAiAction ? onRunAiAction('quiz', task) : task());
      if (data?.state) onAiState?.(data.state);
      quizData = data;
    } catch (err) {
      if (err?.data?.state) onAiState?.(err.data.state);
      failures.push(`Quiz: ${err?.message || 'Das Quiz konnte nicht erstellt werden.'}`);
    }
    const cards = cardsData?.result?.cards || [];
    const questions = quizData?.result?.questions || [];
    if (!cards.length && !questions.length) {
      onPracticeStatus?.(
        `Material gespeichert. Karteikarten und Quiz konnten nicht erstellt werden.${failures.length ? ` ${failures.join(' ')}` : ''}`,
      );
      return;
    }
    mutate((previous) => ({
      learning: applyMaterialPractice(previous.learning, {
        material,
        subject,
        examTitle,
        topics,
        cards,
        quiz: questions,
      }),
    }));
    const parts = [];
    if (cards.length) {
      parts.push(`${cards.length} ${cards.length === 1 ? 'Karteikarte' : 'Karteikarten'}`);
    }
    if (questions.length) {
      parts.push(`Quiz mit ${questions.length} ${questions.length === 1 ? 'Frage' : 'Fragen'}`);
    }
    const topicLabel = topics.length === 1 ? `„${topics[0]}“` : `${topics.length} Themen`;
    onPracticeStatus?.(
      `Material gespeichert. ${parts.join(' und ')} für ${topicLabel} erstellt.${
        failures.length ? ` Nicht geklappt: ${failures.join(' ')}` : ''
      }`,
    );
  };

  const submitFiles = async () => {
    const practiceTopics = autoPracticeOn ? selectedTopics.slice() : [];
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
              <div className="material-recognize">
                {shortfall ? (
                  <PhotoAiError
                    message={shortfall}
                    code="quota_exhausted"
                    onOpenSettings={() => goTo('settings')}
                    onOpenPlans={() => goTo('plans')}
                  />
                ) : null}
                {pendingCount > 0 && !intake.preparing ? (
                  <div className="material-recognize__actions">
                    {aiReady ? (
                      <span className="ai-action-stack ai-action-stack--toolbar">
                        <button
                          type="button"
                          className="btn btn--soft btn--sm"
                          onClick={recognizeAll}
                          disabled={!canRecognize}
                          data-material-ai-recognize
                        >
                          {recognizing && recognizingMode === 'ai' ? (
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
                    <span className="ai-action-stack ai-action-stack--toolbar">
                      <button
                        type="button"
                        className={`btn btn--sm ${aiReady ? 'btn--ghost' : 'btn--soft'}`}
                        onClick={recognizeLocalAll}
                        disabled={!canRecognizeLocal}
                        data-material-local-recognize
                      >
                        {recognizing && recognizingMode === 'local' ? (
                          <RefreshCw size={15} className="learn-spin" aria-hidden="true" />
                        ) : (
                          <ScanText size={15} aria-hidden="true" />
                        )}
                        {localRecognizeLabel}
                      </button>
                      <span className="learn-quiet">
                        Lokal auf diesem Gerät · ohne Schlüssel · 0 Aktionen
                      </span>
                    </span>
                  </div>
                ) : null}
                {!hasKey && readyFiles.length > 0 && !ai.loading ? (
                  <p className="learn-quiet" data-local-ocr-hint>
                    Die lokale Erkennung liest gedruckten Text direkt auf diesem Gerät – ohne
                    Schlüssel und ohne Aktion. Mit KI-Schlüssel ist sie bei Handschrift, Formeln
                    und schlechten Fotos genauer.
                  </p>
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
                        <div
                          key={file.id}
                          className="material-recognize__preview photo-text-preview"
                          data-material-text-editor={file.id}
                        >
                          <strong>
                            {file.name} · Erkannter Text ({chars.toLocaleString('de-DE')} Zeichen)
                          </strong>
                          <p className="photo-text-origin">
                            {result.source === 'local'
                              ? 'Lokal auf diesem Gerät erkannt. Prüfe den Text und korrigiere Fehler, bevor du speicherst.'
                              : 'Mit KI erkannt. Prüfe den Text und korrigiere Fehler, bevor du speicherst.'}
                          </p>
                          {result.pageTexts.map((entry, index) => (
                            <div key={index} className="photo-text-page">
                              {file.pages.length > 1 ? (
                                <b>
                                  Seite {index + 1} von {file.pages.length}
                                </b>
                              ) : null}
                              <textarea
                                className="photo-text-editor"
                                value={entry.text}
                                rows={file.pages.length > 1 ? 4 : 6}
                                maxLength={MAX_TEXT}
                                aria-label={`Erkannter Text ${file.name}${
                                  file.pages.length > 1 ? ` Seite ${index + 1}` : ''
                                }`}
                                placeholder="Kein Text erkannt. Du kannst hier etwas eintragen oder das Bild ohne Text speichern."
                                onChange={(event) =>
                                  updateRecognizedText(file.id, index, event.target.value)
                                }
                              />
                            </div>
                          ))}
                          <small>
                            Der Text ist bearbeitbar und wird so mit dem Material gespeichert.
                            Speichern kostet keine Aktion.
                          </small>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                {pendingCount === 0 && doneFiles.length > 0 ? (
                  <p className="learn-quiet" role="status">
                    Alle Texte erkannt. Prüfe und ergänze den Text oben und speichere dann. Speichern
                    kostet keine Aktion.
                  </p>
                ) : null}
                {pendingCount > 0 && aiReady && !recognizing ? (
                  <p className="learn-quiet">
                    KI-Text-Erkennung: 1 Aktion pro Datei. Lokal erkennen und Speichern kosten keine
                    Aktion.
                  </p>
                ) : null}
                <PhotoAiError
                  message={localError?.message}
                  code={localError?.code}
                  onOpenSettings={() => goTo('settings')}
                  onOpenPlans={() => goTo('plans')}
                />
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
                ? 'Aus Dateiname, wenn leer'
                : 'z. B. Merkblatt Ableitungen'
            }
            maxLength={80}
            autoComplete="off"
          />
        </div>

        <div className="form-row dc-material-meta-row">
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

        <section
          className="topic-material-topics"
          data-material-topics
          aria-labelledby="material-topics-title"
        >
          <div className="topic-material-topics__head">
            <span className="icon-tile tone-violet" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <div>
              <h3 id="material-topics-title">Themen vorschlagen &amp; Lernkarten bauen</h3>
              <p>
                Die KI schlägt Themen aus diesem Material vor. Du wählst per Haken, was passt –
                daraus entstehen Karteikarten und ein Quiz.
              </p>
            </div>
          </div>
          {!hasSourceText ? (
            <p className="learn-quiet" data-material-topics-hint>
              {mode === 'files'
                ? 'Erkenne zuerst den Text aus dem Foto oder PDF. Danach kann die KI Themen vorschlagen.'
                : 'Füge zuerst Text ein. Danach kann die KI Themen vorschlagen.'}
            </p>
          ) : null}
          {!topicProposal ? (
            <>
              {hasSourceText ? (
                <div className="topic-material-topics__actions">
                  <span className="ai-action-stack">
                    <button
                      type="button"
                      className="btn btn--soft btn--sm"
                      onClick={suggestTopics}
                      disabled={
                        !aiReady || !hasSourceText || topicBusy || busy || recognizing || intake.preparing
                      }
                      data-material-topics-suggest
                    >
                      <Sparkles size={15} aria-hidden="true" />
                      {topicBusy ? 'Themen werden vorgeschlagen …' : 'Themen vorschlagen'}
                    </button>
                    <AiCost quota={quota} />
                  </span>
                  <span className="learn-quiet">1 Aktion</span>
                </div>
              ) : null}
              {hasSourceText && !aiReady ? (
                <p className="learn-quiet">
                  {!hasKey
                    ? 'Für den Themenvorschlag fehlt ein KI-Schlüssel. Du kannst das Material normal speichern.'
                    : 'Für den Themenvorschlag sind gerade keine KI-Aktionen verfügbar. Du kannst das Material normal speichern.'}
                </p>
              ) : null}
            </>
          ) : (
            <div className="topic-material-topics__proposal" data-material-topics-proposal>
              <p className="learn-quiet">
                Hake an, was zu diesem Material gehört. Titel kannst du anpassen. Erst mit dem
                Speichern wird etwas angelegt.
              </p>
              {topicNotice ? (
                <p className="topic-proposal__note" role="status" data-material-topics-note>
                  {topicNotice}
                </p>
              ) : null}
              <TopicProposalList
                items={topicProposal.items}
                onToggle={(id) =>
                  setTopicProposal((previous) =>
                    previous
                      ? { ...previous, items: toggleProposalItem(previous.items, id) }
                      : previous,
                  )
                }
                onRename={(id, value) =>
                  setTopicProposal((previous) =>
                    previous
                      ? { ...previous, items: updateProposalTitle(previous.items, id, value) }
                      : previous,
                  )
                }
                label="Themenvorschlag für dieses Material"
                idPrefix="material-proposal"
              />
              <label
                className={`learn-check-item topic-material-topics__auto${
                  canAutoPractice ? '' : ' is-disabled'
                }`}
              >
                <input
                  type="checkbox"
                  checked={autoPracticeOn}
                  disabled={!canAutoPractice}
                  onChange={(event) => setAutoPractice(event.target.checked)}
                  data-material-topics-auto
                />
                <span className="learn-check-item__text">
                  <strong>Karteikarten und Quiz für diese Themen erstellen</strong>
                  <small>
                    {selectedTopics.length === 1 ? '1 Thema' : `${selectedTopics.length} Themen`} ·
                    kostet {MATERIAL_PRACTICE_AI_COST} Aktionen
                  </small>
                </span>
              </label>
              {!canAutoPractice ? (
                <p className="learn-quiet" role="status">
                  {!selectedTopics.length
                    ? 'Wähle mindestens ein Thema aus, wenn Karteikarten und Quiz entstehen sollen.'
                    : 'Für Karteikarten und Quiz fehlen KI-Aktionen oder der Schlüssel. Du kannst das Material trotzdem speichern.'}
                </p>
              ) : null}
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setTopicProposal(null);
                  setTopicError(null);
                  setTopicNotice('');
                }}
                disabled={busy || topicBusy}
              >
                Andere Themen vorschlagen
              </button>
            </div>
          )}
          <PhotoAiError
            message={topicError?.message}
            code={topicError?.code}
            onOpenSettings={() => goTo('settings')}
            onOpenPlans={() => goTo('plans')}
          />
        </section>

        {mode === 'text' ? <p className="learn-quiet">Deine Daten sind bei uns sicher.</p> : null}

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
