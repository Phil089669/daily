/**
 * Public exam-day helpers.
 *
 * Pure functions only: exam selection/countdown, exam-day checklist, real
 * exam result in the grade history (without practiced tasks) and the quiet
 * next-day closure. No AI, no network, no invented numbers.
 */
import { addDays, dayDiff, fromDateKey, toDateKey } from '../../src/lib/dates.js';
import { appendGradeHistory } from '../../src/lib/grades.js';
import { examDisplayTitle, getAllExams, normalizeLearning } from '../../src/lib/learning.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const cleanLine = (value, max = 80) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

export function isValidExamDateKey(value) {
  if (!DATE_RE.test(String(value || ''))) return false;
  const [year, month, day] = String(value).split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function cleanDateKey(value) {
  return isValidExamDateKey(value) ? String(value) : '';
}

// ---------------------------------------------------------------------------
// Exams and countdown
// ---------------------------------------------------------------------------

function examSubjectName(learning, exam) {
  const subjects = learning.subjects || [];
  const byId = exam.subjectId
    ? subjects.find((subject) => subject.id === exam.subjectId) || null
    : null;
  const raw = cleanLine(exam.subjectName, 60);
  const byName = raw
    ? subjects.find((subject) => subject.name.toLowerCase() === raw.toLowerCase()) || null
    : null;
  const title = examDisplayTitle(exam, byId?.name || raw || '');
  const subject = byId?.name || byName?.name || raw;
  return {
    subjectId: byId?.id || byName?.id || exam.subjectId || '',
    subjectName: subject || title || 'Prüfung',
    title,
  };
}

/**
 * All exams relevant for the public start page: own/imported exams from
 * learning plus exam dates from active study plans. The same subject and date
 * counts once, even if an exam and its plan both exist.
 */
export function collectExamEntries(state) {
  const safeState = state && typeof state === 'object' ? state : {};
  const learning = normalizeLearning(safeState.learning || {});
  const entries = [];
  const seenKeys = new Set();
  const seenIds = new Set();

  const add = (item) => {
    const date = cleanDateKey(item.date);
    if (!date) return;
    const subjectName = cleanLine(item.subjectName, 60);
    const subjectId = cleanLine(item.subjectId, 64);
    if (!subjectName && !subjectId) return;
    const key = subjectId
      ? `${subjectId}|${date}`
      : `${subjectName.toLowerCase()}|${date}`;
    if (seenKeys.has(key)) return;
    const id = cleanLine(item.id, 100);
    if (id && seenIds.has(id)) return;
    seenKeys.add(key);
    if (id) seenIds.add(id);
    entries.push({
      id: id || `exam-${date}`,
      examId: cleanLine(item.examId || item.id, 100),
      date,
      subjectId,
      subjectName,
      title: cleanLine(item.title, 110) || (subjectName ? `Prüfung ${subjectName}` : 'Prüfung'),
      source: item.source || 'local',
    });
  };

  for (const exam of getAllExams(safeState)) {
    const names = examSubjectName(learning, exam);
    add({
      id: exam.id || exam.refId,
      examId: exam.refId || exam.id,
      date: exam.date,
      subjectId: names.subjectId,
      subjectName: names.subjectName,
      title: names.title,
      source: exam.imported ? 'webuntis' : 'local',
    });
  }

  for (const plan of learning.plans || []) {
    if (!plan || !plan.examDate) continue;
    const subject = (learning.subjects || []).find((item) => item.id === plan.subjectId) || null;
    const knownExam = (learning.exams || []).find(
      (exam) => plan.examId && (exam.id === plan.examId || exam.refId === plan.examId),
    );
    const subjectName = subject?.name || '';
    if (!subjectName) continue;
    add({
      id: plan.id,
      examId: plan.examId || knownExam?.id || plan.id,
      date: plan.examDate,
      subjectId: plan.subjectId || '',
      subjectName,
      title: knownExam ? examDisplayTitle(knownExam, subjectName) : `Prüfung ${subjectName}`,
      source: 'plan',
    });
  }

  // Same-day exams keep the order in which they were added (setup order),
  // so "Heute 2 Prüfungen: Mathematik, Englisch" stays readable.
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}

function entrySubjectLabel(entry) {
  return cleanLine(entry?.subjectName, 60) || cleanLine(entry?.title, 110) || 'Prüfung';
}

/**
 * Calm countdown for the next exam. Past exams are ignored. With several
 * subjects the nearest one wins; ties sort by subject name.
 */
export function examCountdownInfo(state, today) {
  const todayKey = cleanDateKey(today) || toDateKey(new Date());
  const entries = collectExamEntries(state);
  const upcoming = entries.filter((entry) => entry.date >= todayKey);
  if (!upcoming.length) {
    return { status: 'none', exam: null, days: null, subjectName: '', subjectNames: [], examsToday: [], text: '' };
  }
  const exam = upcoming[0];
  const days = Math.max(0, dayDiff(exam.date, todayKey));
  const todayEntries = days === 0 ? entries.filter((entry) => entry.date === todayKey) : [];
  const subjectNames =
    days === 0 ? todayEntries.map((entry) => entrySubjectLabel(entry)) : [entrySubjectLabel(exam)];
  const subjectName = subjectNames[0] || entrySubjectLabel(exam);
  const text =
    days === 0
      ? todayEntries.length > 1
        ? `Heute ${todayEntries.length} Prüfungen: ${subjectNames.join(', ')}`
        : `Heute Prüfung: ${subjectName}`
      : `Noch ${days} ${days === 1 ? 'Tag' : 'Tage'} bis ${subjectName}`;
  return {
    status: days === 0 ? 'today' : 'upcoming',
    exam,
    days,
    subjectName,
    subjectNames,
    examsToday: todayEntries,
    text,
  };
}

/** Exam-day details, or null on every other day. */
export function examDayInfo(state, today) {
  const todayKey = cleanDateKey(today);
  if (!todayKey) return null;
  const info = examCountdownInfo(state, todayKey);
  if (info.status !== 'today' || !info.exam) return null;
  const examsToday = info.examsToday.length
    ? info.examsToday
    : collectExamEntries(state).filter((entry) => entry.date === todayKey);
  return {
    date: todayKey,
    exam: info.exam,
    exams: examsToday,
    subjects: examsToday.map((entry) => entrySubjectLabel(entry)),
    subjectId: info.exam.subjectId,
    subjectName: info.exam.subjectName,
    title: info.exam.title,
    examsToday,
    text: info.text,
  };
}

export function isExamDay(state, today) {
  return Boolean(examDayInfo(state, today));
}

// ---------------------------------------------------------------------------
// Exam-day checklist (4 calm steps)
// ---------------------------------------------------------------------------

export const EXAM_DAY_STEPS = Object.freeze([
  Object.freeze({
    id: 'review',
    title: 'Was noch einmal ansehen',
    sentence: 'Lies nur die wichtigsten Begriffe und eine Formel in Ruhe durch.',
  }),
  Object.freeze({
    id: 'bring',
    title: 'Was mitnehmen',
    sentence: 'Pack Schreibzeug, Ausweis und etwas Wasser ein.',
  }),
  Object.freeze({
    id: 'leave',
    title: 'Wann los',
    sentence: 'Starte lieber fünf Minuten früher und plane den Weg ruhig ein.',
  }),
  Object.freeze({
    id: 'calm',
    title: 'Wie ruhig bleiben',
    sentence: 'Atme langsam ein und aus und beginn dann mit der ersten Aufgabe.',
  }),
]);

const STEP_IDS = EXAM_DAY_STEPS.map((step) => step.id);

function safeKeyPart(value) {
  return cleanLine(value, 80).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
}

export function normalizeExamChecklist(value) {
  const list = Array.isArray(value) ? value : [];
  return STEP_IDS.filter((id) => list.includes(id));
}

/** Persistent exam-day data inside the normal public app state and backup. */
export function normalizeExamDayState(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawChecklists =
    source.checklists && typeof source.checklists === 'object' && !Array.isArray(source.checklists)
      ? source.checklists
      : {};
  const checklists = {};
  for (const date of Object.keys(rawChecklists).sort().slice(-90)) {
    if (!cleanDateKey(date)) continue;
    const checks = normalizeExamChecklist(rawChecklists[date]);
    if (checks.length) checklists[date] = checks;
  }
  const rawClosures = Array.isArray(source.closures) ? source.closures : [];
  const closures = [];
  for (const value of rawClosures) {
    const date = cleanDateKey(value);
    if (!date || closures.includes(date)) continue;
    closures.push(date);
    if (closures.length >= 120) break;
  }
  closures.sort();
  return { checklists, closures };
}

export function examDayStateFromMeta(meta) {
  return normalizeExamDayState(meta?.examDay);
}

export function examChecklistFromState(state, date) {
  const dateKey = cleanDateKey(date);
  if (!dateKey) return [];
  return examDayStateFromMeta(state?.meta).checklists[dateKey] || [];
}

export function toggleExamChecklistInState(state, date, stepId = '') {
  const dateKey = cleanDateKey(date);
  const currentState = examDayStateFromMeta(state?.meta);
  if (!dateKey || !STEP_IDS.includes(stepId)) {
    return {
      examDay: currentState,
      checks: dateKey ? currentState.checklists[dateKey] || [] : [],
    };
  }
  const current = currentState.checklists[dateKey] || [];
  const next = current.includes(stepId)
    ? current.filter((id) => id !== stepId)
    : normalizeExamChecklist([...current, stepId]);
  const checklists = { ...currentState.checklists };
  if (next.length) checklists[dateKey] = next;
  else delete checklists[dateKey];
  const examDay = normalizeExamDayState({ ...currentState, checklists });
  return { examDay, checks: examDay.checklists[dateKey] || [] };
}

export function examChecklistProgress(checks) {
  const safe = normalizeExamChecklist(checks);
  return { done: safe.length, total: EXAM_DAY_STEPS.length, complete: safe.length === EXAM_DAY_STEPS.length };
}

// ---------------------------------------------------------------------------
// Real exam result
// ---------------------------------------------------------------------------

export const EXAM_FEELINGS = Object.freeze([
  Object.freeze({ id: 'gut', label: 'gut' }),
  Object.freeze({ id: 'mittel', label: 'mittel' }),
  Object.freeze({ id: 'schlecht', label: 'schlecht' }),
]);

const FEELING_IDS = EXAM_FEELINGS.map((entry) => entry.id);

export const EXAM_GRADES = Object.freeze([
  Object.freeze({ value: 1, label: '1 – sehr gut' }),
  Object.freeze({ value: 2, label: '2 – gut' }),
  Object.freeze({ value: 3, label: '3 – befriedigend' }),
  Object.freeze({ value: 4, label: '4 – ausreichend' }),
  Object.freeze({ value: 5, label: '5 – mangelhaft' }),
  Object.freeze({ value: 6, label: '6 – ungenügend' }),
]);

export function examGradeLabel(grade) {
  return EXAM_GRADES.find((entry) => entry.value === Number(grade))?.label || '';
}

/** Conservative middle of the grade band, used only for readiness, not shown as exam percent. */
export function gradeToReadinessPercent(grade) {
  const value = Number(grade);
  const map = { 1: 96, 2: 86, 3: 74, 4: 58, 5: 40, 6: 15 };
  return Number.isInteger(value) && map[value] !== undefined ? map[value] : null;
}

export function isExamHistoryEntry(entry) {
  return String(entry?.libraryId || '').startsWith('exam-result');
}

export function examEntryFeeling(entry) {
  if (!isExamHistoryEntry(entry)) return '';
  const part = String(entry.libraryId || '').split('|')[1] || '';
  return FEELING_IDS.includes(part) ? part : '';
}

export function examEntryDateKey(entry) {
  const iso = entry?.completedAt;
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return toDateKey(date);
}

function resolveSubject(learning, subjectText, subjectId) {
  const subjects = learning?.subjects || [];
  const byId = subjectId ? subjects.find((subject) => subject.id === subjectId) || null : null;
  const text = cleanLine(subjectText, 60);
  if (text) {
    const lower = text.toLowerCase();
    const match =
      (byId && byId.name.toLowerCase() === lower ? byId : null) ||
      subjects.find((subject) => subject.name.toLowerCase() === lower) ||
      null;
    return {
      subjectId: match?.id || '',
      subjectName: match?.name || text,
    };
  }
  if (byId) return { subjectId: byId.id, subjectName: byId.name };
  return { subjectId: '', subjectName: '' };
}

export function normalizeExamResultInput(
  input = {},
  { learning = {}, today = '' } = {},
) {
  const grade = Number(input.grade);
  if (!Number.isInteger(grade) || grade < 1 || grade > 6) {
    return { ok: false, error: 'Bitte wähle eine Note von 1 bis 6.' };
  }
  const date = cleanDateKey(input.date || today);
  if (!date) {
    return { ok: false, error: 'Bitte wähle ein gültiges Datum.' };
  }
  const todayKey = cleanDateKey(today);
  if (todayKey && date > todayKey) {
    return { ok: false, error: 'Das Datum darf nicht in der Zukunft liegen.' };
  }
  const normalizedLearning = normalizeLearning(learning || {});
  const subject = resolveSubject(normalizedLearning, input.subject || '', input.subjectId || '');
  const rawFeeling = cleanLine(input.feeling, 20).toLowerCase();
  const feeling = FEELING_IDS.includes(rawFeeling) ? rawFeeling : '';
  return {
    ok: true,
    result: {
      grade,
      date,
      subjectId: subject.subjectId,
      subjectName: subject.subjectName,
      feeling,
    },
  };
}

function completedAtForDate(dateKey) {
  return fromDateKey(dateKey).toISOString();
}

function attemptSubjectKey(result) {
  if (result.subjectId) return safeKeyPart(result.subjectId) || 'fach';
  const slug = cleanLine(result.subjectName, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'ohne-fach';
}

/**
 * History entry for a real exam. It has no tasks, so it never counts as a
 * practiced task, but it keeps grade, date, subject and feeling.
 */
export function buildExamHistoryEntry(result) {
  const subjectName = cleanLine(result.subjectName, 60);
  const feeling = FEELING_IDS.includes(result.feeling) ? result.feeling : '';
  const attemptId = `exam-${result.date}-${attemptSubjectKey(result)}`;
  return {
    id: `mock:${attemptId}`,
    attemptId,
    kind: 'mock',
    title: subjectName ? `Prüfung ${subjectName}` : 'Prüfung',
    subjectId: cleanLine(result.subjectId, 64),
    examId: null,
    libraryId: `exam-result${feeling ? `|${feeling}` : ''}`,
    totalPoints: 0,
    earnedPoints: 0,
    percent: gradeToReadinessPercent(result.grade) ?? 0,
    grade: result.grade,
    empty: false,
    completedAt: completedAtForDate(result.date),
    criteria: [],
    tasks: [],
  };
}

/**
 * Merges one exam history entry into the current learning state. Used with
 * the latest state at save time so parallel learning changes are kept.
 */
export function applyExamHistoryEntry(learning, entry) {
  const safeLearning = normalizeLearning(learning || {});
  const previous = Array.isArray(safeLearning.gradeHistory) ? safeLearning.gradeHistory : [];
  return { ...safeLearning, gradeHistory: appendGradeHistory(previous, entry) };
}

/**
 * Saves a real exam result into the grade history. Saving the same date and
 * subject again replaces that entry instead of adding a duplicate.
 */
export function saveExamResult(state, input, { today = '' } = {}) {
  const safeState = state && typeof state === 'object' ? state : {};
  const learning = normalizeLearning(safeState.learning || {});
  const todayKey = cleanDateKey(today) || toDateKey(new Date());
  const validated = normalizeExamResultInput(input, { learning, today: todayKey });
  if (!validated.ok) return validated;
  const entry = buildExamHistoryEntry(validated.result);
  const previous = Array.isArray(learning.gradeHistory) ? learning.gradeHistory : [];
  const replaced = previous.some(
    (item) => isExamHistoryEntry(item) && item.attemptId === entry.attemptId,
  );
  const nextLearning = applyExamHistoryEntry(learning, entry);
  return {
    ok: true,
    result: validated.result,
    entry,
    replaced,
    learning: nextLearning,
    state: { ...safeState, learning: nextLearning },
  };
}

/** Exam result for a specific date and subject, if one was saved. */
export function examResultFor(state, date, subjectId = '', subjectName = '') {
  const dateKey = cleanDateKey(date);
  if (!dateKey) return null;
  const learning = normalizeLearning(state?.learning || {});
  const subjectNameKey = cleanLine(subjectName, 60).toLowerCase();
  const entry =
    (learning.gradeHistory || []).find((item) => {
      if (!isExamHistoryEntry(item)) return false;
      if (examEntryDateKey(item) !== dateKey) return false;
      if (subjectId && item.subjectId === subjectId) return true;
      if (!subjectId && subjectNameKey) {
        const entryName = String(item.title || '').replace(/^Prüfung\s+/i, '').toLowerCase();
        if (entryName === subjectNameKey) return true;
      }
      return false;
    }) || null;
  if (!entry) return null;
  return {
    entry,
    grade: Number(entry.grade) || null,
    feeling: examEntryFeeling(entry),
    subjectId: entry.subjectId || '',
    subjectName:
      (learning.subjects || []).find((subject) => subject.id === entry.subjectId)?.name ||
      String(entry.title || '').replace(/^Prüfung\s+/i, '') ||
      '',
    date: dateKey,
  };
}

// ---------------------------------------------------------------------------
// Quiet next-day closure
// ---------------------------------------------------------------------------

export const EXAM_CLOSURE_TEXT = 'Erledigt. Nächstes Fach oder erstmal Pause?';

export function isExamClosureHiddenInState(state, date) {
  const dateKey = cleanDateKey(date);
  if (!dateKey) return false;
  return examDayStateFromMeta(state?.meta).closures.includes(dateKey);
}

export function dismissExamClosureInState(state, date) {
  const dateKey = cleanDateKey(date);
  const current = examDayStateFromMeta(state?.meta);
  if (!dateKey || current.closures.includes(dateKey)) return current;
  return normalizeExamDayState({ ...current, closures: [...current.closures, dateKey] });
}

/**
 * Next-day closure for yesterday's exam result (or yesterday's exam date).
 * Returns null on every other day. No cheers, no invented statistics.
 */
export function nextDayClosure(state, today) {
  const todayKey = cleanDateKey(today);
  if (!todayKey) return null;
  const yesterday = addDays(todayKey, -1);
  const learning = normalizeLearning(state?.learning || {});
  const resultEntries = (learning.gradeHistory || [])
    .filter((entry) => isExamHistoryEntry(entry) && examEntryDateKey(entry) === yesterday)
    .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')));
  const scheduled = collectExamEntries(state).filter((entry) => entry.date === yesterday);
  if (!resultEntries.length && !scheduled.length) return null;
  const entry = resultEntries[0] || null;
  const scheduledExam = scheduled[0] || null;
  let subjectName = '';
  if (entry) {
    subjectName =
      (learning.subjects || []).find((subject) => subject.id === entry.subjectId)?.name ||
      String(entry.title || '').replace(/^Prüfung\s+/i, '') ||
      '';
  }
  if (!subjectName && scheduledExam) subjectName = entrySubjectLabel(scheduledExam);
  return {
    date: yesterday,
    entry,
    hasResult: Boolean(entry),
    subjectName,
    grade: entry ? Number(entry.grade) || null : null,
    feeling: entry ? examEntryFeeling(entry) : '',
    scheduledExam: entry ? null : scheduledExam,
    text: EXAM_CLOSURE_TEXT,
  };
}
