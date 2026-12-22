/**
 * Dauerhafte Sammlung aller KI-Ergebnisse ("Meine Materialien") sowie
 * kostenloses Teilen per Code/Link und Aufräumen.
 *
 * Alles hier ist rein und ohne DOM, damit es in Tests direkt geprüft werden kann.
 */
import {
  contentChecksum,
  flattenNoteText,
  learnId,
  normalizeLearning,
  nowIso,
  textPreview,
} from './learning.js';
import { IS_PUBLIC_APP } from './appVariant.js';
import { containsSecretData, parsePublicJson } from './publicInput.js';
import { appendGradeHistory, buildHistoryEntry } from './grades.js';
import { addToMissedPool, missedFingerprint, resolveMissedQuestions } from './study.js';

export const LIBRARY_MAX_ARTIFACTS = 200;

export const LIBRARY_KIND_LABELS = {
  note: 'Lernzettel',
  cards: 'Kartenset',
  quiz: 'Quiz',
  mock: 'Probeklausur',
};

export const SHARE_PREFIX = 'DCL1.';
export const SHARE_MAX_INPUT_CHARS = 80000;
export const SHARE_MAX_CODE_CHARS = 60000;
export const SHARE_MAX_JSON_CHARS = 40000;
export const SHARE_MAX_QUESTIONS = 20;
export const SHARE_MAX_CARDS = 120;
export const SHARE_MAX_SOURCES = 8;

const SHARE_INVALID =
  'Das ist kein gültiger Dayclear-Teilen-Code. Prüfe, ob du den ganzen Code oder Link kopiert hast.';
const SHARE_TOO_LONG =
  'Der Teilen-Code ist zu lang. Bitte kopiere den Code vollständig und versuche es noch einmal.';

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const RICH_GRADE_FIELDS = [
  'criteria',
  'grade',
  'percent',
  'verdict',
  'reason',
  'strengths',
  'improvements',
  'example',
  'empty',
  'aiFeedback',
];

function stripRichGradeFields(item) {
  if (!isPlainObject(item)) return item;
  const next = { ...item };
  for (const key of RICH_GRADE_FIELDS) delete next[key];
  return next;
}

/** Private builds keep their old attempt shape; new grading data stays in /daily/app/. */
function privateSafeAttempt(attempt) {
  if (IS_PUBLIC_APP || !isPlainObject(attempt)) return attempt;
  return {
    ...attempt,
    tasks: Array.isArray(attempt.tasks) ? attempt.tasks.map(stripRichGradeFields) : attempt.tasks,
    questions: Array.isArray(attempt.questions)
      ? attempt.questions.map(stripRichGradeFields)
      : attempt.questions,
  };
}

export function libraryKindLabel(kind) {
  return LIBRARY_KIND_LABELS[kind] || 'Material';
}

export function shareSupported(kind) {
  return kind === 'quiz' || kind === 'cards';
}

const searchKey = (value) =>
  String(value ?? '')
    .toLocaleLowerCase('de-DE')
    .replace(/\s+/g, ' ')
    .trim();

export function libraryArtifactForNote(learning, noteId) {
  return (
    (learning?.library || []).find(
      (artifact) => artifact.kind === 'note' && artifact.noteId === noteId,
    ) || null
  );
}

/** Stable hash over the selected source texts (and ids) for reuse matching. */
export function sourceHashFor(sources) {
  const list = (Array.isArray(sources) ? sources : [])
    .filter((source) => source && String(source.text || '').trim())
    .map((source) => {
      const checksum = contentChecksum(source.text);
      return `${String(source.id || '')}:${checksum}`;
    })
    .sort();
  if (!list.length) return '';
  return contentChecksum(list.join('|'));
}

export function buildGenerationContext({
  kind,
  subjectId = '',
  examId = null,
  topic = '',
  sources = [],
}) {
  const cleanTopic = String(topic || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  return {
    kind,
    subjectId: subjectId || '',
    examId: examId || null,
    topic: cleanTopic,
    topicKey: searchKey(cleanTopic),
    sourceHash: sourceHashFor(sources),
  };
}

/** Finds a saved artifact that matches the same subject+topic or the same source text. */
export function findExistingArtifact(learning, context) {
  if (!context || !context.kind) return null;
  const list = [...(learning?.library || [])]
    .filter((artifact) => artifact.kind === context.kind)
    .sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(
        String(a.updatedAt || a.createdAt || ''),
      ),
    );
  const sourceMatch = (artifact) =>
    Boolean(context.sourceHash) && artifact.sourceHash === context.sourceHash;
  const topicMatch = (artifact) =>
    Boolean(context.subjectId) &&
    Boolean(context.topicKey) &&
    artifact.subjectId === context.subjectId &&
    searchKey(artifact.topic) === context.topicKey;
  return list.find((artifact) => sourceMatch(artifact) || topicMatch(artifact)) || null;
}

export function findDuplicateMaterial(learning, text, excludeId = '') {
  const checksum = contentChecksum(text);
  if (!checksum) return null;
  return (
    (learning?.materials || []).find(
      (material) => material.id !== excludeId && material.checksum === checksum,
    ) || null
  );
}

/** Checksum over an uploaded file's base64 payload, for photo/PDF duplicates. */
export function fileChecksumFor(dataBase64) {
  const normalized = String(dataBase64 || '').replace(/\s+/g, '');
  if (!normalized) return '';
  return contentChecksum(normalized);
}

export function findDuplicateFileMaterial(learning, dataBase64, excludeId = '') {
  const checksum = fileChecksumFor(dataBase64);
  if (!checksum) return null;
  return (
    (learning?.materials || []).find(
      (material) => material.id !== excludeId && material.fileChecksum === checksum,
    ) || null
  );
}

// ---------------------------------------------------------------------------
// Artefakte anlegen, Wiederholen, Verlauf
// ---------------------------------------------------------------------------

export function createQuizArtifact({
  title,
  subjectId = '',
  subjectName = '',
  examId = null,
  topic = '',
  sources = [],
  sourceHash = '',
  questions,
  createdAt = nowIso(),
  origin = 'ai',
}) {
  return {
    id: learnId('lib'),
    kind: 'quiz',
    title: title || 'Quiz',
    subjectId,
    subjectName,
    examId,
    topic,
    sources,
    sourceHash,
    origin,
    createdAt,
    updatedAt: createdAt,
    noteId: null,
    cards: [],
    questions: (questions || []).map((question, index) => ({
      id: question.id || `q-${index + 1}`,
      type: question.type,
      topic: question.topic,
      prompt: question.prompt,
      options: question.options || [],
      correctIndex: question.correctIndex,
      answer: question.answer || '',
      explanation: question.explanation || '',
      sourceIds: question.sourceIds || [],
      sourceQuote: question.sourceQuote || '',
      points: question.points,
    })),
    tasks: [],
    durationMinutes: null,
    instructions: '',
  };
}

export function createCardsArtifact({
  title,
  subjectId = '',
  subjectName = '',
  examId = null,
  topic = '',
  sources = [],
  sourceHash = '',
  cards,
  createdAt = nowIso(),
  origin = 'ai',
}) {
  return {
    id: learnId('lib'),
    kind: 'cards',
    title: title || 'Kartenset',
    subjectId,
    subjectName,
    examId,
    topic,
    sources,
    sourceHash,
    origin,
    createdAt,
    updatedAt: createdAt,
    noteId: null,
    cards: (cards || []).map((card) => ({ ...card })),
    questions: [],
    tasks: [],
    durationMinutes: null,
    instructions: '',
  };
}

export function createMockArtifact({
  title,
  subjectId = '',
  subjectName = '',
  examId = null,
  topic = '',
  sources = [],
  sourceHash = '',
  tasks,
  durationMinutes = 45,
  instructions = '',
  createdAt = nowIso(),
  origin = 'ai',
}) {
  return {
    id: learnId('lib'),
    kind: 'mock',
    title: title || 'Probeklausur',
    subjectId,
    subjectName,
    examId,
    topic,
    sources,
    sourceHash,
    origin,
    createdAt,
    updatedAt: createdAt,
    noteId: null,
    cards: [],
    questions: [],
    tasks: (tasks || []).map((task, index) => ({
      id: task.id || `T${index + 1}`,
      topic: task.topic,
      prompt: task.prompt,
      points: task.points,
      answer: task.answer || '',
      explanation: task.explanation || '',
      sourceIds: task.sourceIds || [],
      sourceQuote: task.sourceQuote || '',
      ...(IS_PUBLIC_APP && Array.isArray(task.criteria) ? { criteria: task.criteria } : {}),
    })),
    durationMinutes,
    instructions,
  };
}

export function createNoteArtifact({
  noteId,
  title,
  subjectId = '',
  subjectName = '',
  examId = null,
  topic = '',
  sources = [],
  sourceHash = '',
  createdAt = nowIso(),
  origin = 'ai',
}) {
  return {
    id: learnId('lib'),
    kind: 'note',
    title: title || 'Lernzettel',
    subjectId,
    subjectName,
    examId,
    topic,
    sources,
    sourceHash,
    origin,
    createdAt,
    updatedAt: createdAt,
    noteId,
    cards: [],
    questions: [],
    tasks: [],
    durationMinutes: null,
    instructions: '',
  };
}

export function artifactQuizAttempts(learning, artifactId) {
  return (learning?.quizzes || [])
    .filter((attempt) => attempt.libraryId === artifactId)
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
}

export function artifactMockAttempts(learning, artifactId) {
  return (learning?.mockAttempts || [])
    .filter((attempt) => attempt.libraryId === artifactId)
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
}

export function artifactAttemptPercent(attempt) {
  const total = Number(attempt?.totalPoints) || 0;
  const earned = Number(attempt?.earnedPoints) || 0;
  return total > 0 ? Math.round((earned / total) * 100) : 0;
}

export function bestAttempt(attempts) {
  const list = Array.isArray(attempts) ? attempts : [];
  let best = null;
  for (const attempt of list) {
    if (!best || artifactAttemptPercent(attempt) > artifactAttemptPercent(best)) {
      best = attempt;
    }
  }
  return best;
}

/** Wrong questions from the latest quiz attempt, restricted to the saved artifact. */
export function wrongQuestionsForArtifact(artifact, attempts) {
  const list = Array.isArray(attempts) ? attempts : [];
  if (!list.length) return [];
  const latest = [...list].sort((a, b) =>
    String(b.completedAt || '').localeCompare(String(a.completedAt || '')),
  )[0];
  const wrongIds = new Set(
    (latest?.questions || []).filter((question) => !question.correct).map((question) => question.id),
  );
  return (artifact?.questions || []).filter((question) => wrongIds.has(question.id));
}

function shuffleCopy(list, rng) {
  const copy = [...list];
  const random = typeof rng === 'function' ? rng : Math.random;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const value = Number(random());
    const safe = Number.isFinite(value) ? Math.min(0.999999, Math.max(0, value)) : 0;
    const swapIndex = Math.floor(safe * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

/**
 * Mode: "same" (stored order), "shuffle" (mixed) or "wrong" (only wrong from
 * the latest attempt). Returns fresh copies, never the artifact's own array.
 */
export function selectQuizQuestions(artifact, attempts, mode = 'same', rng = Math.random) {
  const all = (artifact?.questions || []).map((question) => ({ ...question }));
  if (mode === 'wrong') {
    const wrong = wrongQuestionsForArtifact(artifact, attempts);
    return wrong.map((question) => ({ ...question }));
  }
  if (mode === 'shuffle') return shuffleCopy(all, rng);
  return all;
}

export function quizSessionFromArtifact(artifact, mode, attempts = [], { rng, onAiState } = {}) {
  const questions = selectQuizQuestions(artifact, attempts, mode, rng);
  if (!questions.length) return null;
  return {
    mode: `library-${mode === 'wrong' ? 'wrong' : mode === 'shuffle' ? 'shuffle' : 'same'}`,
    libraryMode: mode,
    libraryId: artifact.id,
    selfCheck: true,
    title: artifact.title,
    subjectId: artifact.subjectId || '',
    examId: artifact.examId || null,
    sources: artifact.sources || [],
    questions,
    startedAt: nowIso(),
    onAiState,
  };
}

export function applyQuizAttempt(learning, attempt, today) {
  const current = normalizeLearning(learning);
  const wrong = (attempt?.questions || [])
    .filter((question) => !question.correct)
    .map((question) => ({
      type: question.type,
      topic: question.topic,
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex,
      answer: question.answer,
      explanation: question.explanation,
      sourceIds: question.sourceIds,
      sourceQuote: question.sourceQuote,
      points: question.points,
    }));
  const correct = (attempt?.questions || []).filter((question) => question.correct);
  let missedQuestions = resolveMissedQuestions(current.missedQuestions, correct);
  missedQuestions = addToMissedPool(missedQuestions, wrong, {
    quizId: attempt.id,
    subjectId: attempt.subjectId,
    examId: attempt.examId,
    sources: attempt.sources,
    today,
  });
  const storedAttempt = privateSafeAttempt(attempt);
  return {
    ...current,
    quizzes: [storedAttempt, ...current.quizzes].slice(0, 80),
    missedQuestions,
    ...(IS_PUBLIC_APP
      ? { gradeHistory: appendGradeHistory(current.gradeHistory || [], buildHistoryEntry(attempt, 'quiz')) }
      : {}),
  };
}

export function applyMockAttempt(learning, attempt, { kind = 'mock', recordAttempt = true } = {}) {
  const current = normalizeLearning(learning);
  const safeKind = kind === 'trainer' ? 'trainer' : 'mock';
  const storedAttempt = privateSafeAttempt(attempt);
  return {
    ...current,
    mockAttempts: recordAttempt
      ? [storedAttempt, ...current.mockAttempts].slice(0, 40)
      : current.mockAttempts,
    ...(IS_PUBLIC_APP
      ? {
          gradeHistory: appendGradeHistory(
            current.gradeHistory || [],
            buildHistoryEntry(attempt, safeKind),
          ),
        }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// Umbenennen, Löschen, Aufräumen, Speicher
// ---------------------------------------------------------------------------

export function renameLibraryArtifact(learning, artifactId, nextTitle) {
  const title = String(nextTitle || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  if (!title) return learning;
  const artifact = (learning?.library || []).find((entry) => entry.id === artifactId);
  if (!artifact) return learning;
  const updatedAt = nowIso();
  return {
    ...learning,
    library: (learning.library || []).map((entry) =>
      entry.id === artifactId ? { ...entry, title, updatedAt } : entry,
    ),
    notes: (learning.notes || []).map((note) =>
      artifact.kind === 'note' && note.id === artifact.noteId
        ? { ...note, title, updatedAt }
        : note,
    ),
    quizzes: (learning.quizzes || []).map((attempt) =>
      attempt.libraryId === artifactId ? { ...attempt, title } : attempt,
    ),
    mockAttempts: (learning.mockAttempts || []).map((attempt) =>
      attempt.libraryId === artifactId ? { ...attempt, title } : attempt,
    ),
    ...(IS_PUBLIC_APP && Array.isArray(learning.gradeHistory)
      ? {
          gradeHistory: learning.gradeHistory.map((entry) =>
            entry.libraryId === artifactId ? { ...entry, title } : entry,
          ),
        }
      : {}),
  };
}

export function removeLibraryArtifact(learning, artifactId) {
  const artifact = (learning?.library || []).find((entry) => entry.id === artifactId);
  if (!artifact) return learning;
  const now = nowIso();
  const removedQuizzes = (learning.quizzes || []).filter(
    (attempt) => attempt.libraryId === artifactId,
  );
  const remainingQuizzes = (learning.quizzes || []).filter(
    (attempt) => attempt.libraryId !== artifactId,
  );
  let missedQuestions = learning.missedQuestions || [];
  if (removedQuizzes.length && missedQuestions.length) {
    const removedAttemptIds = new Set(removedQuizzes.map((attempt) => attempt.id));
    const wrongFingerprints = (list) =>
      new Set(
        list.flatMap((attempt) =>
          (attempt.questions || [])
            .filter((question) => !question.correct)
            .map((question) => missedFingerprint(question)),
        ),
      );
    const removedWrong = wrongFingerprints(removedQuizzes);
    const remainingWrong = wrongFingerprints(remainingQuizzes);
    missedQuestions = missedQuestions.filter((item) => {
      if (item.quizId && removedAttemptIds.has(item.quizId)) return false;
      const fingerprint = missedFingerprint(item);
      return !(removedWrong.has(fingerprint) && !remainingWrong.has(fingerprint));
    });
  }
  let next = {
    ...learning,
    library: (learning.library || []).filter((entry) => entry.id !== artifactId),
    quizzes: remainingQuizzes,
    mockAttempts: (learning.mockAttempts || []).filter(
      (attempt) => attempt.libraryId !== artifactId,
    ),
    missedQuestions,
  };
  if (artifact.kind === 'note' && artifact.noteId) {
    next = {
      ...next,
      notes: (next.notes || []).filter((note) => note.id !== artifact.noteId),
      cards: (next.cards || []).map((card) =>
        card.noteId === artifact.noteId ? { ...card, noteId: null, updatedAt: now } : card,
      ),
    };
  }
  if (artifact.kind === 'cards') {
    // Only cards that belong to this saved set. A card with the same id from
    // another source (for example an imported set) must stay.
    const removedCardIds = new Set(
      (next.cards || []).filter((card) => card.libraryId === artifactId).map((card) => card.id),
    );
    next = {
      ...next,
      cards: (next.cards || []).filter((card) => card.libraryId !== artifactId),
      reviews: (next.reviews || []).filter((review) => !removedCardIds.has(review.cardId)),
    };
  }
  return next;
}

export function removeLibraryArtifacts(learning, artifactIds) {
  let next = learning;
  for (const id of artifactIds || []) next = removeLibraryArtifact(next, id);
  return next;
}

const jsonBytes = (value) => {
  if (value == null) return 0;
  if (Array.isArray(value) && value.length === 0) return 0;
  const text = JSON.stringify(value);
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
  return text.length;
};

export function artifactByteSize(artifact) {
  return jsonBytes(artifact || {});
}

export function libraryStorageSummary(learning) {
  const library = learning?.library || [];
  const libraryIds = new Set(library.map((artifact) => artifact.id));
  const noteIds = new Set(
    library.filter((artifact) => artifact.kind === 'note' && artifact.noteId).map((artifact) => artifact.noteId),
  );
  // A saved note lives in learning.notes and a saved card set also keeps its
  // active cards in learning.cards. Count both so the storage line is honest.
  const linkedNotes = (learning?.notes || []).filter((note) => noteIds.has(note.id));
  const linkedCards = (learning?.cards || []).filter(
    (card) => card.libraryId && libraryIds.has(card.libraryId),
  );
  const libraryBytes = jsonBytes(library) + jsonBytes(linkedNotes) + jsonBytes(linkedCards);
  const sourceBytes = jsonBytes(learning?.materials || []);
  const historyBytes = jsonBytes([
    ...(learning?.quizzes || []),
    ...(learning?.mockAttempts || []),
    ...(learning?.reviews || []),
    ...(learning?.gradeHistory || []),
  ]);
  return {
    artifactCount: library.length,
    libraryBytes,
    sourceBytes,
    historyBytes,
    totalBytes: libraryBytes + sourceBytes + historyBytes,
  };
}

export function libraryStorageBytes(learning) {
  return libraryStorageSummary(learning).totalBytes;
}

export function cleanupPreview(learning, { olderThanDays = 30, now = new Date() } = {}) {
  const days = Math.min(3650, Math.max(1, Math.round(Number(olderThanDays) || 30)));
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const cutoffMs = safeNow - days * 86400000;
  const items = (learning?.library || [])
    .map((artifact) => {
      const stamp = Date.parse(artifact.createdAt || artifact.updatedAt || '');
      return { artifact, stamp: Number.isFinite(stamp) ? stamp : null };
    })
    .filter((entry) => entry.stamp !== null && entry.stamp < cutoffMs)
    .sort((a, b) => a.stamp - b.stamp)
    .map((entry) => entry.artifact);
  const before = libraryStorageSummary(learning).totalBytes;
  const cleaned = removeLibraryArtifacts(
    learning,
    items.map((artifact) => artifact.id),
  );
  const after = libraryStorageSummary(cleaned).totalBytes;
  return {
    days,
    cutoff: new Date(cutoffMs).toISOString(),
    items,
    count: items.length,
    bytes: Math.max(0, before - after),
  };
}

// ---------------------------------------------------------------------------
// Suche, Gruppierung und Inhaltszeile
// ---------------------------------------------------------------------------

export function artifactContentPreview(artifact, learning) {
  if (!artifact) return '';
  if (artifact.kind === 'note') {
    const note = (learning?.notes || []).find((entry) => entry.id === artifact.noteId);
    if (note) {
      const text = flattenNoteText(note);
      if (text.trim()) return textPreview(text, 110);
    }
    return 'Lernzettel';
  }
  if (artifact.kind === 'cards') {
    const first = artifact.cards?.[0]?.front || '';
    return `${artifact.cards?.length || 0} Karten · ${textPreview(first, 90)}`;
  }
  if (artifact.kind === 'quiz') {
    const attempts = artifactQuizAttempts(learning, artifact.id);
    const best = bestAttempt(attempts);
    const first = artifact.questions?.[0]?.prompt || '';
    const score = best ? ` · Bestwert ${artifactAttemptPercent(best)} %` : '';
    return `${artifact.questions?.length || 0} Fragen${score} · ${textPreview(first, 80)}`;
  }
  const attempts = artifactMockAttempts(learning, artifact.id);
  const latest = attempts[0] || null;
  const first = artifact.tasks?.[0]?.prompt || '';
  const score = latest
    ? ` · Auswertung ${artifactAttemptPercent(latest)} %`
    : ' · noch nicht ausgewertet';
  return `${artifact.tasks?.length || 0} Aufgaben${score} · ${textPreview(first, 70)}`;
}

export function artifactSearchText(artifact, learning) {
  if (!artifact) return '';
  const subject = (learning?.subjects || []).find((entry) => entry.id === artifact.subjectId);
  const note = artifact.kind === 'note'
    ? (learning?.notes || []).find((entry) => entry.id === artifact.noteId)
    : null;
  const parts = [
    artifact.title,
    artifact.subjectName,
    subject?.name,
    artifact.topic,
    libraryKindLabel(artifact.kind),
    ...(artifact.sources || []).map((source) => source.title),
    note ? flattenNoteText(note) : '',
    ...(artifact.cards || []).flatMap((card) => [card.front, card.back]),
    ...(artifact.questions || []).flatMap((question) => [
      question.prompt,
      question.topic,
      question.answer,
      question.explanation,
      ...(question.options || []),
    ]),
    ...(artifact.tasks || []).flatMap((task) => [
      task.prompt,
      task.topic,
      task.answer,
      task.explanation,
    ]),
  ];
  return searchKey(parts.filter(Boolean).join(' '));
}

export function groupLibraryArtifacts(learning, query = '') {
  const needle = searchKey(query);
  const subjectOrder = new Map(
    (learning?.subjects || []).map((subject, index) => [subject.id, index]),
  );
  const subjectNames = new Map((learning?.subjects || []).map((subject) => [subject.id, subject.name]));
  const artifacts = [...(learning?.library || [])]
    .filter((artifact) => !needle || artifactSearchText(artifact, learning).includes(needle))
    .sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(
        String(a.updatedAt || a.createdAt || ''),
      ),
    );
  const groupMap = new Map();
  for (const artifact of artifacts) {
    const localName = artifact.subjectId ? subjectNames.get(artifact.subjectId) : '';
    const subjectName = localName || artifact.subjectName || '';
    const key = artifact.subjectId ? `id:${artifact.subjectId}` : subjectName ? `name:${searchKey(subjectName)}` : 'none';
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        key,
        subjectId: artifact.subjectId || '',
        subjectName,
        order: artifact.subjectId ? subjectOrder.get(artifact.subjectId) ?? 999 : subjectName ? 998 : 999,
        items: [],
      });
    }
    groupMap.get(key).items.push(artifact);
  }
  const groups = [...groupMap.values()].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    if (!a.subjectName && b.subjectName) return 1;
    if (a.subjectName && !b.subjectName) return -1;
    return a.subjectName.localeCompare(b.subjectName, 'de');
  });
  return { groups, total: (learning?.library || []).length, visible: artifacts.length };
}

export function libraryArtifactCount(learning) {
  return (learning?.library || []).length;
}

// ---------------------------------------------------------------------------
// Teilen: kurzer Code oder Link, strikt validiert
// ---------------------------------------------------------------------------

function encodeBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeBase64Url(text) {
  if (!text || !/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1) {
    throw new Error('invalid_base64');
  }
  const padded =
    text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  let binary;
  try {
    binary = atob(padded);
  } catch {
    throw new Error('invalid_base64');
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

const isStringWithin = (value, min, max) =>
  typeof value === 'string' && value.length >= min && value.length <= max;

const hasOnlyKeys = (value, allowed) => Object.keys(value).every((key) => allowed.includes(key));

const isIsoTimestamp = (value) =>
  isStringWithin(value, 10, 40) &&
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(value) &&
  Number.isFinite(Date.parse(value));

export function artifactFingerprint(artifact) {
  if (!artifact) return '';
  const base = {
    kind: artifact.kind,
    title: artifact.title,
    content:
      artifact.kind === 'quiz'
        ? (artifact.questions || []).map((question) => [
            question.type,
            question.prompt,
            question.options || [],
            question.correctIndex,
            question.answer || '',
          ])
        : (artifact.cards || []).map((card) => [card.front, card.back]),
  };
  return contentChecksum(JSON.stringify(base));
}

/** Short code (DCL1.…) containing a quiz or card set. No AI call involved. */
export function encodeShareCode(artifact) {
  if (!artifact || !shareSupported(artifact.kind)) {
    return { ok: false, error: 'Teilen geht nur für Quizze und Kartensets.' };
  }
  const payload = {
    v: 1,
    k: artifact.kind,
    t: String(artifact.title || '').slice(0, 100),
    s: String(artifact.subjectName || '').slice(0, 40),
    tp: String(artifact.topic || '').slice(0, 100),
    src: (artifact.sources || []).slice(0, SHARE_MAX_SOURCES).map((source) => ({
      id: String(source.id || '').slice(0, 80),
      title: String(source.title || '').slice(0, 100),
      kind: source.kind === 'note' ? 'note' : 'material',
      code: String(source.code || '').slice(0, 6),
    })),
    c: artifact.createdAt || nowIso(),
  };
  if (artifact.kind === 'quiz') {
    payload.q = (artifact.questions || []).slice(0, SHARE_MAX_QUESTIONS).map((question, index) => ({
      id: String(question.id || `q-${index + 1}`).slice(0, 80),
      type: question.type === 'open' ? 'open' : 'mc',
      topic: String(question.topic || 'Allgemein').slice(0, 80),
      prompt: String(question.prompt || '').slice(0, 600),
      options: (question.options || []).slice(0, 6).map((option) => String(option).slice(0, 220)),
      correctIndex: Number.isInteger(question.correctIndex) ? question.correctIndex : -1,
      answer: String(question.answer || '').slice(0, 1200),
      explanation: String(question.explanation || '').slice(0, 600),
      sourceIds: (question.sourceIds || []).slice(0, 8).map((id) => String(id).slice(0, 80)),
      sourceQuote: String(question.sourceQuote || '').slice(0, 300),
      points: Number(question.points) || 1,
    }));
  } else {
    payload.cards = (artifact.cards || []).slice(0, SHARE_MAX_CARDS).map((card, index) => ({
      id: String(card.id || `card-${index + 1}`).slice(0, 80),
      front: String(card.front || '').slice(0, 300),
      back: String(card.back || '').slice(0, 800),
    }));
  }
  const json = JSON.stringify(payload);
  if (json.length > SHARE_MAX_JSON_CHARS) {
    return {
      ok: false,
      error: 'Das ist zu groß für einen Teilen-Code. Teile ein kleineres Quiz oder Kartenset.',
    };
  }
  const bytes = new TextEncoder().encode(json);
  const code = `${SHARE_PREFIX}${encodeBase64Url(bytes)}`;
  if (code.length > SHARE_MAX_CODE_CHARS) {
    return {
      ok: false,
      error: 'Das ist zu groß für einen Teilen-Code. Teile ein kleineres Quiz oder Kartenset.',
    };
  }
  return { ok: true, code, chars: code.length, jsonChars: json.length };
}

const SHARE_QUESTION_KEYS = [
  'id',
  'type',
  'topic',
  'prompt',
  'options',
  'correctIndex',
  'answer',
  'explanation',
  'sourceIds',
  'sourceQuote',
  'points',
];
const SHARE_CARD_KEYS = ['id', 'front', 'back'];
const SHARE_SOURCE_KEYS = ['id', 'title', 'kind', 'code'];

function validateSharePayload(value) {
  if (!isPlainObject(value) || value.v !== 1) return null;
  if (value.k !== 'quiz' && value.k !== 'cards') return null;
  if (!isStringWithin(value.t, 1, 200) || !isStringWithin(value.s, 0, 100)) return null;
  if (!isStringWithin(value.tp, 0, 160) || !isIsoTimestamp(value.c)) return null;
  if (!Array.isArray(value.src) || value.src.length > SHARE_MAX_SOURCES) return null;
  if (value.src.some((source) => !isPlainObject(source))) return null;
  if (!value.src.every((source) => hasOnlyKeys(source, SHARE_SOURCE_KEYS))) return null;
  if (
    !value.src.every(
      (source) =>
        isStringWithin(source.id, 1, 120) &&
        isStringWithin(source.title, 1, 200) &&
        (source.kind === 'material' || source.kind === 'note') &&
        isStringWithin(source.code || '', 0, 6),
    )
  ) {
    return null;
  }
  if (value.k === 'quiz') {
    if (!hasOnlyKeys(value, ['v', 'k', 't', 's', 'tp', 'src', 'c', 'q'])) return null;
    if (!Array.isArray(value.q) || value.q.length < 1 || value.q.length > SHARE_MAX_QUESTIONS) {
      return null;
    }
    const seen = new Set();
    for (const question of value.q) {
      if (!isPlainObject(question) || !hasOnlyKeys(question, SHARE_QUESTION_KEYS)) return null;
      if (question.type !== 'mc' && question.type !== 'open') return null;
      if (!isStringWithin(question.prompt, 1, 600)) return null;
      if (!isStringWithin(question.topic || '', 0, 80)) return null;
      if (!isStringWithin(question.id || '', 0, 80)) return null;
      if (!Array.isArray(question.options) || question.options.length > 6) return null;
      if (!question.options.every((option) => isStringWithin(option, 1, 220))) return null;
      if (!Number.isInteger(question.correctIndex)) return null;
      if (question.type === 'mc') {
        if (question.options.length < 2) return null;
        if (question.correctIndex < 0 || question.correctIndex >= question.options.length) return null;
      }
      if (!isStringWithin(question.answer || '', 0, 1200)) return null;
      if (question.type === 'open' && !String(question.answer || '').trim()) return null;
      if (!isStringWithin(question.explanation || '', 0, 600)) return null;
      if (!isStringWithin(question.sourceQuote || '', 0, 300)) return null;
      if (!Array.isArray(question.sourceIds) || question.sourceIds.length > 8) return null;
      if (!question.sourceIds.every((id) => isStringWithin(id, 1, 80))) return null;
      if (typeof question.points !== 'number' || !Number.isFinite(question.points)) return null;
      if (question.points < 0.5 || question.points > 10) return null;
      if (question.id) {
        if (seen.has(question.id)) return null;
        seen.add(question.id);
      }
    }
    return value;
  }
  if (!hasOnlyKeys(value, ['v', 'k', 't', 's', 'tp', 'src', 'c', 'cards'])) return null;
  if (!Array.isArray(value.cards) || value.cards.length < 1 || value.cards.length > SHARE_MAX_CARDS) {
    return null;
  }
  const seen = new Set();
  for (const card of value.cards) {
    if (!isPlainObject(card) || !hasOnlyKeys(card, SHARE_CARD_KEYS)) return null;
    if (!isStringWithin(card.id || '', 0, 80)) return null;
    if (!isStringWithin(card.front, 1, 300) || !isStringWithin(card.back, 1, 800)) return null;
    if (card.id) {
      if (seen.has(card.id)) return null;
      seen.add(card.id);
    }
  }
  return value;
}

/**
 * Reads a share code or link. Rejects wrong types, huge inputs, unknown keys,
 * bad Base64/UTF-8/JSON and secret-like content before touching app state.
 */
export function decodeShareCode(input, { now = nowIso() } = {}) {
  if (typeof input !== 'string') return { ok: false, error: SHARE_INVALID };
  const raw = input.trim();
  if (!raw) return { ok: false, error: 'Bitte füge einen Teilen-Code oder Link ein.' };
  if (raw.length > SHARE_MAX_INPUT_CHARS) return { ok: false, error: SHARE_TOO_LONG };
  let code = raw;
  if (/^https?:\/\//i.test(raw) || raw.startsWith('?') || raw.includes('material=')) {
    let url;
    try {
      url = new URL(raw, 'https://dayclear.invalid/');
    } catch {
      return { ok: false, error: SHARE_INVALID };
    }
    const values = url.searchParams.getAll('material');
    if (values.length !== 1) return { ok: false, error: SHARE_INVALID };
    code = String(values[0] || '').trim();
  }
  if (code.length > SHARE_MAX_CODE_CHARS) return { ok: false, error: SHARE_TOO_LONG };
  if (!code.startsWith(SHARE_PREFIX)) return { ok: false, error: SHARE_INVALID };
  const body = code.slice(SHARE_PREFIX.length);
  if (body.length < 8 || !/^[A-Za-z0-9_-]+$/.test(body)) {
    return { ok: false, error: SHARE_INVALID };
  }
  let json;
  try {
    const bytes = decodeBase64Url(body);
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, error: SHARE_INVALID };
  }
  if (json.length > SHARE_MAX_JSON_CHARS) return { ok: false, error: SHARE_TOO_LONG };
  const parsed = parsePublicJson(json, { maxChars: SHARE_MAX_JSON_CHARS, maxDepth: 14, maxNodes: 30000 });
  if (!parsed.ok) return { ok: false, error: SHARE_INVALID };
  if (containsSecretData(parsed.value, { maxDepth: 14, maxNodes: 30000 })) {
    return { ok: false, error: SHARE_INVALID };
  }
  const value = validateSharePayload(parsed.value);
  if (!value) return { ok: false, error: SHARE_INVALID };
  const sourceMaterials = value.src.map((source, index) => ({
    id: source.id,
    title: source.title,
    kind: source.kind,
    code: source.code || `M${index + 1}`,
  }));
  const rawArtifact = {
    id: learnId('lib'),
    kind: value.k,
    title: value.t,
    subjectId: '',
    subjectName: value.s,
    examId: null,
    topic: value.tp,
    sources: sourceMaterials,
    sourceHash: '',
    origin: 'shared',
    createdAt: value.c || now,
    updatedAt: now,
    noteId: null,
    cards:
      value.k === 'cards'
        ? value.cards.map((card, index) => ({
            id: card.id || `card-${index + 1}`,
            front: card.front,
            back: card.back,
            subjectId: '',
            examId: null,
            noteId: null,
            materialIds: [],
            box: 1,
            dueDate: '',
            reps: 0,
            lapses: 0,
            lastReviewedAt: null,
            createdAt: value.c || now,
            updatedAt: now,
          }))
        : [],
    questions:
      value.k === 'quiz'
        ? value.q.map((question, index) => ({
            id: question.id || `q-${index + 1}`,
            type: question.type,
            topic: question.topic || 'Allgemein',
            prompt: question.prompt,
            options: question.options || [],
            correctIndex: question.correctIndex,
            answer: question.answer || '',
            explanation: question.explanation || '',
            sourceIds: question.sourceIds || [],
            sourceQuote: question.sourceQuote || '',
            points: question.points,
          }))
        : [],
    tasks: [],
    durationMinutes: null,
    instructions: '',
  };
  const normalized = normalizeLearning({ library: [rawArtifact] }).library[0] || null;
  if (!normalized) return { ok: false, error: SHARE_INVALID };
  if (value.k === 'quiz' && !normalized.questions.length) {
    return { ok: false, error: SHARE_INVALID };
  }
  if (value.k === 'cards' && !normalized.cards.length) {
    return { ok: false, error: SHARE_INVALID };
  }
  return { ok: true, artifact: normalized };
}

export function buildShareLink(baseUrl, code) {
  if (!code) return '';
  try {
    const url = new URL(baseUrl || 'https://dayclear.invalid/');
    url.searchParams.set('material', code);
    url.hash = '';
    return url.toString();
  } catch {
    return `?material=${encodeURIComponent(code)}`;
  }
}

export function findDuplicateSharedArtifact(learning, artifact) {
  if (!artifact) return null;
  const fingerprint = artifactFingerprint(artifact);
  return (
    (learning?.library || []).find((entry) => artifactFingerprint(entry) === fingerprint) || null
  );
}

export function addSharedArtifact(learning, artifact) {
  const base = normalizeLearning(learning);
  const id = learnId('lib');
  const now = nowIso();
  // Imported cards get fresh ids so they can never collide with local cards.
  const cards = (artifact.cards || []).map((card) => ({
    ...card,
    id: learnId('card'),
    libraryId: id,
    subjectId: '',
    examId: null,
    noteId: null,
    materialIds: [],
    box: 1,
    dueDate: '',
    reps: 0,
    lapses: 0,
    lastReviewedAt: null,
    createdAt: now,
    updatedAt: now,
  }));
  const copy = {
    ...artifact,
    id,
    origin: 'shared',
    updatedAt: now,
    noteId: null,
    cards,
  };
  const next = {
    ...base,
    library: [copy, ...base.library].slice(0, LIBRARY_MAX_ARTIFACTS),
    cards: artifact.kind === 'cards' ? [...cards, ...base.cards] : base.cards,
  };
  return normalizeLearning(next);
}
