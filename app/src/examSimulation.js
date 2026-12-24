/**
 * Prüfungssimulation für die Abschlussprüfung.
 *
 * Pure helpers only: no React, no DOM. Tasks come only from tasks that are
 * already stored in the subject's Prüfungstrainer (saved trainer tasks in the
 * library and graded trainer attempts). Points per task are kept exactly as
 * stored. No content, points, percentages or claims about the real exam are
 * invented.
 */
import { learnId, normalizeLearning, nowIso } from '../../src/lib/learning.js';
import { ensureTaskRubric, formatPointNumber, gradeForPercent } from '../../src/lib/grades.js';
import { applyMockAttempt } from '../../src/lib/library.js';
import { TRAINER_STRONG_PCT } from '../../src/lib/trainer.js';
import { gradeMockTaskLocally } from './mockExam.js';
import { demoIsolatedKey } from './demoMode.js';

export const SIMULATION_MIN_DURATION = 1;
export const SIMULATION_MAX_DURATION = 180;
export const SIMULATION_DEFAULT_DURATION = 45;
export const SIMULATION_MAX_TASKS = 30;
export const SIMULATION_STRONG_PCT = TRAINER_STRONG_PCT;
export const SIMULATION_WARN_5_MIN_SECONDS = 5 * 60;
export const SIMULATION_WARN_1_MIN_SECONDS = 60;
export const SIMULATION_ACTIVE_KEY = demoIsolatedKey('dayclear.examSim.active.v1');
export const SIMULATION_PENDING_KEY = demoIsolatedKey('dayclear.examSim.pending.v1');
export const SIMULATION_NO_TASKS_MESSAGE =
  'Für dieses Fach gibt es noch keine Aufgaben im Prüfungstrainer. Erstelle zuerst eine Aufgabe im Prüfungstrainer.';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const cleanLine = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const cleanBlock = (value, max = 2000) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);

const roundPoints = (value) => Math.round((Number(value) || 0) * 100) / 100;

// Keeps drafts exactly as typed (spaces, line breaks, leading/trailing text).
// Only control characters that would corrupt storage are removed; grading
// normalizes the answer later in gradeMockTaskLocally.
const cleanDraft = (value, max = 2000) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .slice(0, max);

// Stored points are used as they are. Tasks without a positive finite point
// value are skipped instead of inventing or clamping points.
const storedPoints = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
};

const safeArray = (value) => (Array.isArray(value) ? value : []);

export function simulationTopicKey(value) {
  return cleanLine(value, 120).toLowerCase();
}

export function simulationTitle(subjectName) {
  return `Prüfungssimulation: ${cleanLine(subjectName, 80) || 'Fach'}`;
}

export function formatSimulationClock(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

// ---------------------------------------------------------------------------
// Task pool from the existing Prüfungstrainer only
// ---------------------------------------------------------------------------

function normalizeSimulationTask(raw, index = 0, source = 'trainer') {
  if (!isObject(raw)) return null;
  const prompt = cleanBlock(raw.prompt, 1600);
  const answer = cleanBlock(raw.answer, 2500);
  if (!prompt || !answer) return null;
  const options = safeArray(raw.options)
    .map((option) => cleanLine(option, 220))
    .filter(Boolean)
    .slice(0, 6);
  const correctIndex = Number(raw.correctIndex);
  const wantsMc =
    raw.type === 'mc' &&
    options.length >= 2 &&
    Number.isInteger(correctIndex) &&
    correctIndex >= 0 &&
    correctIndex < options.length;
  const type = wantsMc ? 'mc' : 'open';
  const points = storedPoints(raw.points ?? raw.maxPoints);
  if (!points) return null;
  const base = {
    id: cleanLine(raw.id, 20) || `P${index + 1}`,
    type,
    topic: cleanLine(raw.topic, 80) || 'Allgemein',
    topicId: cleanLine(raw.topicId, 80),
    prompt,
    options: type === 'mc' ? options : [],
    correctIndex: type === 'mc' ? correctIndex : -1,
    answer,
    explanation: cleanBlock(raw.explanation, 600),
    points,
    maxPoints: points,
    source: cleanLine(source || raw.source, 20) || 'trainer',
    origin: 'stored',
  };
  return { ...base, criteria: ensureTaskRubric(base) };
}

/**
 * Collects existing trainer tasks for one subject:
 * - tasks from saved Prüfungstrainer artifacts in the library (kind "mock"
 *   with origin "trainer"; legacy trainer artifacts without that marker are
 *   accepted only with a trainer signature such as "Abschlussprüfung …" or
 *   "Ganzer Durchlauf"),
 * - tasks from graded Prüfungstrainer attempts (learning.trainerAttempts).
 * Probeklausur artifacts, quiz attempts and mockAttempts are not used here.
 */
export function isTrainerLibraryArtifact(artifact) {
  if (!artifact || artifact.kind !== 'mock') return false;
  if (artifact.origin === 'trainer') return true;
  if (artifact.origin && artifact.origin !== 'ai') return false;
  const title = cleanLine(artifact.title, 200);
  const topic = cleanLine(artifact.topic, 120);
  return /^Abschlussprüfung\b/i.test(title) || topic === 'Ganzer Durchlauf';
}

export function buildSimulationPool(learning, subjectId) {
  const rawLearning = learning && typeof learning === 'object' ? learning : {};
  const data = normalizeLearning(rawLearning);
  const id = cleanLine(subjectId, 80);
  const subject = (data.subjects || []).find((entry) => entry.id === id) || null;
  const empty = { subject, tasks: [], topics: [], totalPoints: 0 };
  if (!id) return empty;
  const tasks = [];
  const seen = new Set();
  const pushTask = (raw, source, fallbackTopic = '') => {
    if (tasks.length >= SIMULATION_MAX_TASKS) return;
    const task = normalizeSimulationTask(
      { ...raw, topic: raw?.topic || fallbackTopic },
      tasks.length,
      source,
    );
    if (!task) return;
    const key = task.prompt.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) return;
    seen.add(key);
    tasks.push({ ...task, id: `P${tasks.length + 1}` });
  };

  const subjectMatches = (entry) =>
    entry && (entry.subjectId === id || (!entry.subjectId && subject && entry.subjectName === subject.name));

  // Read the stored library and trainer attempts before normalizeLearning()
  // clamps points to 1-20 or falls back to 5. Stored points stay exact here.
  const rawLibrary = Array.isArray(rawLearning.library) ? rawLearning.library : data.library;
  const rawAttempts = Array.isArray(rawLearning.trainerAttempts)
    ? rawLearning.trainerAttempts
    : data.trainerAttempts;
  const artifacts = safeArray(rawLibrary)
    .filter((artifact) => isTrainerLibraryArtifact(artifact) && subjectMatches(artifact))
    .sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')),
    );
  for (const artifact of artifacts) {
    for (const task of safeArray(artifact.tasks)) {
      pushTask(task, 'trainer', artifact.topic || artifact.title || '');
    }
  }

  const attempts = safeArray(rawAttempts)
    .filter((attempt) => attempt && attempt.subjectId === id)
    .sort((a, b) =>
      String(b.completedAt || b.createdAt || '').localeCompare(String(a.completedAt || a.createdAt || '')),
    );
  for (const attempt of attempts) {
    pushTask(
      {
        type: 'open',
        topic: attempt.topic,
        prompt: attempt.prompt,
        answer: attempt.answer,
        explanation: attempt.explanation,
        points: attempt.points,
        criteria: attempt.criteria,
      },
      'trainer',
      attempt.topic || '',
    );
  }

  const topicMap = new Map();
  let totalPoints = 0;
  for (const task of tasks) {
    totalPoints = roundPoints(totalPoints + task.points);
    const key = simulationTopicKey(task.topic);
    if (!topicMap.has(key)) {
      topicMap.set(key, { title: task.topic, taskCount: 0, totalPoints: 0 });
    }
    const entry = topicMap.get(key);
    entry.taskCount += 1;
    entry.totalPoints = roundPoints(entry.totalPoints + task.points);
  }
  const topics = [...topicMap.values()].sort((a, b) => a.title.localeCompare(b.title, 'de'));
  return { subject, tasks, topics, totalPoints };
}

export function filterSimulationTasks(tasks, topic = 'all') {
  const list = safeArray(tasks);
  const key = simulationTopicKey(topic);
  if (!key || key === 'all' || topic === '') return [...list];
  return list.filter((task) => simulationTopicKey(task?.topic) === key);
}

/** Round-robin across topics so a mixed exam covers the selected topics. */
export function orderSimulationTasks(tasks) {
  const buckets = new Map();
  for (const task of safeArray(tasks)) {
    if (!task) continue;
    const key = simulationTopicKey(task.topic) || 'allgemein';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(task);
  }
  const queues = [...buckets.values()];
  const out = [];
  let added = true;
  while (added) {
    added = false;
    for (const queue of queues) {
      if (!queue.length) continue;
      out.push(queue.shift());
      added = true;
    }
  }
  return out;
}

/** Exact cumulative point totals that are achievable by taking the first k tasks. */
export function simulationPointOptions(tasks) {
  const ordered = orderSimulationTasks(tasks);
  const out = [];
  let sum = 0;
  ordered.forEach((task, index) => {
    sum = roundPoints(sum + (Number(task?.points) || 0));
    out.push({ points: sum, taskCount: index + 1 });
  });
  return out;
}

export function normalizeSimulationDuration(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const minutes = Math.round(num);
  if (minutes < SIMULATION_MIN_DURATION || minutes > SIMULATION_MAX_DURATION) return null;
  return minutes;
}

export function simulationDefaultTaskCount(available) {
  return Math.max(1, Math.min(3, Math.round(Number(available) || 0)));
}

export function selectSimulationTasks(
  poolTasks,
  { topic = 'all', mode = 'count', taskCount = 1, targetPoints = 0 } = {},
) {
  const filtered = filterSimulationTasks(poolTasks, topic);
  if (!filtered.length) {
    return { ok: false, error: 'Bitte wähle ein Thema mit vorhandenen Aufgaben aus.', tasks: [], totalPoints: 0, available: 0 };
  }
  const ordered = orderSimulationTasks(filtered);
  if (mode === 'points') {
    const target = roundPoints(targetPoints);
    let sum = 0;
    let hitCount = 0;
    for (let index = 0; index < ordered.length; index += 1) {
      sum = roundPoints(sum + (Number(ordered[index].points) || 0));
      if (sum === target) {
        hitCount = index + 1;
        break;
      }
      if (sum > target) break;
    }
    if (!hitCount) {
      return {
        ok: false,
        error: 'Bitte wähle einen erreichbaren Punktewert aus.',
        tasks: [],
        totalPoints: 0,
        available: ordered.length,
      };
    }
    const picked = ordered.slice(0, hitCount);
    return {
      ok: true,
      error: '',
      tasks: picked,
      totalPoints: roundPoints(picked.reduce((total, task) => total + task.points, 0)),
      available: ordered.length,
    };
  }
  const count = Math.round(Number(taskCount));
  if (!Number.isFinite(count) || count < 1 || count > ordered.length) {
    return {
      ok: false,
      error: `Bitte wähle zwischen 1 und ${ordered.length} Aufgaben.`,
      tasks: [],
      totalPoints: 0,
      available: ordered.length,
    };
  }
  const picked = ordered.slice(0, count);
  return {
    ok: true,
    error: '',
    tasks: picked,
    totalPoints: roundPoints(picked.reduce((total, task) => total + task.points, 0)),
    available: ordered.length,
  };
}

export function validateSimulationSetup({
  learning,
  subjectId = '',
  topic = 'all',
  mode = 'count',
  taskCount = 1,
  targetPoints = 0,
  durationMinutes = SIMULATION_DEFAULT_DURATION,
} = {}) {
  const pool = buildSimulationPool(learning, subjectId);
  if (!pool.subject) {
    return { ok: false, error: 'Bitte wähle ein Fach aus.', tasks: [], topics: [], durationMinutes: null };
  }
  if (!pool.tasks.length) {
    return {
      ok: false,
      error: SIMULATION_NO_TASKS_MESSAGE,
      subject: pool.subject,
      tasks: [],
      topics: [],
      durationMinutes: null,
    };
  }
  const minutes = normalizeSimulationDuration(durationMinutes);
  if (!minutes) {
    return {
      ok: false,
      error: `Bitte wähle eine Zeit zwischen ${SIMULATION_MIN_DURATION} und ${SIMULATION_MAX_DURATION} Minuten.`,
      subject: pool.subject,
      tasks: [],
      topics: pool.topics,
      durationMinutes: null,
    };
  }
  const selection = selectSimulationTasks(pool.tasks, { topic, mode, taskCount, targetPoints });
  if (!selection.ok) {
    return {
      ok: false,
      error: selection.error,
      subject: pool.subject,
      tasks: [],
      topics: pool.topics,
      durationMinutes: minutes,
      available: selection.available,
    };
  }
  const topicKey = simulationTopicKey(topic);
  const topicTitle =
    !topicKey || topicKey === 'all'
      ? 'Alle Themen'
      : cleanLine(selection.tasks[0]?.topic, 80) || 'Thema';
  return {
    ok: true,
    error: '',
    subject: pool.subject,
    subjectName: pool.subject.name || 'Fach',
    topics: pool.topics,
    tasks: selection.tasks,
    totalPoints: selection.totalPoints,
    available: selection.available,
    durationMinutes: minutes,
    topic: !topicKey || topicKey === 'all' ? 'all' : topicTitle,
    topicTitle,
    mode: mode === 'points' ? 'points' : 'count',
  };
}

// ---------------------------------------------------------------------------
// Session, timer and answer retention
// ---------------------------------------------------------------------------

export function createSimulationSession({
  subject = {},
  subjectName = '',
  topic = 'all',
  topicTitle = 'Alle Themen',
  tasks = [],
  durationMinutes = SIMULATION_DEFAULT_DURATION,
  startedAtMs = Date.now(),
  createdAt = nowIso(),
  mode = 'count',
  targetPoints = 0,
} = {}) {
  const minutes = normalizeSimulationDuration(durationMinutes) || SIMULATION_DEFAULT_DURATION;
  const start = Number.isFinite(Number(startedAtMs)) ? Number(startedAtMs) : Date.now();
  const cleanSubjectId = cleanLine(subject?.id, 80);
  const cleanSubjectName = cleanLine(subjectName || subject?.name, 80) || 'Fach';
  const cleanTasks = [];
  const usedIds = new Set();
  for (const raw of safeArray(tasks).slice(0, SIMULATION_MAX_TASKS)) {
    const task = normalizeSimulationTask(raw, cleanTasks.length, 'trainer');
    if (!task) continue;
    let taskId = cleanLine(task.id, 20) || `A${cleanTasks.length + 1}`;
    if (usedIds.has(taskId)) taskId = `A${cleanTasks.length + 1}`;
    usedIds.add(taskId);
    cleanTasks.push({ ...task, id: taskId, origin: 'stored' });
  }
  if (!cleanTasks.length) return null;
  const cleanTopic = cleanLine(topic, 80) || 'all';
  return {
    phase: 'running',
    id: learnId('examsim'),
    title: simulationTitle(cleanSubjectName),
    subjectId: cleanSubjectId,
    subjectName: cleanSubjectName,
    topic: cleanTopic,
    topicTitle: cleanLine(topicTitle, 80) || 'Alle Themen',
    mode: mode === 'points' ? 'points' : 'count',
    targetPoints: mode === 'points' ? roundPoints(targetPoints) : 0,
    tasks: cleanTasks,
    totalPoints: roundPoints(cleanTasks.reduce((sum, task) => sum + task.points, 0)),
    durationMinutes: minutes,
    createdAt: cleanLine(createdAt, 40) || nowIso(),
    startedAtMs: start,
    endAtMs: start + minutes * 60 * 1000,
    activeSinceMs: start,
    answers: {},
    currentIndex: 0,
    timeByTask: {},
    sourceNote: 'Aufgaben aus dem Prüfungstrainer',
  };
}

export function simulationRemainingSeconds(endAtMs, nowMs = Date.now()) {
  const end = Number(endAtMs);
  const now = Number(nowMs);
  if (!Number.isFinite(end) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.ceil((end - now) / 1000));
}

export function simulationUsedSeconds(session, nowMs = Date.now()) {
  const started = Number(session?.startedAtMs);
  if (!Number.isFinite(started)) return 0;
  const limitSeconds = Math.max(0, Math.round((Number(session?.durationMinutes) || 0) * 60));
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const end = Number(session?.endAtMs);
  const stop = Number.isFinite(end) ? Math.min(now, end) : now;
  const used = Math.max(0, Math.round((stop - started) / 1000));
  return limitSeconds > 0 ? Math.min(limitSeconds, used) : used;
}

export function simulationWarningLevel(remainingSeconds) {
  const seconds = Math.max(0, Number(remainingSeconds) || 0);
  if (seconds <= 0) return 'over';
  if (seconds <= SIMULATION_WARN_1_MIN_SECONDS) return '1min';
  if (seconds <= SIMULATION_WARN_5_MIN_SECONDS) return '5min';
  return 'none';
}

export function simulationWarningText(remainingSeconds) {
  const level = simulationWarningLevel(remainingSeconds);
  if (level === 'over') return 'Zeit abgelaufen – die Simulation wird abgegeben.';
  if (level === '1min') return 'Weniger als 1 Minute – gleich wird automatisch abgegeben.';
  if (level === '5min') return 'Noch 5 Minuten – plane den Rest gut ein.';
  return '';
}

export function simulationTimerTone(remainingSeconds) {
  const level = simulationWarningLevel(remainingSeconds);
  if (level === 'over') return 'over';
  if (level === '1min') return 'red';
  if (level === '5min') return 'yellow';
  return 'normal';
}

export function simulationClock(session, nowMs = Date.now()) {
  const remainingSeconds = simulationRemainingSeconds(session?.endAtMs, nowMs);
  const level = simulationWarningLevel(remainingSeconds);
  return {
    remainingSeconds,
    usedSeconds: simulationUsedSeconds(session, nowMs),
    level,
    tone: simulationTimerTone(remainingSeconds),
    warningText: simulationWarningText(remainingSeconds),
    expired: Boolean(session && session.phase === 'running' && Number(nowMs) >= Number(session.endAtMs)),
  };
}

export function shouldAutoSubmitSimulation(session, nowMs = Date.now()) {
  if (!session || session.phase !== 'running') return false;
  const end = Number(session.endAtMs);
  if (!Number.isFinite(end)) return false;
  return Number(nowMs) >= end;
}

export function setSimulationAnswer(session, taskId, value) {
  if (!session || !taskId) return session;
  const task = safeArray(session.tasks).find((entry) => entry.id === taskId);
  if (!task) return session;
  let nextValue = '';
  if (task.type === 'mc') {
    const index = Number(value);
    nextValue =
      value === '' || value === null || value === undefined
        ? ''
        : Number.isInteger(index) && index >= 0 && index < safeArray(task.options).length
          ? String(index)
          : '';
  } else {
    nextValue = cleanDraft(value, 2000);
  }
  return {
    ...session,
    answers: { ...(session.answers || {}), [taskId]: nextValue },
  };
}

export function simulationAnswerCount(session) {
  const tasks = safeArray(session?.tasks);
  const answers = isObject(session?.answers) ? session.answers : {};
  return tasks.filter((task) => String(answers[task.id] ?? '').trim() !== '').length;
}

function elapsedSinceActiveMs(session, nowMs) {
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const end = Number(session?.endAtMs);
  const stop = Number.isFinite(end) ? Math.min(now, end) : now;
  const active = Number(session?.activeSinceMs);
  if (!Number.isFinite(active)) return 0;
  return Math.max(0, stop - active);
}

export function switchSimulationTask(session, nextIndex, nowMs = Date.now()) {
  if (!session) return session;
  const tasks = safeArray(session.tasks);
  if (!tasks.length) return session;
  const max = tasks.length - 1;
  const index = Math.min(max, Math.max(0, Math.round(Number(nextIndex) || 0)));
  if (index === session.currentIndex) return session;
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const currentTask = tasks[session.currentIndex];
  const deltaSeconds = Math.max(0, Math.round(elapsedSinceActiveMs(session, now) / 1000));
  const timeByTask = { ...(session.timeByTask || {}) };
  if (currentTask && deltaSeconds > 0) {
    timeByTask[currentTask.id] = Math.max(0, Math.round(Number(timeByTask[currentTask.id]) || 0)) + deltaSeconds;
  }
  return {
    ...session,
    currentIndex: index,
    activeSinceMs: now,
    timeByTask,
  };
}

export function finalizeSimulationTaskTimes(session, nowMs = Date.now()) {
  if (!session) return session;
  const tasks = safeArray(session.tasks);
  const currentTask = tasks[session.currentIndex];
  if (!currentTask) return session;
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const deltaSeconds = Math.max(0, Math.round(elapsedSinceActiveMs(session, now) / 1000));
  const timeByTask = { ...(session.timeByTask || {}) };
  if (deltaSeconds > 0) {
    timeByTask[currentTask.id] =
      Math.max(0, Math.round(Number(timeByTask[currentTask.id]) || 0)) + deltaSeconds;
  }
  return { ...session, activeSinceMs: now, timeByTask };
}

export function normalizeActiveSimulation(raw, nowMs = Date.now()) {
  if (!isObject(raw) || raw.phase !== 'running') return null;
  const id = cleanLine(raw.id, 80);
  const startedAtMs = Number(raw.startedAtMs);
  const endAtMs = Number(raw.endAtMs);
  if (!id || !safeArray(raw.tasks).length || !Number.isFinite(startedAtMs) || !Number.isFinite(endAtMs)) {
    return null;
  }
  const tasks = [];
  const usedIds = new Set();
  for (const entry of safeArray(raw.tasks).slice(0, SIMULATION_MAX_TASKS)) {
    const task = normalizeSimulationTask(entry, tasks.length, 'trainer');
    if (!task) continue;
    let taskId = cleanLine(entry?.id, 20) || `A${tasks.length + 1}`;
    if (usedIds.has(taskId)) taskId = `A${tasks.length + 1}`;
    usedIds.add(taskId);
    tasks.push({ ...task, id: taskId, origin: 'stored' });
  }
  if (!tasks.length) return null;
  const answers = {};
  for (const task of tasks) {
    const value = isObject(raw.answers) ? raw.answers[task.id] : '';
    if (typeof value !== 'string') continue;
    if (task.type === 'mc') {
      const index = Number(value);
      answers[task.id] =
        value && Number.isInteger(index) && index >= 0 && index < safeArray(task.options).length
          ? String(index)
          : '';
    } else {
      answers[task.id] = cleanDraft(value, 2000);
    }
  }
  const timeByTask = {};
  if (isObject(raw.timeByTask)) {
    for (const task of tasks) {
      const seconds = Math.round(Number(raw.timeByTask[task.id]) || 0);
      if (seconds > 0) timeByTask[task.id] = Math.min(86400, seconds);
    }
  }
  const durationMinutes = normalizeSimulationDuration(raw.durationMinutes) || SIMULATION_DEFAULT_DURATION;
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  return {
    phase: 'running',
    id,
    title: cleanLine(raw.title, 100) || simulationTitle(raw.subjectName),
    subjectId: cleanLine(raw.subjectId, 80),
    subjectName: cleanLine(raw.subjectName, 80) || 'Fach',
    topic: cleanLine(raw.topic, 80) || 'all',
    topicTitle: cleanLine(raw.topicTitle, 80) || 'Alle Themen',
    mode: raw.mode === 'points' ? 'points' : 'count',
    targetPoints: roundPoints(raw.targetPoints),
    tasks,
    totalPoints: roundPoints(tasks.reduce((sum, task) => sum + task.points, 0)),
    durationMinutes,
    createdAt: cleanLine(raw.createdAt, 40) || nowIso(),
    startedAtMs,
    endAtMs,
    // Time while the page was closed or reloaded is not credited to a task.
    // The countdown keeps running from endAtMs, the task clock starts now.
    activeSinceMs: now,
    answers,
    currentIndex: Math.max(0, Math.min(tasks.length - 1, Math.round(Number(raw.currentIndex) || 0))),
    timeByTask,
    sourceNote: 'Aufgaben aus dem Prüfungstrainer',
  };
}

export function saveActiveSimulation(session, storage = globalThis.localStorage) {
  if (!session || session.phase !== 'running') return false;
  try {
    storage?.setItem(SIMULATION_ACTIVE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveSimulation(storage = globalThis.localStorage, nowMs = Date.now()) {
  try {
    const raw = storage?.getItem(SIMULATION_ACTIVE_KEY);
    if (!raw) return null;
    return normalizeActiveSimulation(JSON.parse(raw), nowMs);
  } catch {
    return null;
  }
}

export function clearActiveSimulation(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(SIMULATION_ACTIVE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function savePendingSimulation(payload, storage = globalThis.localStorage) {
  if (!isObject(payload) || !isObject(payload.attempt) || !safeArray(payload.attempt.tasks).length) {
    return false;
  }
  try {
    storage?.setItem(SIMULATION_PENDING_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadPendingSimulation(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SIMULATION_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isObject(parsed) || !isObject(parsed.attempt) || !safeArray(parsed.attempt.tasks).length) {
      return null;
    }
    return {
      attempt: parsed.attempt,
      submittedBecause: parsed.submittedBecause === 'time' ? 'time' : 'manual',
    };
  } catch {
    return null;
  }
}

export function clearPendingSimulation(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(SIMULATION_PENDING_KEY);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Grading, visible grade key, topic results and confirmation
// ---------------------------------------------------------------------------

export function gradeSimulationSession(
  session,
  { nowMs = Date.now(), completedAt = nowIso(), submittedBecause = 'manual' } = {},
) {
  if (!session) return null;
  const timed = finalizeSimulationTaskTimes(session, nowMs);
  const tasks = safeArray(timed.tasks).map((task) => {
    const graded = gradeMockTaskLocally(task, timed.answers?.[task.id] ?? '');
    const timeSeconds = Math.max(0, Math.round(Number(timed.timeByTask?.[task.id]) || 0));
    return {
      ...graded,
      points: task.points,
      maxPoints: task.points,
      timeSeconds,
      topic: cleanLine(task.topic, 80) || 'Allgemein',
    };
  });
  const totalPoints = roundPoints(tasks.reduce((sum, task) => sum + (Number(task.points) || 0), 0));
  const earnedPoints = roundPoints(tasks.reduce((sum, task) => sum + (Number(task.earnedPoints) || 0), 0));
  const anyAnswered = tasks.some((task) => !task.empty);
  const percent =
    totalPoints > 0 ? Math.max(0, Math.min(100, Math.round((earnedPoints / totalPoints) * 100))) : 0;
  const scaleEntry = anyAnswered ? gradeForPercent(percent) : null;
  const durationMinutes =
    normalizeSimulationDuration(timed.durationMinutes) || SIMULATION_DEFAULT_DURATION;
  return {
    id: cleanLine(timed.id, 80) || learnId('examsim'),
    title: cleanLine(timed.title, 100) || simulationTitle(timed.subjectName),
    subjectId: cleanLine(timed.subjectId, 80),
    subjectName: cleanLine(timed.subjectName, 80) || 'Fach',
    examId: null,
    libraryId: null,
    sources: [],
    tasks,
    totalPoints,
    earnedPoints,
    percent,
    grade: scaleEntry?.grade ?? null,
    gradeLabel: scaleEntry?.label || '',
    durationMinutes,
    timeUsedSeconds: simulationUsedSeconds(timed, nowMs),
    submittedBecause: submittedBecause === 'time' ? 'time' : 'manual',
    topics: [...new Map(tasks.map((task) => [simulationTopicKey(task.topic), task.topic])).entries()].map(
      ([, title]) => ({ title }),
    ),
    sourceNote: 'Aufgaben aus dem Prüfungstrainer',
    instructions: '',
    createdAt: cleanLine(timed.createdAt, 40) || completedAt,
    completedAt,
  };
}

export function buildSimulationTopicResults(input) {
  const tasks = Array.isArray(input) ? input : safeArray(input?.tasks);
  const groups = new Map();
  for (const task of tasks) {
    if (!task) continue;
    const title = cleanLine(task.topic, 80) || 'Allgemein';
    const key = simulationTopicKey(title);
    if (!groups.has(key)) {
      groups.set(key, {
        title,
        earnedPoints: 0,
        totalPoints: 0,
        count: 0,
      });
    }
    const group = groups.get(key);
    const max = Math.max(0, Number(task.points) || 0);
    const earned = Math.min(max, Math.max(0, Number(task.earnedPoints) || 0));
    group.earnedPoints = roundPoints(group.earnedPoints + earned);
    group.totalPoints = roundPoints(group.totalPoints + max);
    group.count += 1;
  }
  return [...groups.values()]
    .map((group) => {
      const percent =
        group.totalPoints > 0 ? Math.max(0, Math.min(100, Math.round((group.earnedPoints / group.totalPoints) * 100))) : 0;
      return {
        ...group,
        percent,
        strong: group.totalPoints > 0 && percent >= SIMULATION_STRONG_PCT,
      };
    })
    .sort((a, b) => a.percent - b.percent || a.title.localeCompare(b.title, 'de'));
}

/**
 * Adds the result to the grade history (the Notenübersicht's Notenverlauf).
 * Called only after the student confirms; no mockAttempts entry is added.
 */
export function applySimulationAttempt(learning, attempt) {
  const current = normalizeLearning(learning || {});
  if (!isObject(attempt) || !safeArray(attempt.tasks).length) return current;
  return applyMockAttempt(current, attempt, { kind: 'mock', recordAttempt: false });
}

export function simulationResultSaved(learning, attemptId) {
  if (!attemptId) return false;
  const data = normalizeLearning(learning || {});
  return safeArray(data.gradeHistory).some(
    (entry) => entry && entry.kind === 'mock' && String(entry.attemptId || '') === String(attemptId),
  );
}

export function simulationResultSummary(attempt) {
  if (!isObject(attempt)) {
    return { percent: 0, grade: null, gradeLabel: '', topicResults: [], strongTopics: [], weakTopics: [] };
  }
  const topicResults = buildSimulationTopicResults(attempt.tasks);
  const entry = attempt.grade ? gradeForPercent(attempt.percent) : null;
  return {
    percent: Math.max(0, Math.min(100, Math.round(Number(attempt.percent) || 0))),
    grade: Number.isInteger(Number(attempt.grade)) ? Number(attempt.grade) : null,
    gradeLabel: entry?.label || '',
    earnedLabel: formatPointNumber(attempt.earnedPoints),
    totalLabel: formatPointNumber(attempt.totalPoints),
    topicResults,
    strongTopics: topicResults.filter((topic) => topic.strong).sort((a, b) => b.percent - a.percent),
    weakTopics: topicResults.filter((topic) => !topic.strong),
  };
}
