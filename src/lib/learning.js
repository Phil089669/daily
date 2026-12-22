/**
 * Pure helpers for the learning area (Lernen): subjects, exams, materials,
 * study notes, flashcards and spaced repetition. No React, no DOM, so the
 * same functions are used in the app and in the Node tests.
 */
import { addDays, dayDiff, formatShortDate, toDateKey } from './dates.js';
import { IS_PUBLIC_APP } from './appVariant.js';
import {
  normalizeGradeHistory,
  normalizeRubric,
  normalizeStoredGradeFields,
} from './grades.js';

export const SUBJECT_COLORS = [
  { id: 'blue', label: 'Blau' },
  { id: 'teal', label: 'Petrol' },
  { id: 'indigo', label: 'Indigo' },
  { id: 'violet', label: 'Violett' },
  { id: 'amber', label: 'Bernstein' },
  { id: 'sky', label: 'Himmelblau' },
];

export const SUBJECT_ICONS = [
  { id: 'book', label: 'Buch' },
  { id: 'calculator', label: 'Rechnen' },
  { id: 'atom', label: 'Physik' },
  { id: 'flask', label: 'Chemie' },
  { id: 'languages', label: 'Sprachen' },
  { id: 'landmark', label: 'Geschichte' },
  { id: 'globe', label: 'Erdkunde' },
  { id: 'code', label: 'Informatik' },
  { id: 'leaf', label: 'Biologie' },
  { id: 'palette', label: 'Kunst' },
  { id: 'music', label: 'Musik' },
  { id: 'scale', label: 'Recht' },
];

export const EXAM_TYPES = [
  { id: 'klassenarbeit', label: 'Klassenarbeit' },
  { id: 'test', label: 'Test' },
  { id: 'muendlich', label: 'Mündlich' },
  { id: 'praesentation', label: 'Präsentation' },
  { id: 'abschlusspruefung', label: 'Abschlussprüfung' },
];

export const DEFAULT_SUBJECT_COLOR = 'blue';
export const DEFAULT_SUBJECT_ICON = 'book';

export const BOX_INTERVALS = [1, 3, 7, 16, 35];
export const MAX_BOX = 5;

export const RATINGS = [
  { id: 'again', label: 'Nochmal' },
  { id: 'hard', label: 'Schwer' },
  { id: 'good', label: 'Gut' },
  { id: 'easy', label: 'Leicht' },
];

export const nowIso = () => new Date().toISOString();

export function formatCostUsd(value) {
  const number = Number(value) || 0;
  if (number === 0) return '0,00 $';
  if (number < 0.01) return `${number.toFixed(4).replace('.', ',')} $`;
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD' }).format(number);
}

/** Short cost line for AI results (the server's estimates are always approximate). */
export function costLine(estimate) {
  if (!estimate || estimate.costUsd === undefined) return '';
  return `KI-Kosten: etwa ${formatCostUsd(estimate.costUsd)}`;
}

/** Public AI state as returned by the server, reduced to what the learning UI needs. */
export function aiSummaryFromState(state) {
  const value = state && typeof state === 'object' ? state : {};
  const settings = value.settings || {};
  const providers = Array.isArray(value.providers) ? value.providers : [];
  const provider = providers.find((entry) => entry.id === settings.provider);
  const usage = value.usage || {};
  return {
    loading: false,
    offline: false,
    hasKey: Boolean(settings.hasKey),
    limitReached: Boolean(value.limitReached),
    providerName: provider?.name || settings.provider || 'Anbieter',
    model: settings.model || '',
    limitUsd: Number(settings.limitUsd) || 0,
    costUsd: Number(usage.costUsd) || 0,
    last: usage.last || null,
  };
}

export const EMPTY_AI_SUMMARY = {
  loading: true,
  offline: false,
  hasKey: false,
  limitReached: false,
  providerName: '',
  model: '',
  limitUsd: 0,
  costUsd: 0,
  last: null,
};

export function learnId(prefix = 'item') {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

/** Fast, deterministic content checksum (FNV-1a variants) for duplicate detection. */
export function contentChecksum(value) {
  const normalized = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let index = 0; index < normalized.length; index += 1) {
    const code = normalized.charCodeAt(index);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + index;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part = (number) => (number >>> 0).toString(16).padStart(8, '0');
  return `c1-${part(h1)}${part(h2)}`;
}

export function emptyLearning() {
  return {
    subjects: [],
    exams: [],
    materials: [],
    notes: [],
    cards: [],
    examSubjects: {},
    quizzes: [],
    missedQuestions: [],
    mockAttempts: [],
    library: [],
    plans: [],
    sessions: [],
    reviews: [],
    trainerTopics: [],
    trainerAttempts: [],
    trainerReviews: [],
  };
}

// ---------- Normalisation ----------

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cleanLine = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const cleanBlock = (value, max = 2000) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
const cleanIdList = (value, allowedIds = null) => {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    const id = cleanLine(item, 80);
    if (!id || out.includes(id)) continue;
    if (allowedIds && !allowedIds.has(id)) continue;
    out.push(id);
  }
  return out;
};
const isDateKey = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isValidDateKey = (value) => {
  if (!isDateKey(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && toDateKey(date) === value;
};
const dayKeyFromIso = (value) => {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : toDateKey(date);
};

function cleanStudySources(value) {
  if (!Array.isArray(value)) return [];
  const sources = [];
  const seen = new Set();
  for (const item of value) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    sources.push({
      id,
      title: cleanLine(item.title, 100) || 'Quelle',
      kind: item.kind === 'note' ? 'note' : 'material',
      code: cleanLine(item.code, 6) || `M${sources.length + 1}`,
    });
    if (sources.length >= 8) break;
  }
  return sources;
}

function normalizeNoteItem(raw, kind, allowedIds) {
  if (!isObject(raw)) return null;
  const base =
    kind === 'definition'
      ? { term: cleanLine(raw.term, 80), definition: cleanBlock(raw.definition, 800) }
      : kind === 'question'
        ? { question: cleanBlock(raw.question, 500), answer: cleanBlock(raw.answer, 1200) }
        : { text: cleanBlock(raw.text, 800) };
  if (kind === 'definition' && (!base.term || !base.definition)) return null;
  if (kind === 'question' && !base.question) return null;
  if (kind === 'point' && !base.text) return null;
  const supplement = raw.supplement === true;
  const sourceIds = supplement ? [] : cleanIdList(raw.sourceIds, allowedIds);
  return { ...base, sourceIds, supplement };
}

/** Makes learning data from localStorage safe to use (older or partial states). */
export function normalizeLearning(raw) {
  const base = emptyLearning();
  if (!isObject(raw)) return base;

  const seenSubjects = new Set();
  const subjects = [];
  for (const item of Array.isArray(raw.subjects) ? raw.subjects : []) {
    if (!isObject(item)) continue;
    const name = cleanLine(item.name, 40);
    const id = cleanLine(item.id, 80);
    if (!name || !id || seenSubjects.has(id)) continue;
    seenSubjects.add(id);
    const color = SUBJECT_COLORS.some((entry) => entry.id === item.color) ? item.color : DEFAULT_SUBJECT_COLOR;
    const icon = SUBJECT_ICONS.some((entry) => entry.id === item.icon) ? item.icon : DEFAULT_SUBJECT_ICON;
    subjects.push({
      id,
      name,
      color,
      icon,
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
    });
  }
  const subjectIds = new Set(subjects.map((subject) => subject.id));
  const subjectId = (value) => (subjectIds.has(value) ? value : '');

  const exams = [];
  for (const item of Array.isArray(raw.exams) ? raw.exams : []) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const title = cleanLine(item.title, 100);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? item.date : '';
    if (!id || !title || !date) continue;
    exams.push({
      id,
      title,
      subjectId: subjectId(item.subjectId),
      date,
      type: EXAM_TYPES.some((entry) => entry.id === item.type) ? item.type : 'klassenarbeit',
      note: cleanBlock(item.note, 600),
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
      source: 'local',
      externalId: null,
    });
  }

  const materials = [];
  for (const item of Array.isArray(raw.materials) ? raw.materials : []) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const title = cleanLine(item.title, 100);
    const kind = ['image', 'pdf', 'text'].includes(item.kind) ? item.kind : 'text';
    if (!id || !title) continue;
    const materialText = cleanBlock(item.text, 32000);
    materials.push({
      id,
      title,
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      kind,
      text: materialText,
      checksum: materialText ? contentChecksum(materialText) : '',
      fileChecksum: /^c1-[0-9a-f]{16}$/.test(item.fileChecksum || '') ? item.fileChecksum : '',
      fileId: /^[a-f0-9]{24}\.(jpg|png|webp|pdf)$/.test(item.fileId || '') ? item.fileId : null,
      fileName: cleanLine(item.fileName, 120),
      mime: cleanLine(item.mime, 60),
      size: Number(item.size) > 0 ? Number(item.size) : 0,
      textOrigin: ['ai', 'manual'].includes(item.textOrigin) ? item.textOrigin : 'none',
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
      source: 'local',
      externalId: null,
    });
  }
  const materialIds = new Set(materials.map((material) => material.id));

  const notes = [];
  for (const item of Array.isArray(raw.notes) ? raw.notes : []) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const title = cleanLine(item.title, 100);
    if (!id || !title) continue;
    const sourceMaterials = (Array.isArray(item.sourceMaterials) ? item.sourceMaterials : [])
      .filter((entry) => isObject(entry) && cleanLine(entry.id, 80))
      .slice(0, 8)
      .map((entry, index) => ({
        id: cleanLine(entry.id, 80),
        title: cleanLine(entry.title, 100) || 'Material',
        kind: entry.kind === 'note' ? 'note' : entry.kind === 'pdf' ? 'pdf' : entry.kind === 'image' ? 'image' : 'text',
        code: cleanLine(entry.code, 6) || `M${index + 1}`,
      }));
    const allowedSourceIds = new Set(sourceMaterials.map((entry) => entry.id));
    const manual = item.origin === 'manual';
    // AI notes: a statement without a valid source is always a marked supplement.
    const keepHonest = (entry) =>
      !manual && sourceMaterials.length > 0 && !entry.supplement && entry.sourceIds.length === 0
        ? { ...entry, supplement: true }
        : entry;
    const sections = (Array.isArray(item.sections) ? item.sections : [])
      .filter(isObject)
      .map((section, index) => ({
        heading: cleanLine(section.heading, 120) || `Abschnitt ${index + 1}`,
        points: (Array.isArray(section.points) ? section.points : [])
          .map((point) => normalizeNoteItem(point, 'point', allowedSourceIds))
          .filter(Boolean)
          .map(keepHonest),
      }))
      .filter((section) => section.points.length > 0);
    const definitions = (Array.isArray(item.definitions) ? item.definitions : [])
      .map((entry) => normalizeNoteItem(entry, 'definition', allowedSourceIds))
      .filter(Boolean)
      .map(keepHonest);
    const questions = (Array.isArray(item.questions) ? item.questions : [])
      .map((entry) => normalizeNoteItem(entry, 'question', allowedSourceIds))
      .filter(Boolean)
      .map(keepHonest);
    notes.push({
      id,
      title,
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      sourceMaterials,
      sections,
      definitions,
      questions,
      origin: manual ? 'manual' : 'ai',
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
    });
  }
  const noteIds = new Set(notes.map((note) => note.id));

  const cards = [];
  for (const item of Array.isArray(raw.cards) ? raw.cards : []) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const front = cleanBlock(item.front, 300);
    const back = cleanBlock(item.back, 800);
    if (!id || !front || !back) continue;
    const box = Math.min(MAX_BOX, Math.max(1, Math.round(Number(item.box) || 1)));
    cards.push({
      id,
      front,
      back,
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      noteId: noteIds.has(item.noteId) ? item.noteId : null,
      materialIds: cleanIdList(item.materialIds, materialIds),
      libraryId: cleanLine(item.libraryId, 80) || null,
      box,
      dueDate: /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate || '') ? item.dueDate : '',
      reps: Math.max(0, Math.round(Number(item.reps) || 0)),
      lapses: Math.max(0, Math.round(Number(item.lapses) || 0)),
      lastReviewedAt: item.lastReviewedAt || null,
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
      source: 'local',
      externalId: null,
    });
  }

  const examSubjects = {};
  if (isObject(raw.examSubjects)) {
    for (const [key, value] of Object.entries(raw.examSubjects)) {
      // "" is kept on purpose: it means "explicitly no subject" for an imported exam.
      if (key.startsWith('wu:') && (value === '' || subjectIds.has(value))) examSubjects[key] = value;
    }
  }

  // ---------- Schritt 2: Quiz, Probeklausur, Lernplan, Sitzungen, Verlauf ----------

  const cleanQuestion = (item, allowedSourceIds) => {
    if (!isObject(item)) return null;
    const type = item.type === 'open' ? 'open' : item.type === 'mc' ? 'mc' : '';
    const prompt = cleanBlock(item.prompt, 600);
    if (!type || !prompt) return null;
    let options = [];
    let correctIndex = -1;
    if (type === 'mc') {
      options = (Array.isArray(item.options) ? item.options : [])
        .map((option) => cleanLine(option, 220))
        .filter(Boolean)
        .slice(0, 6);
      correctIndex = Number.isInteger(Number(item.correctIndex)) ? Number(item.correctIndex) : -1;
      if (options.length < 2 || correctIndex < 0 || correctIndex >= options.length) return null;
    }
    const answer = cleanBlock(item.answer, 1200);
    if (type === 'open' && !answer) return null;
    return {
      type,
      topic: cleanLine(item.topic, 80) || 'Allgemein',
      prompt,
      options,
      correctIndex,
      answer,
      explanation: cleanBlock(item.explanation, 600),
      sourceIds: cleanIdList(item.sourceIds, allowedSourceIds),
      sourceQuote: cleanBlock(item.sourceQuote, 300),
      points: Math.min(10, Math.max(1, Math.round((Number(item.points) || (type === 'mc' ? 1 : 2)) * 2) / 2)),
    };
  };

  const quizzes = [];
  for (const item of (Array.isArray(raw.quizzes) ? raw.quizzes : []).slice(0, 80)) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    if (!id) continue;
    const sources = cleanStudySources(item.sources);
    const allowedSourceIds = new Set(sources.map((source) => source.id));
    const questions = [];
    for (const entry of Array.isArray(item.questions) ? item.questions : []) {
      const question = cleanQuestion(entry, allowedSourceIds);
      if (!question) continue;
      const correct = entry.correct === true;
      questions.push({
        id: cleanLine(entry.id, 80) || `q-${questions.length + 1}`,
        ...question,
        userAnswer: cleanBlock(entry.userAnswer, 1500),
        correct,
        earnedPoints: correct ? question.points : 0,
        ...(IS_PUBLIC_APP && entry.aiFeedback ? { aiFeedback: cleanBlock(entry.aiFeedback, 400) } : {}),
      });
      if (questions.length >= 20) break;
    }
    if (!questions.length) continue;
    const totalPoints = questions.reduce((sum, question) => sum + question.points, 0);
    const earnedPoints = questions.reduce((sum, question) => sum + question.earnedPoints, 0);
    quizzes.push({
      id,
      libraryId: cleanLine(item.libraryId, 80) || null,
      mode: cleanLine(item.mode, 24) || '',
      title: cleanLine(item.title, 100) || 'Quiz',
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      sources,
      questions,
      totalPoints,
      earnedPoints,
      createdAt: item.createdAt || item.completedAt || '',
      completedAt: item.completedAt || item.createdAt || '',
    });
  }

  const missedQuestions = [];
  for (const item of Array.isArray(raw.missedQuestions) ? raw.missedQuestions : []) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    if (!id) continue;
    const sources = cleanStudySources(item.sources);
    const allowedSourceIds = new Set(sources.map((source) => source.id));
    const question = cleanQuestion(item, allowedSourceIds);
    if (!question) continue;
    missedQuestions.push({
      id,
      quizId: cleanLine(item.quizId, 80) || null,
      ...question,
      sources,
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      wrongCount: Math.max(1, Math.round(Number(item.wrongCount) || 1)),
      dueDate: isValidDateKey(item.dueDate) ? item.dueDate : '',
      lastWrongAt: item.lastWrongAt || '',
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
    });
    if (missedQuestions.length >= 150) break;
  }

  const mockAttempts = [];
  for (const item of (Array.isArray(raw.mockAttempts) ? raw.mockAttempts : []).slice(0, 40)) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    if (!id) continue;
    const sources = cleanStudySources(item.sources);
    const allowedSourceIds = new Set(sources.map((source) => source.id));
    const tasks = [];
    for (const entry of Array.isArray(item.tasks) ? item.tasks : []) {
      if (!isObject(entry)) continue;
      const prompt = cleanBlock(entry.prompt, 1600);
      if (!prompt) continue;
      const maxPoints = Math.min(20, Math.max(0.5, Math.round((Number(entry.points) || 5) * 2) / 2));
      const rawEarned = Number(entry.earnedPoints);
      const earnedPoints = Number.isFinite(rawEarned)
        ? Math.min(maxPoints, Math.max(0, Math.round(rawEarned * 2) / 2))
        : 0;
      const baseTask = {
        id: cleanLine(entry.id, 20) || `T${tasks.length + 1}`,
        topic: cleanLine(entry.topic, 70) || 'Allgemein',
        prompt,
        points: maxPoints,
        answer: cleanBlock(entry.answer, 2500),
        explanation: cleanBlock(entry.explanation, 600),
        sourceIds: cleanIdList(entry.sourceIds, allowedSourceIds),
        sourceQuote: cleanBlock(entry.sourceQuote, 300),
        userAnswer: cleanBlock(entry.userAnswer, 2000),
        earnedPoints,
        feedback: cleanLine(entry.feedback, 320),
      };
      tasks.push({
        ...baseTask,
        ...(IS_PUBLIC_APP ? normalizeStoredGradeFields(entry, baseTask) : {}),
      });
    }
    if (!tasks.length) continue;
    mockAttempts.push({
      id,
      libraryId: cleanLine(item.libraryId, 80) || null,
      title: cleanLine(item.title, 100) || 'Probeklausur',
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      sources,
      tasks,
      totalPoints: tasks.reduce((sum, task) => sum + task.points, 0),
      earnedPoints: tasks.reduce((sum, task) => sum + task.earnedPoints, 0),
      durationMinutes: Math.min(180, Math.max(10, Math.round(Number(item.durationMinutes) || 45))),
      timeUsedSeconds: Math.min(12 * 3600, Math.max(0, Math.round(Number(item.timeUsedSeconds) || 0))),
      instructions: cleanBlock(item.instructions, 600),
      createdAt: item.createdAt || item.completedAt || '',
      completedAt: item.completedAt || item.createdAt || '',
    });
  }

  // ---------- Meine Materialien: dauerhaft gespeicherte KI-Ergebnisse ----------

  const library = [];
  const seenLibraryIds = new Set();
  for (const item of (Array.isArray(raw.library) ? raw.library : []).slice(0, 200)) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const kind = ['note', 'cards', 'quiz', 'mock'].includes(item.kind) ? item.kind : '';
    const title = cleanLine(item.title, 100);
    if (!id || !kind || !title || seenLibraryIds.has(id)) continue;
    const sources = cleanStudySources(item.sources);
    const allowedSourceIds = new Set(sources.map((source) => source.id));
    const record = {
      id,
      kind,
      title,
      subjectId: subjectId(item.subjectId),
      subjectName: cleanLine(item.subjectName, 40),
      examId: cleanLine(item.examId, 100) || null,
      topic: cleanLine(item.topic, 100),
      sources,
      sourceHash: cleanLine(item.sourceHash, 64),
      origin: item.origin === 'shared' ? 'shared' : 'ai',
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || item.createdAt || '',
      noteId: null,
      cards: [],
      questions: [],
      tasks: [],
      durationMinutes: null,
      instructions: '',
    };
    if (kind === 'note') {
      if (!noteIds.has(item.noteId)) continue;
      record.noteId = item.noteId;
    } else if (kind === 'cards') {
      for (const entry of (Array.isArray(item.cards) ? item.cards : []).slice(0, 120)) {
        if (!isObject(entry)) continue;
        const cardId = cleanLine(entry.id, 80);
        const front = cleanBlock(entry.front, 300);
        const back = cleanBlock(entry.back, 800);
        if (!cardId || !front || !back) continue;
        const box = Math.min(MAX_BOX, Math.max(1, Math.round(Number(entry.box) || 1)));
        record.cards.push({
          id: cardId,
          front,
          back,
          subjectId: subjectId(entry.subjectId),
          examId: cleanLine(entry.examId, 100) || null,
          noteId: noteIds.has(entry.noteId) ? entry.noteId : null,
          materialIds: cleanIdList(entry.materialIds, materialIds),
          libraryId: id,
          box,
          dueDate: isValidDateKey(entry.dueDate) ? entry.dueDate : '',
          reps: Math.max(0, Math.round(Number(entry.reps) || 0)),
          lapses: Math.max(0, Math.round(Number(entry.lapses) || 0)),
          lastReviewedAt: entry.lastReviewedAt || null,
          createdAt: entry.createdAt || record.createdAt,
          updatedAt: entry.updatedAt || record.updatedAt,
        });
      }
      if (!record.cards.length) continue;
    } else if (kind === 'quiz') {
      for (const entry of (Array.isArray(item.questions) ? item.questions : []).slice(0, 20)) {
        const question = cleanQuestion(entry, allowedSourceIds);
        if (!question) continue;
        record.questions.push({
          id: cleanLine(entry.id, 80) || `q-${record.questions.length + 1}`,
          ...question,
        });
      }
      if (!record.questions.length) continue;
    } else {
      for (const entry of (Array.isArray(item.tasks) ? item.tasks : []).slice(0, 20)) {
        if (!isObject(entry)) continue;
        const prompt = cleanBlock(entry.prompt, 1600);
        if (!prompt) continue;
        const maxPoints = Math.min(20, Math.max(0.5, Math.round((Number(entry.points) || 5) * 2) / 2));
        const baseTask = {
          id: cleanLine(entry.id, 20) || `T${record.tasks.length + 1}`,
          topic: cleanLine(entry.topic, 70) || 'Allgemein',
          prompt,
          points: maxPoints,
          answer: cleanBlock(entry.answer, 2500),
          explanation: cleanBlock(entry.explanation, 600),
          sourceIds: cleanIdList(entry.sourceIds, allowedSourceIds),
          sourceQuote: cleanBlock(entry.sourceQuote, 300),
        };
        record.tasks.push({
          ...baseTask,
          ...(IS_PUBLIC_APP && entry.criteria !== undefined
            ? { criteria: normalizeRubric(entry.criteria, baseTask) }
            : {}),
        });
      }
      if (!record.tasks.length) continue;
      record.durationMinutes = Math.min(180, Math.max(10, Math.round(Number(item.durationMinutes) || 45)));
      record.instructions = cleanBlock(item.instructions, 600);
    }
    seenLibraryIds.add(id);
    library.push(record);
  }

  const plans = [];
  for (const item of (Array.isArray(raw.plans) ? raw.plans : []).slice(0, 40)) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    if (!id || !isValidDateKey(item.examDate)) continue;
    const topics = [];
    for (const topic of Array.isArray(item.topics) ? item.topics : []) {
      const text = cleanLine(topic, 90);
      if (!text || topics.some((entry) => entry.toLowerCase() === text.toLowerCase())) continue;
      topics.push(text);
      if (topics.length >= 30) break;
    }
    if (!topics.length) continue;
    const entries = [];
    for (const entry of Array.isArray(item.entries) ? item.entries : []) {
      if (!isObject(entry) || !isValidDateKey(entry.date)) continue;
      const kind = ['learn', 'review', 'final'].includes(entry.kind) ? entry.kind : 'learn';
      const topic = cleanLine(entry.topic, 90) || 'Alle Themen';
      const entryId = cleanLine(entry.id, 80) || `entry-${entries.length + 1}`;
      const rawMinutes = Math.round(Number(entry.minutes) || 0);
      const minutes = rawMinutes >= 10 && rawMinutes <= 60 ? rawMinutes : 0;
      const rawStep = Math.round(Number(entry.step) || 0);
      const step = kind === 'review' && rawStep >= 1 && rawStep <= 3 ? rawStep : 0;
      entries.push({ id: entryId, date: entry.date, kind, topic, minutes, step });
      if (entries.length >= 600) break;
    }
    const cleanDates = (list) =>
      [...new Set((Array.isArray(list) ? list : []).filter(isValidDateKey))].slice(0, 90);
    plans.push({
      id,
      examId: cleanLine(item.examId, 100) || null,
      subjectId: subjectId(item.subjectId),
      examDate: item.examDate,
      topics,
      entries,
      pauseDates: cleanDates(item.pauseDates),
      skipDates: cleanDates(item.skipDates),
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
    });
  }

  const sessions = [];
  for (const item of (Array.isArray(raw.sessions) ? raw.sessions : []).slice(0, 500)) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const focusSeconds = Math.min(12 * 3600, Math.max(0, Math.round(Number(item.focusSeconds) || 0)));
    if (!id || focusSeconds < 1) continue;
    const endedAt = item.endedAt || item.startedAt || '';
    sessions.push({
      id,
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      startedAt: item.startedAt || endedAt,
      endedAt,
      day: isValidDateKey(item.day) ? item.day : dayKeyFromIso(endedAt),
      focusSeconds,
      breakSeconds: Math.min(6 * 3600, Math.max(0, Math.round(Number(item.breakSeconds) || 0))),
      rhythm: cleanLine(item.rhythm, 10) || 'off',
    });
  }

  // ---------- Prüfungstrainer: Themen, Aufgaben, Wiederholungen ----------

  const trainerTopics = [];
  const trainerTopicKeys = new Set();
  for (const item of (Array.isArray(raw.trainerTopics) ? raw.trainerTopics : []).slice(0, 600)) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const title = cleanLine(item.title, 90);
    const owner = subjectId(item.subjectId);
    if (!id || !title || !owner) continue;
    const key = `${owner}|${title.toLowerCase()}`;
    if (trainerTopicKeys.has(key)) continue;
    trainerTopicKeys.add(key);
    trainerTopics.push({
      id,
      subjectId: owner,
      title,
      source: ['manual', 'note', 'material', 'package'].includes(item.source)
        ? item.source
        : 'manual',
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
    });
    if (trainerTopics.length >= 400) break;
  }

  const trainerAttempts = [];
  for (const item of (Array.isArray(raw.trainerAttempts) ? raw.trainerAttempts : []).slice(0, 160)) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    const owner = subjectId(item.subjectId);
    const topic = cleanLine(item.topic, 80);
    const prompt = cleanBlock(item.prompt, 1600);
    if (!id || !owner || !topic || !prompt) continue;
    const sources = cleanStudySources(item.sources);
    const allowedSourceIds = new Set(sources.map((source) => source.id));
    const maxPoints = Math.min(20, Math.max(0.5, Math.round((Number(item.points) || 5) * 2) / 2));
    const rawEarned = Number(item.earnedPoints);
    const earnedPoints = Number.isFinite(rawEarned)
      ? Math.min(maxPoints, Math.max(0, Math.round(rawEarned * 2) / 2))
      : 0;
    const baseRecord = {
      id,
      runId: cleanLine(item.runId, 80) || id,
      subjectId: owner,
      mode: item.mode === 'full' ? 'full' : 'single',
      title: cleanLine(item.title, 100) || topic,
      topic,
      prompt,
      points: maxPoints,
      answer: cleanBlock(item.answer, 2500),
      explanation: cleanBlock(item.explanation, 600),
      sourceIds: cleanIdList(item.sourceIds, allowedSourceIds),
      sourceQuote: cleanBlock(item.sourceQuote, 300),
      sources,
      userAnswer: cleanBlock(item.userAnswer, 2000),
      earnedPoints,
      feedback: cleanLine(item.feedback, 320),
      missing: cleanLine(item.missing, 300),
      repeat: cleanLine(item.repeat, 300),
      durationMinutes: Math.min(180, Math.max(5, Math.round(Number(item.durationMinutes) || 5))),
      timeUsedSeconds: Math.min(12 * 3600, Math.max(0, Math.round(Number(item.timeUsedSeconds) || 0))),
      createdAt: item.createdAt || item.completedAt || '',
      completedAt: item.completedAt || item.createdAt || '',
    };
    trainerAttempts.push({
      ...baseRecord,
      ...(IS_PUBLIC_APP ? normalizeStoredGradeFields(item, baseRecord) : {}),
    });
  }

  const trainerReviews = [];
  const trainerReviewKeys = new Set();
  for (const item of (Array.isArray(raw.trainerReviews) ? raw.trainerReviews : []).slice(0, 200)) {
    if (!isObject(item)) continue;
    const owner = subjectId(item.subjectId);
    const topic = cleanLine(item.topic, 80);
    if (!owner || !topic) continue;
    const key = `${owner}|${topic.toLowerCase()}`;
    if (trainerReviewKeys.has(key)) continue;
    trainerReviewKeys.add(key);
    const rawStep = Math.round(Number(item.step) || 1);
    const rawPct = Number(item.lastPct);
    trainerReviews.push({
      id: cleanLine(item.id, 80) || `treview-${trainerReviews.length + 1}`,
      subjectId: owner,
      topic,
      step: Math.min(3, Math.max(1, rawStep)),
      nextDueDate: isValidDateKey(item.nextDueDate) ? item.nextDueDate : '',
      lastPct: Number.isFinite(rawPct) ? Math.min(100, Math.max(0, Math.round(rawPct))) : null,
      lastAttemptAt: item.lastAttemptAt || '',
      updatedAt: item.updatedAt || '',
    });
  }

  const reviews = [];
  for (const item of Array.isArray(raw.reviews) ? raw.reviews : []) {
    if (!isObject(item)) continue;
    const id = cleanLine(item.id, 80);
    if (!id || !RATINGS.some((rating) => rating.id === item.rating)) continue;
    const at = item.at || '';
    const day = isValidDateKey(item.day) ? item.day : dayKeyFromIso(at);
    if (!day) continue;
    reviews.push({
      id,
      cardId: cleanLine(item.cardId, 80) || '',
      subjectId: subjectId(item.subjectId),
      examId: cleanLine(item.examId, 100) || null,
      rating: item.rating,
      at,
      day,
    });
  }

  const result = {
    subjects,
    exams,
    materials,
    notes,
    cards,
    examSubjects,
    quizzes,
    missedQuestions,
    mockAttempts,
    library,
    plans,
    sessions,
    reviews: reviews.slice(-2000),
    trainerTopics,
    trainerAttempts,
    trainerReviews,
  };
  if (IS_PUBLIC_APP && Array.isArray(raw.gradeHistory)) {
    result.gradeHistory = normalizeGradeHistory(raw.gradeHistory);
  }
  return result;
}

// ---------- Subjects & labels ----------

export function subjectById(learning, id) {
  return (learning?.subjects || []).find((subject) => subject.id === id) || null;
}

export function examTypeLabel(type) {
  return EXAM_TYPES.find((entry) => entry.id === type)?.label || 'Arbeit';
}

export function materialKindLabel(kind) {
  if (kind === 'image') return 'Foto';
  if (kind === 'pdf') return 'PDF';
  if (kind === 'note') return 'Lernzettel';
  return 'Text';
}

export function formatFileSize(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

// ---------- Exams (own + WebUntis) ----------

/** Stable synthetic id for an exam that was imported from WebUntis. */
export function webuntisExamRef(event) {
  if (!isObject(event) || event.source !== 'webuntis') return null;
  const externalId = String(event.externalId || '');
  return externalId.startsWith('webuntis:exam:') ? `wu:${externalId}` : null;
}

export function inferExamType(text) {
  const value = String(text || '').toLowerCase();
  if (/(abschlussprüfung|abschlusspruefung)/.test(value)) return 'abschlusspruefung';
  if (/(klassenarbeit|klausur|schularbeit|schriftlich)/.test(value)) return 'klassenarbeit';
  if (/(mündlich|muendlich|oral|abfrage)/.test(value)) return 'muendlich';
  if (/(präsentation|praesentation|referat|vortrag)/.test(value)) return 'praesentation';
  if (/(\btest\b|stehgreif|kurztest|lernkontrolle)/.test(value)) return 'test';
  return '';
}

export function guessSubjectId(event, subjects) {
  const haystack = `${event?.title || ''} ${event?.note || ''}`.toLowerCase();
  if (!haystack.trim()) return '';
  let best = null;
  for (const subject of subjects || []) {
    const name = String(subject.name || '').trim().toLowerCase();
    if (name.length < 3) continue;
    if (haystack.includes(name) && (!best || name.length > best.name.length)) {
      best = { id: subject.id, name };
    }
  }
  return best ? best.id : '';
}

/**
 * All exams: own entries plus WebUntis exams. WebUntis exams get the subject
 * from learning.examSubjects (manual choice) or, if empty, from the subject
 * name found in title/notiz. They are never edited or deleted here.
 */
export function getAllExams(state) {
  const learning = normalizeLearning(state?.learning);
  const local = learning.exams.map((exam) => {
    const subject = learning.subjects.find((entry) => entry.id === exam.subjectId) || null;
    const rawTitle = String(exam.title || '').replace(/^Arbeit:\s*/i, '').trim();
    // Older profiles stored every setup exam as just "Abschlussprüfung".
    const title =
      /^abschlussprüfung$/i.test(rawTitle) && subject?.name
        ? `Abschlussprüfung ${subject.name}`
        : exam.title;
    return {
      ...exam,
      title,
      imported: false,
      refId: exam.id,
      subjectAuto: false,
    };
  });
  const imported = [];
  const seen = new Set();
  for (const event of Array.isArray(state?.events) ? state.events : []) {
    const refId = webuntisExamRef(event);
    if (!refId || seen.has(refId)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event.date || '')) continue;
    seen.add(refId);
    const hasMapping = Object.hasOwn(learning.examSubjects, refId);
    const mapped = learning.examSubjects[refId];
    const explicit = learning.subjects.some((subject) => subject.id === mapped) ? mapped : '';
    const automatic = explicit || hasMapping ? '' : guessSubjectId(event, learning.subjects);
    imported.push({
      id: refId,
      refId,
      imported: true,
      eventId: event.id || null,
      externalId: event.externalId,
      title: cleanLine(event.title, 110) || 'Arbeit',
      date: event.date,
      type: inferExamType(`${event.title || ''} ${event.note || ''}`),
      note: cleanBlock(event.note, 600),
      subjectId: explicit || automatic,
      subjectAuto: !explicit && !hasMapping && Boolean(automatic),
    });
  }
  return [...local, ...imported];
}

export function sortExamsByDate(list) {
  return [...list].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'de'));
}

/** Countdown for an exam date relative to today. */
export function examCountdown(date, today) {
  const days = dayDiff(date, today);
  if (days < 0) return { days, past: true, long: 'Vorbei', short: 'Vorbei', urgent: false, near: false };
  const long = days === 0 ? 'Heute' : days === 1 ? 'Morgen' : `in ${days} Tagen`;
  const short = days === 0 ? 'Heute' : days === 1 ? 'Morgen' : `${days} Tage`;
  return { days, past: false, long, short, urgent: days <= 3, near: days <= 7 };
}

export function examDisplayTitle(exam, subjectName = '') {
  const title = String(exam?.title || '').replace(/^Arbeit:\s*/i, '').trim() || 'Arbeit';
  const subject = String(subjectName || '').trim();
  if (subject && /^abschlussprüfung$/i.test(title)) return `Abschlussprüfung ${subject}`;
  return title;
}

// ---------- Materials ----------

export function materialsForExam(learning, exam) {
  if (!exam) return [];
  const refId = exam.refId || exam.id;
  return (learning?.materials || []).filter(
    (material) => material.examId === refId || material.examId === exam.id,
  );
}

/**
 * Materials that can feed a study note or cards for a subject/exam:
 * materials of the exam plus materials of the subject without an exam.
 */
export function materialsForScope(learning, subjectId, examRefId = '') {
  return (learning?.materials || []).filter((material) => {
    if (material.subjectId !== subjectId) return false;
    if (!examRefId) return true;
    return !material.examId || material.examId === examRefId;
  });
}

// ---------- Study notes ----------

export function noteStats(note) {
  const sections = Array.isArray(note?.sections) ? note.sections : [];
  return {
    sections: sections.length,
    points: sections.reduce((sum, section) => sum + (section.points?.length || 0), 0),
    definitions: note?.definitions?.length || 0,
    questions: note?.questions?.length || 0,
  };
}

/** Short grammar-safe summary of a note, e.g. "1 Abschnitt · 2 Kernpunkte". */
export function noteStatsText(note) {
  const stats = noteStats(note);
  const count = (value, one, many) => `${value} ${value === 1 ? one : many}`;
  return [
    count(stats.sections, 'Abschnitt', 'Abschnitte'),
    count(stats.points, 'Kernpunkt', 'Kernpunkte'),
    count(stats.definitions, 'Definition', 'Definitionen'),
    count(stats.questions, 'Frage', 'Fragen'),
  ].join(' · ');
}

export function noteHasContent(note) {
  const stats = noteStats(note);
  return stats.points + stats.definitions + stats.questions > 0;
}

export function noteSourceCode(note, materialId) {
  const hit = (note?.sourceMaterials || []).find((source) => source.id === materialId);
  return hit?.code || '';
}

/** Text of a study note as a single source for flashcard generation. */
export function flattenNoteText(note) {
  const lines = [String(note?.title || 'Lernzettel')];
  for (const section of note?.sections || []) {
    lines.push('', `## ${section.heading}`);
    for (const point of section.points || []) {
      const source = point.supplement
        ? 'Ergänzung'
        : (point.sourceIds || []).map((id) => noteSourceCode(note, id)).filter(Boolean).join(', ');
      lines.push(`- ${point.text}${source ? ` [${source}]` : ''}`);
    }
  }
  if (note?.definitions?.length) {
    lines.push('', '## Definitionen');
    for (const entry of note.definitions) {
      const source = entry.supplement
        ? 'Ergänzung'
        : (entry.sourceIds || []).map((id) => noteSourceCode(note, id)).filter(Boolean).join(', ');
      lines.push(`- ${entry.term}: ${entry.definition}${source ? ` [${source}]` : ''}`);
    }
  }
  if (note?.questions?.length) {
    lines.push('', '## Prüfungsfragen');
    for (const entry of note.questions) {
      const source = entry.supplement
        ? 'Ergänzung'
        : (entry.sourceIds || []).map((id) => noteSourceCode(note, id)).filter(Boolean).join(', ');
      lines.push(`- Frage: ${entry.question}${entry.answer ? ` Antwort: ${entry.answer}` : ''}${source ? ` [${source}]` : ''}`);
    }
  }
  return lines.join('\n').trim();
}

/** Normalises a note draft before it is saved; sources must exist in the note. */
export function normalizeNoteDraft(note) {
  const sourceMaterials = (Array.isArray(note.sourceMaterials) ? note.sourceMaterials : []).map((entry) => ({ ...entry }));
  const allowed = new Set(sourceMaterials.map((entry) => entry.id));
  const hasSources = sourceMaterials.length > 0;
  const cleanItem = (item) => {
    let sourceIds = cleanIdList(item.sourceIds, allowed);
    let supplement = item.supplement === true;
    if (supplement) sourceIds = [];
    else if (hasSources && sourceIds.length === 0) supplement = true;
    return { ...item, sourceIds, supplement };
  };
  return {
    id: note.id || learnId('note'),
    title: cleanLine(note.title, 90) || 'Lernzettel',
    subjectId: note.subjectId || '',
    examId: note.examId || null,
    sourceMaterials,
    origin: note.origin === 'manual' ? 'manual' : 'ai',
    sections: (note.sections || [])
      .map((section, index) => ({
        heading: cleanLine(section.heading, 120) || `Abschnitt ${index + 1}`,
        points: (section.points || [])
          .map((point) => ({ ...cleanItem(point), text: cleanBlock(point.text, 800) }))
          .filter((point) => point.text),
      }))
      .filter((section) => section.points.length > 0),
    definitions: (note.definitions || [])
      .map((entry) => ({
        ...cleanItem(entry),
        term: cleanLine(entry.term, 80),
        definition: cleanBlock(entry.definition, 800),
      }))
      .filter((entry) => entry.term && entry.definition),
    questions: (note.questions || [])
      .map((entry) => ({
        ...cleanItem(entry),
        question: cleanBlock(entry.question, 500),
        answer: cleanBlock(entry.answer, 1200),
      }))
      .filter((entry) => entry.question),
    createdAt: note.createdAt || '',
    updatedAt: note.updatedAt || '',
  };
}

// ---------- Flashcards & spaced repetition ----------

export function clampBox(value) {
  return Math.min(MAX_BOX, Math.max(1, Math.round(Number(value) || 1)));
}

export function isCardDue(card, today) {
  return !card?.dueDate || card.dueDate <= today;
}

export function dueCards(cards, today) {
  return (cards || []).filter((card) => isCardDue(card, today));
}

export function previewRating(card, rating) {
  const box = clampBox(card?.box);
  if (rating === 'again') return { box: 1, days: 0 };
  if (rating === 'hard') return { box, days: BOX_INTERVALS[box - 1] };
  if (rating === 'easy') {
    const next = Math.min(MAX_BOX, box + 2);
    return { box: next, days: BOX_INTERVALS[next - 1] };
  }
  const next = Math.min(MAX_BOX, box + 1);
  return { box: next, days: BOX_INTERVALS[next - 1] };
}

export function previewIntervalDays(card, rating) {
  return previewRating(card, rating).days;
}

export function intervalHint(card, rating) {
  if (rating === 'again') return 'heute erneut';
  const days = previewIntervalDays(card, rating);
  return days === 1 ? 'in 1 Tag' : `in ${days} Tagen`;
}

/** Leitner-style review: again -> box 1 today, hard stays, good +1, easy +2. */
export function scheduleCard(card, rating, today, now = new Date().toISOString()) {
  const plan = previewRating(card, rating);
  return {
    ...card,
    box: plan.box,
    dueDate: addDays(today, plan.days),
    reps: (Number(card?.reps) || 0) + 1,
    lapses: (Number(card?.lapses) || 0) + (rating === 'again' ? 1 : 0),
    lastReviewedAt: now,
    updatedAt: now,
  };
}

export function cardDueLabel(card, today) {
  if (!card?.dueDate) return { text: 'Fällig', due: true, overdue: false };
  const diff = dayDiff(card.dueDate, today);
  if (diff < 0) return { text: `Überfällig · ${formatShortDate(card.dueDate)}`, due: true, overdue: true };
  if (diff === 0) return { text: 'Heute fällig', due: true, overdue: false };
  if (diff === 1) return { text: 'Morgen fällig', due: false, overdue: false };
  return { text: `Wiederholen am ${formatShortDate(card.dueDate)}`, due: false, overdue: false };
}

/** Human-readable source labels for a card (note title and/or material titles). */
export function cardSourceLabels(card, learning) {
  const labels = [];
  const notes = learning?.notes || [];
  const materials = learning?.materials || [];
  const note = card?.noteId ? notes.find((entry) => entry.id === card.noteId) : null;
  if (note) labels.push(`Lernzettel: ${note.title}`);
  for (const id of card?.materialIds || []) {
    const material = materials.find((entry) => entry.id === id);
    if (material) labels.push(material.title);
    else {
      const fromNote = note?.sourceMaterials?.find((entry) => entry.id === id);
      if (fromNote) labels.push(fromNote.title);
    }
  }
  return [...new Set(labels)];
}

export function cardSourceIds(card) {
  const ids = [];
  if (card?.noteId) ids.push(card.noteId);
  for (const id of card?.materialIds || []) if (!ids.includes(id)) ids.push(id);
  return ids;
}

/** Short text preview for a material card. */
export function textPreview(text, max = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}
