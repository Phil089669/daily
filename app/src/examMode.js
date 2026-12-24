/**
 * Public exam mode ("Prüfung schreiben"): pure helpers for the clock,
 * persistence, quota checks, grading results, comparison and backup-safe
 * result entries. No React, no DOM, so Node tests can cover the same logic.
 */
import {
  evaluateAttemptSummary,
  evaluateTaskGrade,
  ensureTaskRubric,
} from '../../src/lib/grades.js';
import { learnId, nowIso } from '../../src/lib/learning.js';
import { MAX_SOURCE_CHARS } from '../../src/lib/learnSources.js';
import { cleanUserText } from '../../src/lib/cleanInput.js';
import { demoIsolatedKey } from './demoMode.js';
export const EXAM_DURATIONS = Object.freeze([45, 90, 135]);
export const EXAM_DEFAULT_DURATION = 45;
export const EXAM_MIN_DURATION = 10;
export const EXAM_MAX_DURATION = 300;
export const EXAM_ACTION_COST = 2;
export const EXAM_GRADING_ACTION_COST = 1;
export const EXAM_LIBRARY_ID = 'exam-mode-v1';
export const EXAM_ACTIVE_KEY = demoIsolatedKey('dayclear.exam.active.v2');
export const EXAM_DETAILS_KEY = demoIsolatedKey('dayclear.exam.details.v2');
export const EXAM_STATUS_EVENT = 'dayclear:exam-changed';
export const EXAM_TIMER_YELLOW_SECONDS = 10 * 60;
export const EXAM_TIMER_RED_SECONDS = 5 * 60;
export const EXAM_MAX_DETAILS = 20;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cleanText = (value, max = 400) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const cleanBlock = (value, max = 2500) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);
const roundHalf = (value) => Math.round((Number(value) || 0) * 2) / 2;

export function formatExamClock(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

/** Remaining time based on a stored end timestamp, so reloads stay correct. */
export function examRemainingSeconds(endAtMs, nowMs = Date.now()) {
  const end = Number(endAtMs);
  const now = Number(nowMs);
  if (!Number.isFinite(end) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.ceil((end - now) / 1000));
}

export function examTimerTone(remainingSeconds) {
  const seconds = Math.max(0, Number(remainingSeconds) || 0);
  if (seconds <= 0) return 'over';
  if (seconds <= EXAM_TIMER_RED_SECONDS) return 'red';
  if (seconds <= EXAM_TIMER_YELLOW_SECONDS) return 'yellow';
  return 'normal';
}

export function examUsedSeconds(active, nowMs = Date.now()) {
  const started = Number(active?.startedAtMs);
  if (!Number.isFinite(started)) return 0;
  const end = Number(active?.endAtMs);
  const limitSeconds = Math.max(0, Math.round((Number(active?.durationMinutes) || 0) * 60));
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const stop = Number.isFinite(end) ? Math.min(now, end) : now;
  const used = Math.max(0, Math.round((stop - started) / 1000));
  return limitSeconds > 0 ? Math.min(limitSeconds, used) : used;
}

export function normalizeExamDuration(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const minutes = Math.round(num);
  if (minutes < EXAM_MIN_DURATION || minutes > EXAM_MAX_DURATION) return null;
  return minutes;
}

export function examQuotaCheck(quota, { reserveGrading = false } = {}) {
  const remaining = Number.isFinite(Number(quota?.remaining))
    ? Math.max(0, Math.floor(Number(quota.remaining)))
    : 0;
  const needed = reserveGrading ? EXAM_GRADING_ACTION_COST : EXAM_ACTION_COST;
  return {
    ok: remaining >= needed,
    needed,
    remaining,
    missing: Math.max(0, needed - remaining),
    resetLabel: typeof quota?.resetLabel === 'string' ? quota.resetLabel : '',
  };
}

export function examQuotaMessage(check, { phase = 'setup' } = {}) {
  if (!check || check.ok) return '';
  const neededLabel = check.needed === 1 ? '1 Aktion' : `${check.needed} Aktionen`;
  const place = phase === 'start' ? 'für den Start der Prüfung' : 'für eine Prüfung';
  const reset = check.resetLabel
    ? ` Neue Aktionen gibt es ab ${check.resetLabel}.`
    : ' Neue Aktionen gibt es im nächsten Monat.';
  return `Das Kontingent reicht nicht: ${place} werden ${neededLabel} benötigt, übrig sind ${check.remaining}.${reset}`;
}

export function examConfirmText(unanswered) {
  const count = Math.max(0, Math.floor(Number(unanswered) || 0));
  if (count === 0) return 'Alle Fragen sind beantwortet. Abgeben?';
  return count === 1
    ? 'Noch 1 Frage offen. Trotzdem abgeben?'
    : `Noch ${count} Fragen offen. Trotzdem abgeben?`;
}

export function examUnansweredCount(active) {
  const tasks = Array.isArray(active?.tasks) ? active.tasks : [];
  const answers = isObject(active?.answers) ? active.answers : {};
  return tasks.filter((task) => !cleanBlock(answers[task.id] || '', 4000)).length;
}

export function examAnswerCount(active) {
  const tasks = Array.isArray(active?.tasks) ? active.tasks : [];
  return tasks.length - examUnansweredCount(active);
}

export function buildPackageSource(pkg) {
  if (!pkg || !Array.isArray(pkg.topics) || !pkg.topics.length) return null;
  const text = pkg.topics
    .map((topic) => `${cleanText(topic.title, 90)}: ${cleanText(topic.description, 320)}`)
    .join('\n');
  if (!text.trim()) return null;
  return {
    id: `package-${cleanText(pkg.id, 60) || 'themen'}`,
    title: `Themenpaket ${cleanText(pkg.subject, 60) || 'Fach'}`,
    kind: 'note',
    text: text.slice(0, MAX_SOURCE_CHARS),
  };
}

export function buildExamGenerationInput({
  subject = null,
  sourceType = 'material',
  material = null,
  pkg = null,
} = {}) {
  if (!subject || !cleanText(subject.id, 80) || !cleanText(subject.name, 80)) {
    return { error: 'Bitte wähle ein Fach aus.' };
  }
  const subjectName = cleanText(subject.name, 80);
  if (sourceType === 'package') {
    const source = buildPackageSource(pkg);
    if (!source) return { error: 'Für dieses Fach gibt es kein Themenpaket.' };
    return {
      topic: source.title,
      subjectName,
      examTitle: '',
      sources: [source],
      sourceLabel: source.title,
    };
  }
  const text = cleanBlock(material?.text, MAX_SOURCE_CHARS + 1);
  if (!material || !text) {
    return { error: 'Bitte wähle ein Material mit Text aus.' };
  }
  if (String(material.text || '').trim().length > MAX_SOURCE_CHARS) {
    return {
      error: `Das Material ist zu lang (${String(material.text).trim().length.toLocaleString('de-DE')} von 36.000 Zeichen). Wähle ein kürzeres Material.`,
    };
  }
  const title = cleanText(material.title, 100) || 'Material';
  return {
    topic: title,
    subjectName,
    examTitle: '',
    sources: [{ id: cleanText(material.id, 80) || 'material', title, kind: 'material', text }],
    sourceLabel: title,
  };
}

export function createExamDraft({
  result = {},
  subject = {},
  input = {},
  durationMinutes = EXAM_DEFAULT_DURATION,
  createdAt = nowIso(),
  grade = '',
} = {}) {
  const rawTasks = Array.isArray(result.tasks) ? result.tasks : [];
  const tasks = rawTasks.map((task, index) => {
    const base = {
      id: `T${index + 1}`,
      topic: cleanText(task.topic, 70) || `Aufgabe ${index + 1}`,
      prompt: cleanBlock(task.prompt, 1600),
      points: Math.min(20, Math.max(0.5, roundHalf(task.points ?? 5) || 5)),
      answer: cleanBlock(task.answer, 2500),
      explanation: cleanBlock(task.explanation, 600),
      sourceIds: Array.isArray(task.sourceIds) ? task.sourceIds.map((id) => cleanText(id, 80)).filter(Boolean) : [],
      sourceQuote: cleanBlock(task.sourceQuote, 300),
      origin: 'ai',
    };
    return {
      ...base,
      criteria: ensureTaskRubric({ ...base, criteria: task.criteria }),
    };
  }).filter((task) => task.prompt && task.answer);
  if (!tasks.length) return null;
  const subjectId = cleanText(subject.id, 80);
  const subjectName = cleanText(subject.name, 80);
  return {
    phase: 'preview',
    id: learnId('exam'),
    title: cleanText(result.title, 100) || `Prüfung: ${subjectName || 'Fach'}`,
    subjectId,
    subjectName,
    grade: cleanText(grade, 20),
    sourceLabel: cleanText(input.sourceLabel || input.topic, 120),
    sources: Array.isArray(input.sources) ? input.sources.map((source) => ({
      id: cleanText(source.id, 80),
      title: cleanText(source.title, 100),
      kind: source.kind === 'note' ? 'note' : 'material',
      ...(source.code ? { code: cleanText(source.code, 6) } : {}),
    })) : [],
    tasks,
    totalPoints: tasks.reduce((sum, task) => sum + task.points, 0),
    durationMinutes: normalizeExamDuration(durationMinutes) || EXAM_DEFAULT_DURATION,
    instructions: cleanBlock(result.instructions, 600),
    createdAt,
    startedAtMs: null,
    endAtMs: null,
    answers: {},
    flags: {},
    currentIndex: 0,
    reserved: null,
  };
}

export function normalizeActiveExam(raw) {
  if (!isObject(raw)) return null;
  const phases = ['preview', 'running', 'grading', 'grading-error'];
  if (!phases.includes(raw.phase)) return null;
  const id = cleanText(raw.id, 100);
  if (!id || !Array.isArray(raw.tasks) || !raw.tasks.length) return null;
  const tasks = [];
  for (const entry of raw.tasks.slice(0, 30)) {
    if (!isObject(entry)) continue;
    const prompt = cleanBlock(entry.prompt, 1600);
    const answer = cleanBlock(entry.answer, 2500);
    if (!prompt || !answer) continue;
    tasks.push({
      id: cleanText(entry.id, 20) || `T${tasks.length + 1}`,
      topic: cleanText(entry.topic, 70) || `Aufgabe ${tasks.length + 1}`,
      prompt,
      points: Math.min(20, Math.max(0.5, roundHalf(entry.points ?? 5) || 5)),
      answer,
      explanation: cleanBlock(entry.explanation, 600),
      criteria: Array.isArray(entry.criteria) ? entry.criteria : [],
      sourceIds: Array.isArray(entry.sourceIds) ? entry.sourceIds.map((value) => cleanText(value, 80)).filter(Boolean) : [],
      sourceQuote: cleanBlock(entry.sourceQuote, 300),
      origin: entry.origin === 'stored' || entry.origin === 'local' ? entry.origin : 'ai',
    });
  }
  if (!tasks.length) return null;
  const answers = {};
  if (isObject(raw.answers)) {
    for (const task of tasks) {
      if (typeof raw.answers[task.id] === 'string') {
        answers[task.id] = cleanBlock(raw.answers[task.id], 4000);
      }
    }
  }
  const flags = {};
  if (isObject(raw.flags)) {
    for (const task of tasks) {
      if (raw.flags[task.id] === true) flags[task.id] = true;
    }
  }
  const currentIndex = Math.max(0, Math.min(tasks.length - 1, Math.round(Number(raw.currentIndex) || 0)));
  const durationMinutes = normalizeExamDuration(raw.durationMinutes) || EXAM_DEFAULT_DURATION;
  const startedAtMs =
    raw.startedAtMs !== null && raw.startedAtMs !== undefined && raw.startedAtMs !== '' &&
    Number.isFinite(Number(raw.startedAtMs))
      ? Number(raw.startedAtMs)
      : null;
  const endAtMs =
    raw.endAtMs !== null && raw.endAtMs !== undefined && raw.endAtMs !== '' &&
    Number.isFinite(Number(raw.endAtMs))
      ? Number(raw.endAtMs)
      : null;
  const reserved =
    isObject(raw.reserved) && typeof raw.reserved.month === 'string' && raw.reserved.month
      ? { month: raw.reserved.month, kind: cleanText(raw.reserved.kind, 30) || 'exam-grade' }
      : null;
  return {
    phase: raw.phase,
    id,
    title: cleanText(raw.title, 100) || 'Prüfung',
    subjectId: cleanText(raw.subjectId, 80),
    subjectName: cleanText(raw.subjectName, 80),
    grade: cleanText(raw.grade, 20),
    sourceLabel: cleanText(raw.sourceLabel, 120),
    sources: Array.isArray(raw.sources)
      ? raw.sources.slice(0, 8).map((source) => ({
          id: cleanText(source?.id, 80),
          title: cleanText(source?.title, 100),
          kind: source?.kind === 'note' ? 'note' : 'material',
        }))
      : [],
    tasks,
    totalPoints: tasks.reduce((sum, task) => sum + task.points, 0),
    durationMinutes,
    instructions: cleanBlock(raw.instructions, 600),
    createdAt: cleanText(raw.createdAt, 40) || nowIso(),
    startedAtMs,
    endAtMs,
    answers,
    flags,
    currentIndex,
    reserved,
    ...(raw.phase === 'grading-error' ? { error: cleanText(raw.error, 300) } : {}),
  };
}

export function loadActiveExam(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(EXAM_ACTIVE_KEY);
    if (!raw) return null;
    return normalizeActiveExam(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveActiveExam(active, storage = globalThis.localStorage) {
  if (!active) return false;
  try {
    storage?.setItem(EXAM_ACTIVE_KEY, JSON.stringify(active));
    return true;
  } catch {
    return false;
  }
}

export function clearActiveExam(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(EXAM_ACTIVE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function loadExamDetails(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(EXAM_DETAILS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!isObject(parsed)) return {};
    const out = {};
    for (const [id, detail] of Object.entries(parsed).slice(0, EXAM_MAX_DETAILS * 2)) {
      if (isObject(detail) && typeof detail.id === 'string' && detail.id) out[id] = detail;
      else if (isObject(detail) && typeof id === 'string' && id) out[id] = { ...detail, id };
    }
    return out;
  } catch {
    return {};
  }
}

export function loadExamDetail(id, storage = globalThis.localStorage) {
  if (!id) return null;
  const details = loadExamDetails(storage);
  return isObject(details[id]) ? details[id] : null;
}

export function saveExamDetail(detail, storage = globalThis.localStorage) {
  if (!isObject(detail) || typeof detail.id !== 'string' || !detail.id) return false;
  try {
    const current = loadExamDetails(storage);
    current[detail.id] = detail;
    const kept = Object.entries(current)
      .sort((a, b) =>
        String(b[1]?.completedAt || '').localeCompare(String(a[1]?.completedAt || '')),
      )
      .slice(0, EXAM_MAX_DETAILS);
    storage?.setItem(EXAM_DETAILS_KEY, JSON.stringify(Object.fromEntries(kept)));
    return true;
  } catch {
    return false;
  }
}

export function buildExamGradePayload(active) {
  const tasks = (Array.isArray(active?.tasks) ? active.tasks : []).map((task, index) => ({
    id: `T${index + 1}`,
    topic: cleanText(task.topic, 70) || `Aufgabe ${index + 1}`,
    prompt: cleanBlock(task.prompt, 1600),
    points: Math.min(20, Math.max(0.5, roundHalf(task.points ?? 5) || 5)),
    answer: cleanBlock(task.answer, 2500),
    explanation: cleanBlock(task.explanation, 600),
    criteria: ensureTaskRubric(task),
    sourceIds: Array.isArray(task.sourceIds) ? task.sourceIds : [],
    sourceQuote: cleanBlock(task.sourceQuote, 300),
    origin: task.origin === 'stored' || task.origin === 'local' ? task.origin : 'ai',
  }));
  const answers = {};
  (Array.isArray(active?.tasks) ? active.tasks : []).forEach((task, index) => {
    answers[`T${index + 1}`] = cleanUserText(cleanBlock(active?.answers?.[task.id] || '', 2500), {
      maxLength: 2500,
    }).text.trim();
  });
  return { tasks, answers };
}

export function evaluateEmptyExam(active) {
  const payload = buildExamGradePayload(active);
  return payload.tasks.map((task) => {
    const grade = evaluateTaskGrade({
      task: { ...task, userAnswer: '' },
      earnedPoints: 0,
      empty: true,
    });
    return taskResultFromGrade(task, '', grade);
  });
}

function taskResultFromGrade(task, userAnswer, graded) {
  const maxPoints = Math.min(20, Math.max(0.5, roundHalf(task.points ?? 5) || 5));
  const empty = !String(userAnswer || '').trim();
  const evaluation = graded || {};
  const earned = empty
    ? 0
    : Math.min(maxPoints, Math.max(0, roundHalf(evaluation.earnedPoints ?? evaluation.points ?? 0)));
  return {
    id: task.id,
    topic: cleanText(task.topic, 70) || 'Aufgabe',
    prompt: cleanBlock(task.prompt, 1600),
    points: maxPoints,
    answer: cleanBlock(task.answer, 2500),
    explanation: cleanBlock(task.explanation, 600),
    sourceIds: Array.isArray(task.sourceIds) ? task.sourceIds : [],
    sourceQuote: cleanBlock(task.sourceQuote, 300),
    origin: task.origin === 'stored' || task.origin === 'local' ? task.origin : 'ai',
    userAnswer: empty ? '' : cleanBlock(userAnswer, 2500),
    earnedPoints: earned,
    feedback: cleanText(evaluation.feedback, 320),
    missing: cleanText(evaluation.missing, 320),
    repeat: cleanText(evaluation.repeat, 320),
    criteria: Array.isArray(evaluation.criteria) ? evaluation.criteria : [],
    grade: empty ? null : evaluation.grade ?? null,
    percent: empty ? 0 : evaluation.percent ?? null,
    verdict: cleanText(evaluation.verdict, 300),
    reason: cleanText(evaluation.reason, 700),
    strengths: Array.isArray(evaluation.strengths) ? evaluation.strengths.slice(0, 4) : [],
    improvements: Array.isArray(evaluation.improvements) ? evaluation.improvements.slice(0, 4) : [],
    example: cleanText(evaluation.example, 500),
    empty,
  };
}

export function buildExamTaskResults(active, results = []) {
  const payload = buildExamGradePayload(active);
  const list = Array.isArray(results) ? results : [];
  return payload.tasks.map((task, index) => {
    const userAnswer = payload.answers[task.id] || '';
    const graded = list.find((entry) => cleanText(entry?.id, 20) === task.id) || list[index] || null;
    if (!graded) {
      if (!String(userAnswer || '').trim()) {
        const fallback = evaluateTaskGrade({
          task: { ...task, userAnswer: '' },
          earnedPoints: 0,
          empty: true,
        });
        return taskResultFromGrade(task, '', fallback);
      }
      return taskResultFromGrade(task, userAnswer, {
        feedback: 'Keine Bewertung erhalten.',
        earnedPoints: 0,
        grade: null,
        percent: null,
        verdict: 'Keine Bewertung erhalten.',
        reason:
          'Für diese Aufgabe liegt kein Bewertungsergebnis vor. Es werden keine Punkte und keine Note erfunden.',
        strengths: [],
        improvements: [],
        example: '',
        repeat: '',
        missing: '',
        criteria: [],
      });
    }
    return taskResultFromGrade(task, userAnswer, graded);
  });
}

export function buildExamResult({
  active,
  tasks = [],
  completedAt = nowIso(),
  nowMs = Date.now(),
  submittedBecause = 'manual',
} = {}) {
  const list = Array.isArray(tasks) ? tasks : [];
  const totalPoints = roundHalf(list.reduce((sum, task) => sum + (Number(task.points) || 0), 0));
  const earnedPoints = roundHalf(
    list.reduce((sum, task) => sum + (Number(task.earnedPoints) || 0), 0),
  );
  return {
    id: active?.id || learnId('exam'),
    libraryId: EXAM_LIBRARY_ID,
    title: active?.title || 'Prüfung',
    subjectId: active?.subjectId || '',
    subjectName: active?.subjectName || '',
    grade: active?.grade || '',
    examId: null,
    sources: [],
    tasks: list,
    totalPoints,
    earnedPoints,
    durationMinutes: normalizeExamDuration(active?.durationMinutes) || EXAM_DEFAULT_DURATION,
    timeUsedSeconds: examUsedSeconds(active, nowMs),
    instructions: cleanBlock(active?.instructions, 600),
    createdAt: active?.createdAt || completedAt,
    completedAt,
    submittedBecause: submittedBecause === 'time' ? 'time' : 'manual',
  };
}

/**
 * Result entry for learning.mockAttempts. It keeps points, grade, per-task
 * criteria and hints, but never the exam prompts, solutions or user answers.
 * This is the only exam data that can reach a backup file.
 */
export function buildCompactExamAttempt(result) {
  const tasks = (Array.isArray(result?.tasks) ? result.tasks : []).map((task, index) => {
    const empty = task?.empty === true;
    return {
      id: `T${index + 1}`,
      topic: cleanText(task?.topic, 70) || 'Allgemein',
      prompt: `Aufgabe ${index + 1}`,
      points: task?.points ?? 5,
      answer: '',
      explanation: '',
      sourceIds: [],
      sourceQuote: '',
      origin: task?.origin === 'stored' || task?.origin === 'local' ? task.origin : 'ai',
      userAnswer: empty ? '' : 'Beantwortet',
      earnedPoints: empty ? 0 : task?.earnedPoints ?? 0,
      feedback: cleanText(task?.feedback, 320),
      missing: cleanText(task?.missing, 320),
      repeat: cleanText(task?.repeat, 320),
      criteria: Array.isArray(task?.criteria)
        ? task.criteria.map((entry) => ({
            criterion: cleanText(entry?.criterion, 120),
            earnedPoints: roundHalf(entry?.earnedPoints ?? entry?.points),
            maxPoints: roundHalf(entry?.maxPoints),
          }))
        : [],
      grade: empty ? null : task?.grade ?? null,
      percent: empty ? 0 : task?.percent ?? null,
      verdict: cleanText(task?.verdict, 300),
      reason: cleanText(task?.reason, 700),
      strengths: Array.isArray(task?.strengths) ? task.strengths.slice(0, 4) : [],
      improvements: [],
      example: '',
      empty,
    };
  });
  return {
    id: result?.id || learnId('exam'),
    libraryId: EXAM_LIBRARY_ID,
    title: cleanText(result?.title, 100) || 'Prüfung',
    subjectId: cleanText(result?.subjectId, 80),
    subjectName: cleanText(result?.subjectName, 80),
    grade: cleanText(result?.grade, 20),
    examId: null,
    sources: [],
    tasks,
    totalPoints: roundHalf(tasks.reduce((sum, task) => sum + (Number(task.points) || 0), 0)),
    earnedPoints: roundHalf(tasks.reduce((sum, task) => sum + (Number(task.earnedPoints) || 0), 0)),
    durationMinutes: normalizeExamDuration(result?.durationMinutes) || EXAM_DEFAULT_DURATION,
    timeUsedSeconds: Math.max(0, Math.round(Number(result?.timeUsedSeconds) || 0)),
    instructions: '',
    createdAt: cleanText(result?.createdAt, 40) || cleanText(result?.completedAt, 40) || nowIso(),
    completedAt: cleanText(result?.completedAt, 40) || nowIso(),
  };
}

export function examSummaries(learning) {
  const list = Array.isArray(learning?.mockAttempts) ? learning.mockAttempts : [];
  return list
    .filter((attempt) => attempt?.libraryId === EXAM_LIBRARY_ID)
    .sort((a, b) =>
      String(b.completedAt || '').localeCompare(String(a.completedAt || '')),
    );
}

export function findPreviousExamAttempt(attempts, current = {}) {
  const subjectId = cleanText(current?.subjectId, 80);
  if (!subjectId) return null;
  const currentAt = cleanText(current?.completedAt, 40);
  const list = (Array.isArray(attempts) ? attempts : [])
    .filter(
      (attempt) =>
        isObject(attempt) &&
        attempt.libraryId === EXAM_LIBRARY_ID &&
        attempt.id !== current.id &&
        attempt.subjectId === subjectId &&
        (!currentAt || String(attempt.completedAt || '') < currentAt),
    )
    .sort((a, b) =>
      String(b.completedAt || '').localeCompare(String(a.completedAt || '')),
    );
  return list[0] || null;
}

export function summarizeExam(value) {
  if (!isObject(value)) return null;
  return evaluateAttemptSummary(value, 'mock');
}

export function compareExamAttempts(current, previous) {
  if (!isObject(previous)) return null;
  const curr = summarizeExam(current);
  const prev = summarizeExam(previous);
  if (!curr || !prev) return null;
  const currentPercent = curr.percent;
  const previousPercent = prev.percent;
  const deltaPercent = currentPercent - previousPercent;
  const currentGrade = curr.grade ?? null;
  const previousGrade = prev.grade ?? null;
  let direction = 'same';
  if (curr.empty && prev.empty) direction = 'same';
  else if (curr.empty) direction = 'worse';
  else if (prev.empty) direction = 'better';
  else if (deltaPercent > 0) direction = 'better';
  else if (deltaPercent < 0) direction = 'worse';
  const word = direction === 'better' ? 'besser' : direction === 'worse' ? 'schlechter' : 'gleich';
  const previousDate = formatExamDate(previous.completedAt || previous.createdAt);
  const signed = deltaPercent > 0 ? `+${deltaPercent}` : String(deltaPercent);
  let text = '';
  if (direction === 'same') {
    if (curr.empty && prev.empty) {
      text = `Gleich wie die letzte Prüfung${previousDate ? ` vom ${previousDate}` : ''}: weiterhin keine Bewertung (0 %).`;
    } else {
      text = `Gleich wie die letzte Prüfung${previousDate ? ` vom ${previousDate}` : ''}: ${currentPercent} %${
        currentGrade ? `, Note ${currentGrade}` : ''
      }${deltaPercent === 0 ? ' (0 Prozentpunkte Unterschied)' : ''}.`;
    }
  } else {
    const gradePart =
      previousGrade && currentGrade && previousGrade !== currentGrade
        ? `, Note ${previousGrade} → Note ${currentGrade}`
        : currentGrade
          ? `, Note ${currentGrade}`
          : '';
    text = `${
      direction === 'better' ? 'Besser' : 'Schlechter'
    } als die letzte Prüfung${previousDate ? ` vom ${previousDate}` : ''}: ${signed} Prozentpunkte (${previousPercent} % → ${currentPercent} %)${gradePart}.`;
  }
  return {
    direction,
    word,
    label: direction === 'better' ? 'Besser' : direction === 'worse' ? 'Schlechter' : 'Gleich',
    deltaPercent,
    currentPercent,
    previousPercent,
    currentGrade,
    previousGrade,
    previousAt: previous.completedAt || previous.createdAt || '',
    text,
  };
}

export function formatExamDate(iso) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatExamDateTime(iso) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function wrongExamTasks(tasks) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) => {
    if (!task || task.empty === true) return true;
    const max = Number(task.points) || 0;
    const earned = Number(task.earnedPoints) || 0;
    return earned < max - 0.001;
  });
}

export function examRepeatItems(result) {
  const wrong = wrongExamTasks(result?.tasks);
  return wrong.map((task, index) => ({
    id: task.id || `W${index + 1}`,
    number: (Array.isArray(result?.tasks) ? result.tasks.findIndex((entry) => entry === task) : index) + 1,
    subjectName: result?.subjectName || '',
    grade: result?.grade || '',
    origin: task.origin === 'stored' || task.origin === 'local' ? task.origin : 'ai',
    topic: task.topic || 'Allgemein',
    prompt: task.prompt || `Aufgabe ${index + 1}`,
    points: Number(task.points) || 0,
    earnedPoints: Number(task.earnedPoints) || 0,
    userAnswer: task.userAnswer || '',
    answer: task.answer || '',
    explanation: task.explanation || '',
    missing: task.missing || '',
    repeat: task.repeat || '',
    improvements: Array.isArray(task.improvements) ? task.improvements : [],
    empty: task.empty === true,
  }));
}
