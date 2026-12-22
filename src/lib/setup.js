/**
 * Pure helpers for the first-start setup wizard.
 * No React, no DOM: the wizard, TodayView and the Node tests share these.
 */
import {
  DEFAULT_SUBJECT_COLOR,
  DEFAULT_SUBJECT_ICON,
  examCountdown,
  normalizeLearning,
} from './learning.js';

/** Adjustable subject suggestion for grade 10. One tap adds a subject. */
export const GRADE10_SUBJECTS = [
  { name: 'Mathematik', color: 'blue', icon: 'calculator' },
  { name: 'Deutsch', color: 'violet', icon: 'book' },
  { name: 'Englisch', color: 'sky', icon: 'languages' },
  { name: 'Physik', color: 'teal', icon: 'atom' },
  { name: 'Chemie', color: 'amber', icon: 'flask' },
  { name: 'Biologie', color: 'indigo', icon: 'leaf' },
  { name: 'Geschichte', color: 'amber', icon: 'landmark' },
  { name: 'Politik', color: 'indigo', icon: 'scale' },
  { name: 'Erdkunde', color: 'teal', icon: 'globe' },
  { name: 'Informatik', color: 'blue', icon: 'code' },
];

const SUBJECT_COLOR_CYCLE = ['blue', 'violet', 'sky', 'teal', 'amber', 'indigo'];

function defaultMakeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanLine(value, max = 40) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** First name only; whitespace collapsed, max 40 characters. */
export function normalizeFirstName(value) {
  return cleanLine(value, 40);
}

/** Subject name from the wizard's custom field or exam row. */
export function normalizeSubjectName(value) {
  return cleanLine(value, 40);
}

/** Real calendar date in YYYY-MM-DD form. */
export function isValidSetupDate(value) {
  const text = String(value || '');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/**
 * Validation for the exam step. Completely empty rows are allowed (the step
 * can be skipped); half-filled or past rows return a calm German message.
 */
export function validateSetupExams(exams, today) {
  const list = Array.isArray(exams) ? exams : [];
  for (const row of list) {
    const subject = normalizeSubjectName(row?.subject ?? row?.subjectName);
    const date = String(row?.date || '').trim();
    if (!subject && !date) continue;
    if (!subject) return 'Bitte wähle für jede Prüfung ein Fach.';
    if (!date || !isValidSetupDate(date)) return 'Bitte wähle für jede Prüfung ein gültiges Datum.';
    if (today && date < today) return 'Das Datum der Prüfung muss heute oder später sein.';
  }
  return '';
}

/**
 * Applies the wizard result to the existing store without touching other
 * content. Subjects are reused by name (case-insensitive), missing exam
 * subjects are created so every exam has a subject.
 */
export function buildSetupChanges(previous, setup = {}, { now = new Date(), makeId = defaultMakeId } = {}) {
  const date = now instanceof Date ? now : new Date(now);
  const iso = Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  const current = normalizeLearning(previous?.learning);
  const subjects = [...current.subjects];
  const exams = [...current.exams];
  const usedIds = new Set([...subjects.map((subject) => subject.id), ...exams.map((exam) => exam.id)]);

  const nextId = (prefix) => {
    let id = makeId(prefix);
    let guard = 0;
    while (usedIds.has(id) && guard < 20) {
      id = makeId(prefix);
      guard += 1;
    }
    usedIds.add(id);
    return id;
  };

  const ensureSubject = (rawName) => {
    const name = normalizeSubjectName(rawName);
    if (!name) return null;
    const existing = subjects.find(
      (subject) => String(subject.name || '').trim().toLowerCase() === name.toLowerCase(),
    );
    if (existing) return existing;
    const suggestion = GRADE10_SUBJECTS.find(
      (entry) => entry.name.toLowerCase() === name.toLowerCase(),
    );
    const record = {
      id: nextId('subject'),
      name,
      color:
        suggestion?.color ||
        SUBJECT_COLOR_CYCLE[subjects.length % SUBJECT_COLOR_CYCLE.length] ||
        DEFAULT_SUBJECT_COLOR,
      icon: suggestion?.icon || DEFAULT_SUBJECT_ICON,
      createdAt: iso,
      updatedAt: iso,
    };
    subjects.push(record);
    return record;
  };

  const subjectNames = Array.isArray(setup?.subjectNames) ? setup.subjectNames : [];
  for (const name of subjectNames) ensureSubject(name);

  const examRows = Array.isArray(setup?.exams) ? setup.exams : [];
  for (const row of examRows) {
    const subjectName = normalizeSubjectName(row?.subject ?? row?.subjectName);
    const examDate = String(row?.date || '').trim();
    if (!subjectName || !isValidSetupDate(examDate)) continue;
    const subject = ensureSubject(subjectName);
    if (!subject) continue;
    exams.push({
      id: nextId('exam'),
      title: `Abschlussprüfung ${subject.name}`,
      subjectId: subject.id,
      date: examDate,
      type: 'abschlusspruefung',
      note: '',
      createdAt: iso,
      updatedAt: iso,
      source: 'local',
      externalId: null,
    });
  }

  return {
    meta: {
      ...(previous?.meta || {}),
      ownerName: normalizeFirstName(setup?.name),
      onboardingDone: true,
    },
    learning: { ...current, subjects, exams },
  };
}

/**
 * Calm countdown label for the start page, e.g. "Bis Mathe: 34 Tage".
 * Today is "heute", tomorrow "1 Tag"; past dates stay honest ("vorbei").
 */
export function examCountdownTitle(exam, subjectOrName, today) {
  if (!exam || !exam.date) return '';
  const rawName =
    typeof subjectOrName === 'string' ? subjectOrName : subjectOrName?.name;
  const name = normalizeSubjectName(rawName) || 'Prüfung';
  const countdown = examCountdown(exam.date, today);
  if (countdown.past) return `Bis ${name}: vorbei`;
  const span =
    countdown.days === 0
      ? 'heute'
      : countdown.days === 1
        ? '1 Tag'
        : `${countdown.days} Tage`;
  return `Bis ${name}: ${span}`;
}
