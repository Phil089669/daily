/**
 * Public "Probeprüfung schreiben": topic choice, existing quiz/trainer
 * questions, a real clock, honest grading and a weaker-only topic proposal.
 *
 * Pure helpers only. No React, no DOM. Everything works without an AI key:
 * questions then come from quizzes and trainer tasks already on this device
 * and open answers are checked locally against the model answer.
 */
import { normalizeLearning, learnId, nowIso } from '../../src/lib/learning.js';
import { ensureTaskRubric, evaluateTaskGrade } from '../../src/lib/grades.js';
import { buildTrainerSources } from '../../src/lib/trainer.js';
import {
  TOPIC_STATUS_LABELS,
  cleanTopicTitle,
  getSubjectTopics,
  isWeakTopicStatus,
  normalizeTopicStatus,
  topicStatusLabel,
  topicStatusRank,
  withTopicStatuses,
} from './topicList.js';
import { demoIsolatedKey } from './demoMode.js';
export const MOCK_EXAM_DEFAULT_DURATION = 45;
export const MOCK_EXAM_MIN_DURATION = 10;
export const MOCK_EXAM_MAX_DURATION = 180;
export const MOCK_EXAM_MAX_QUESTIONS = 10;
export const MOCK_EXAM_MC_POINTS = 1;
export const MOCK_EXAM_OPEN_POINTS = 4;
export const MOCK_EXAM_STRONG_PCT = 67;
export const MOCK_EXAM_CANNOT_PCT = 40;
export const MOCK_EXAM_WARN_5_MIN_SECONDS = 5 * 60;
export const MOCK_EXAM_WARN_1_MIN_SECONDS = 60;
export const MOCK_EXAM_ACTIVE_KEY = demoIsolatedKey('dayclear.probeExam.active.v1');
export const MOCK_EXAM_PENDING_KEY = demoIsolatedKey('dayclear.probeExam.pending.v1');
export const MOCK_EXAM_LIBRARY_ID = 'probe-exam-v1';
export const MOCK_EXAM_NO_KEY_NOTE =
  'Kein KI-Schlüssel verbunden. Die Fragen kommen aus vorhandenen Inhalten: gespeicherten Quizfragen und Prüfungstrainer-Aufgaben zu deinen Themen. Die Uhr läuft auch ohne Schlüssel.';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

const roundHalf = (value) => Math.round((Number(value) || 0) * 2) / 2;

export function mockTopicKey(value) {
  return cleanLine(value, 120).toLowerCase();
}

export function formatMockClock(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

// ---------------------------------------------------------------------------
// Topic choice and setup
// ---------------------------------------------------------------------------

export function buildMockExamTopics(learning, subjectId) {
  if (!subjectId) return [];
  const normalized = withTopicStatuses(learning, normalizeLearning(learning));
  return getSubjectTopics(normalized, subjectId).map((topic) => {
    const status = normalizeTopicStatus(topic.status);
    return {
      id: topic.id,
      title: topic.title,
      status,
      statusLabel: topicStatusLabel(status),
      weak: isWeakTopicStatus(status),
    };
  });
}

/**
 * Default selection: the weak topics ("unsicher" / "kann ich nicht").
 * If every topic is already marked as safe, all topics are preselected so the
 * flow still works without forcing a manual selection.
 */
export function preselectMockTopics(topics) {
  const list = Array.isArray(topics) ? topics : [];
  const weak = list.filter((topic) => isWeakTopicStatus(normalizeTopicStatus(topic.status)));
  if (weak.length) return weak.map((topic) => topic.id);
  return list.map((topic) => topic.id);
}

export function normalizeMockExamDuration(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const minutes = Math.round(num);
  if (minutes < MOCK_EXAM_MIN_DURATION || minutes > MOCK_EXAM_MAX_DURATION) return null;
  return minutes;
}

export function validateMockExamSetup({
  subjectId = '',
  topics = [],
  selectedTopicIds = [],
  durationMinutes = MOCK_EXAM_DEFAULT_DURATION,
} = {}) {
  if (!subjectId) return { ok: false, error: 'Bitte wähle ein Fach aus.', topics: [], durationMinutes: null };
  const selected = new Set((Array.isArray(selectedTopicIds) ? selectedTopicIds : []).map(String));
  const chosen = (Array.isArray(topics) ? topics : []).filter((topic) => selected.has(String(topic.id)));
  if (!chosen.length) return { ok: false, error: 'Bitte wähle mindestens ein Thema aus.', topics: [], durationMinutes: null };
  const minutes = normalizeMockExamDuration(durationMinutes);
  if (!minutes) {
    return {
      ok: false,
      error: `Bitte wähle eine Dauer zwischen ${MOCK_EXAM_MIN_DURATION} und ${MOCK_EXAM_MAX_DURATION} Minuten.`,
      topics: chosen,
      durationMinutes: null,
    };
  }
  return { ok: true, error: '', topics: chosen, durationMinutes: minutes };
}

// ---------------------------------------------------------------------------
// Existing question pools: quiz attempts, saved quizzes, trainer tasks
// ---------------------------------------------------------------------------

const TOPIC_STOPWORDS = new Set([
  'und', 'oder', 'der', 'die', 'das', 'des', 'dem', 'den', 'ein', 'eine', 'einer', 'eines',
  'mit', 'von', 'zu', 'im', 'in', 'am', 'an', 'auf', 'fur', 'für', 'the', 'and', 'of',
]);

function topicTokens(value) {
  return mockTopicKey(value)
    .split(/[^a-z0-9äöüß]+/i)
    .filter((token) => token.length >= 3 && !TOPIC_STOPWORDS.has(token));
}

/** Conservative matching: exact, clear word containment or all topic tokens. */
export function mockTopicMatches(rawTopic, selectedTitle) {
  const a = mockTopicKey(rawTopic);
  const b = mockTopicKey(selectedTitle);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return true;
  const ta = topicTokens(a);
  const tb = topicTokens(b);
  if (!ta.length || !tb.length) return false;
  const [shorter, longer] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const longerSet = new Set(longer);
  return shorter.every((token) => longerSet.has(token));
}

function canonicalTopic(selectedTopics, rawTopic) {
  const list = Array.isArray(selectedTopics) ? selectedTopics : [];
  for (const topic of list) {
    if (mockTopicMatches(rawTopic, topic.title)) return topic;
  }
  return null;
}

function cleanQuestionTopic(raw, canonical) {
  const title = cleanTopicTitle(canonical?.title || raw?.topic || '');
  return title || 'Allgemein';
}

export function buildLocalMockQuestions(
  learning,
  subjectId,
  selectedTopics,
  { maxQuestions = MOCK_EXAM_MAX_QUESTIONS } = {},
) {
  const data = normalizeLearning(learning);
  const selected = (Array.isArray(selectedTopics) ? selectedTopics : [])
    .map((topic) =>
      typeof topic === 'string'
        ? { id: '', title: cleanTopicTitle(topic), status: 'unsure' }
        : { id: String(topic?.id || ''), title: cleanTopicTitle(topic?.title), status: normalizeTopicStatus(topic?.status) },
    )
    .filter((topic) => topic.title);
  const buckets = new Map(
    selected.map((topic) => [mockTopicKey(topic.title), { topic, mc: [], open: [] }]),
  );
  const seenPrompts = new Set();
  const ownedBySubject = (item) => !item?.subjectId || item.subjectId === subjectId;

  const addQuestion = (raw, source, forcedType = '') => {
    if (!isObject(raw)) return;
    const prompt = cleanBlock(raw.prompt, 1600);
    if (!prompt) return;
    const canonical = canonicalTopic(selected, raw.topic || '');
    if (!canonical) return;
    const promptKey = prompt.toLowerCase().replace(/\s+/g, ' ');
    if (seenPrompts.has(promptKey)) return;
    const bucket = buckets.get(mockTopicKey(canonical.title));
    if (!bucket) return;
    const type = forcedType || (raw.type === 'open' ? 'open' : raw.type === 'mc' ? 'mc' : raw.options ? 'mc' : raw.answer ? 'open' : '');
    if (type === 'mc') {
      const options = (Array.isArray(raw.options) ? raw.options : [])
        .map((option) => cleanLine(option, 220))
        .filter(Boolean)
        .slice(0, 6);
      const correctIndex = Number(raw.correctIndex);
      if (options.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
        return;
      }
      seenPrompts.add(promptKey);
      bucket.mc.push({
        type: 'mc',
        topic: cleanQuestionTopic(raw, canonical),
        topicId: canonical.id || '',
        prompt,
        options,
        correctIndex,
        answer: cleanBlock(raw.answer, 1200) || options[correctIndex],
        explanation: cleanBlock(raw.explanation, 600),
        points: MOCK_EXAM_MC_POINTS,
        source,
      });
      return;
    }
    if (type === 'open') {
      const answer = cleanBlock(raw.answer, 2500);
      if (!answer) return;
      seenPrompts.add(promptKey);
      bucket.open.push({
        type: 'open',
        topic: cleanQuestionTopic(raw, canonical),
        topicId: canonical.id || '',
        prompt,
        options: [],
        correctIndex: -1,
        answer,
        explanation: cleanBlock(raw.explanation, 600),
        points: MOCK_EXAM_OPEN_POINTS,
        source,
      });
    }
  };

  for (const artifact of data.library || []) {
    if (artifact.kind !== 'quiz' || !ownedBySubject(artifact)) continue;
    for (const question of artifact.questions || []) addQuestion(question, 'quiz');
  }
  for (const attempt of data.quizzes || []) {
    if (!ownedBySubject(attempt)) continue;
    for (const question of attempt.questions || []) addQuestion(question, 'quiz');
  }
  for (const question of data.missedQuestions || []) {
    if (!ownedBySubject(question)) continue;
    addQuestion(question, 'quiz');
  }
  for (const attempt of data.trainerAttempts || []) {
    if (attempt.subjectId !== subjectId || !cleanBlock(attempt.answer, 2500)) continue;
    addQuestion(
      {
        type: 'open',
        topic: attempt.topic,
        prompt: attempt.prompt,
        answer: attempt.answer,
        explanation: attempt.explanation,
      },
      'trainer',
      'open',
    );
  }
  for (const attempt of data.mockAttempts || []) {
    if (!ownedBySubject(attempt)) continue;
    for (const task of attempt.tasks || []) {
      if (!cleanBlock(task.answer, 2500)) continue;
      addQuestion(
        {
          type: 'open',
          topic: task.topic,
          prompt: task.prompt,
          answer: task.answer,
          explanation: task.explanation,
        },
        'mock',
        'open',
      );
    }
  }

  const interleave = (first, second) => {
    const out = [];
    const max = Math.max(first.length, second.length);
    for (let index = 0; index < max; index += 1) {
      if (first[index]) out.push(first[index]);
      if (second[index]) out.push(second[index]);
    }
    return out;
  };
  const queues = selected
    .map((topic) => {
      const bucket = buckets.get(mockTopicKey(topic.title));
      return bucket ? interleave(bucket.mc, bucket.open) : [];
    })
    .filter((queue) => queue.length > 0);
  const limit = Math.max(1, Math.min(20, Math.round(Number(maxQuestions) || MOCK_EXAM_MAX_QUESTIONS)));
  const picked = [];
  let added = true;
  while (picked.length < limit && added) {
    added = false;
    for (const queue of queues) {
      if (picked.length >= limit) break;
      if (!queue.length) continue;
      picked.push(queue.shift());
      added = true;
    }
  }
  const questions = picked.map((question, index) => ({ ...question, id: `Q${index + 1}` }));
  const availableKeys = new Set(
    selected
      .filter((topic) => {
        const bucket = buckets.get(mockTopicKey(topic.title));
        return bucket && (bucket.mc.length || bucket.open.length);
      })
      .map((topic) => mockTopicKey(topic.title)),
  );
  const missingTopics = selected
    .filter((topic) => !availableKeys.has(mockTopicKey(topic.title)))
    .map((topic) => ({ id: topic.id, title: topic.title }));
  return { questions, missingTopics };
}

/**
 * Picks the existing quiz generator when the subject has text sources and the
 * existing exam-trainer generator otherwise. Both return the same exam tasks
 * after normalisation; no new prompt or endpoint is introduced.
 */
export function buildMockExamAiRequest(learning, subject, selectedTopics, grade = '') {
  const subjectId = cleanLine(subject?.id, 80);
  const subjectName = cleanLine(subject?.name, 80);
  const titles = (Array.isArray(selectedTopics) ? selectedTopics : [])
    .map((topic) => cleanTopicTitle(typeof topic === 'string' ? topic : topic?.title))
    .filter(Boolean);
  if (!subjectId || !subjectName) return { error: 'Bitte wähle ein Fach aus.' };
  if (!titles.length) return { error: 'Bitte wähle mindestens ein Thema aus.' };
  const topic = titles.join(' · ').slice(0, 300);
  const sources = buildTrainerSources(learning, subjectId, titles.join(' ')).sources;
  const gradeValue = cleanLine(grade, 20);
  if (sources.length) {
    return {
      kind: 'quiz',
      payload: { topic, subjectName, sources, grade: gradeValue },
    };
  }
  return {
    kind: 'trainer',
    payload: {
      trainerMode: 'full',
      focusTopic: titles.join(', ').slice(0, 90),
      subjectName,
      examTitle: 'Probeprüfung',
      examType: 'Probeprüfung',
      grade: gradeValue,
      allowGeneralKnowledge: true,
      sources: [],
    },
  };
}

function questionsFromList(rawList, selectedTopics, { kind = 'open' } = {}) {
  const selected = (Array.isArray(selectedTopics) ? selectedTopics : [])
    .map((topic) => ({ id: String(topic?.id || ''), title: cleanTopicTitle(topic?.title) }))
    .filter((topic) => topic.title);
  const questions = [];
  const seen = new Set();
  for (const raw of Array.isArray(rawList) ? rawList : []) {
    if (!isObject(raw)) continue;
    const prompt = cleanBlock(raw.prompt, 1600);
    if (!prompt) continue;
    const key = prompt.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    const canonical = canonicalTopic(selected, raw.topic || '');
    if (!canonical) continue;
    const type = kind === 'quiz' ? (raw.type === 'mc' ? 'mc' : raw.type === 'open' ? 'open' : '') : 'open';
    if (type === 'mc') {
      const options = (Array.isArray(raw.options) ? raw.options : [])
        .map((option) => cleanLine(option, 220))
        .filter(Boolean)
        .slice(0, 6);
      const correctIndex = Number(raw.correctIndex);
      if (options.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
        continue;
      }
      seen.add(key);
      questions.push({
        type: 'mc',
        topic: cleanQuestionTopic(raw, canonical),
        topicId: canonical.id,
        prompt,
        options,
        correctIndex,
        answer: cleanBlock(raw.answer, 1200) || options[correctIndex],
        explanation: cleanBlock(raw.explanation, 600),
        points: MOCK_EXAM_MC_POINTS,
        source: 'ai',
      });
      continue;
    }
    const answer = cleanBlock(raw.answer, 2500);
    if (!answer) continue;
    seen.add(key);
    questions.push({
      type: 'open',
      topic: cleanQuestionTopic(raw, canonical),
      topicId: canonical.id,
      prompt,
      options: [],
      correctIndex: -1,
      answer,
      explanation: cleanBlock(raw.explanation, 600),
      points: MOCK_EXAM_OPEN_POINTS,
      source: 'ai',
    });
  }
  const limited = questions.slice(0, MOCK_EXAM_MAX_QUESTIONS).map((question, index) => ({
    ...question,
    id: `Q${index + 1}`,
  }));
  const covered = new Set(limited.map((question) => mockTopicKey(question.topic)));
  const missingTopics = selected
    .filter((topic) => !covered.has(mockTopicKey(topic.title)))
    .map((topic) => ({ id: topic.id, title: topic.title }));
  return { questions: limited, missingTopics };
}

export function questionsFromAiQuiz(questions, selectedTopics) {
  return questionsFromList(questions, selectedTopics, { kind: 'quiz' });
}

export function questionsFromAiMockTasks(tasks, selectedTopics) {
  return questionsFromList(tasks, selectedTopics, { kind: 'trainer' });
}

export function questionsFromAiResult(kind, result, selectedTopics) {
  if (kind === 'quiz') return questionsFromAiQuiz(result?.questions, selectedTopics);
  return questionsFromAiMockTasks(result?.tasks, selectedTopics);
}

/**
 * Ensures every selected topic appears at least once after AI generation.
 * AI questions stay first; missing topics are filled from the stored local
 * pool when available, and all questions are renumbered Q1..Qn.
 */
export function mergeMockQuestions(
  primaryQuestions,
  fallbackQuestions,
  selectedTopics,
  { maxQuestions = MOCK_EXAM_MAX_QUESTIONS } = {},
) {
  const selected = (Array.isArray(selectedTopics) ? selectedTopics : [])
    .map((topic) => ({
      id: String(topic?.id || ''),
      title: cleanTopicTitle(typeof topic === 'string' ? topic : topic?.title),
    }))
    .filter((topic) => topic.title);
  const limit = Math.max(1, Math.min(20, Math.round(Number(maxQuestions) || MOCK_EXAM_MAX_QUESTIONS)));
  const primary = (Array.isArray(primaryQuestions) ? primaryQuestions : []).filter(
    (question) => isObject(question) && question.prompt && question.answer,
  );
  const fallback = (Array.isArray(fallbackQuestions) ? fallbackQuestions : []).filter(
    (question) => isObject(question) && question.prompt && question.answer,
  );
  const canonical = (question) => canonicalTopic(selected, question.topic || '');
  const matchesTopic = (question, topic) => {
    const match = canonical(question);
    return Boolean(match) && mockTopicKey(match.title) === mockTopicKey(topic.title);
  };
  const used = new Set();
  const picked = [];
  const take = (list, topic) => {
    const hit = list.find((question) => !used.has(question) && matchesTopic(question, topic));
    if (!hit) return null;
    used.add(hit);
    return hit;
  };
  for (const topic of selected) {
    if (picked.length >= limit) break;
    const question = take(primary, topic) || take(fallback, topic);
    if (question) picked.push(question);
  }
  for (const list of [primary, fallback]) {
    for (const question of list) {
      if (picked.length >= limit) break;
      if (used.has(question) || !canonical(question)) continue;
      used.add(question);
      picked.push(question);
    }
  }
  const questions = picked.map((question, index) => ({ ...question, id: `Q${index + 1}` }));
  const covered = new Set(
    questions.map((question) => mockTopicKey(canonical(question)?.title || question.topic)),
  );
  const missingTopics = selected
    .filter((topic) => !covered.has(mockTopicKey(topic.title)))
    .map((topic) => ({ id: topic.id, title: topic.title }));
  return { questions, missingTopics };
}

// ---------------------------------------------------------------------------
// Session, timer and answer retention
// ---------------------------------------------------------------------------

export function createMockSession({
  subject = {},
  topics = [],
  questions = [],
  durationMinutes = MOCK_EXAM_DEFAULT_DURATION,
  startedAtMs = Date.now(),
  createdAt = nowIso(),
  sourceNote = '',
  grade = '',
} = {}) {
  const minutes = normalizeMockExamDuration(durationMinutes) || MOCK_EXAM_DEFAULT_DURATION;
  const start = Number.isFinite(Number(startedAtMs)) ? Number(startedAtMs) : Date.now();
  const tasks = (Array.isArray(questions) ? questions : []).map((question, index) => {
    const base = {
      id: cleanLine(question?.id, 20) || `Q${index + 1}`,
      type: question?.type === 'mc' ? 'mc' : 'open',
      topic: cleanLine(question?.topic, 80) || 'Allgemein',
      topicId: cleanLine(question?.topicId, 80),
      prompt: cleanBlock(question?.prompt, 1600),
      options: Array.isArray(question?.options) ? question.options.map((option) => cleanLine(option, 220)).filter(Boolean).slice(0, 6) : [],
      correctIndex: Number.isInteger(Number(question?.correctIndex)) ? Number(question.correctIndex) : -1,
      answer: cleanBlock(question?.answer, 2500),
      explanation: cleanBlock(question?.explanation, 600),
      points: question?.type === 'mc' ? MOCK_EXAM_MC_POINTS : MOCK_EXAM_OPEN_POINTS,
      source: cleanLine(question?.source, 20),
      origin: question?.source === 'ai' ? 'ai' : 'stored',
    };
    return { ...base, criteria: ensureTaskRubric(base) };
  });
  return {
    phase: 'running',
    id: learnId('probe'),
    title: `Probeprüfung: ${cleanLine(subject?.name, 80) || 'Fach'}`,
    subjectId: cleanLine(subject?.id, 80),
    subjectName: cleanLine(subject?.name, 80),
    grade: cleanLine(grade, 20),
    topics: (Array.isArray(topics) ? topics : []).map((topic) => ({
      id: String(topic?.id || ''),
      title: cleanTopicTitle(topic?.title),
      status: normalizeTopicStatus(topic?.status),
    })),
    tasks,
    durationMinutes: minutes,
    createdAt: cleanLine(createdAt, 40) || nowIso(),
    startedAtMs: start,
    endAtMs: start + minutes * 60 * 1000,
    answers: {},
    currentIndex: 0,
    sourceNote: cleanLine(sourceNote, 240),
  };
}

export function mockRemainingSeconds(endAtMs, nowMs = Date.now()) {
  const end = Number(endAtMs);
  const now = Number(nowMs);
  if (!Number.isFinite(end) || !Number.isFinite(now)) return 0;
  return Math.max(0, Math.ceil((end - now) / 1000));
}

export function mockUsedSeconds(session, nowMs = Date.now()) {
  const started = Number(session?.startedAtMs);
  if (!Number.isFinite(started)) return 0;
  const end = Number(session?.endAtMs);
  const limitSeconds = Math.max(0, Math.round((Number(session?.durationMinutes) || 0) * 60));
  const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const stop = Number.isFinite(end) ? Math.min(now, end) : now;
  const used = Math.max(0, Math.round((stop - started) / 1000));
  return limitSeconds > 0 ? Math.min(limitSeconds, used) : used;
}

export function mockWarningLevel(remainingSeconds) {
  const seconds = Math.max(0, Number(remainingSeconds) || 0);
  if (seconds <= 0) return 'over';
  if (seconds <= MOCK_EXAM_WARN_1_MIN_SECONDS) return '1min';
  if (seconds <= MOCK_EXAM_WARN_5_MIN_SECONDS) return '5min';
  return 'none';
}

export function mockWarningText(remainingSeconds) {
  const level = mockWarningLevel(remainingSeconds);
  if (level === 'over') return 'Zeit abgelaufen – die Probeprüfung wird abgegeben.';
  if (level === '1min') return 'Noch 1 Minute.';
  if (level === '5min') return 'Noch 5 Minuten.';
  return '';
}

export function mockTimerTone(remainingSeconds) {
  const level = mockWarningLevel(remainingSeconds);
  if (level === 'over') return 'over';
  if (level === '1min') return 'red';
  if (level === '5min') return 'yellow';
  return 'normal';
}

export function shouldAutoSubmitMock(session, nowMs = Date.now()) {
  if (!session || session.phase !== 'running') return false;
  const end = Number(session.endAtMs);
  if (!Number.isFinite(end)) return false;
  return Number(nowMs) >= end;
}

export function setMockAnswer(session, taskId, value) {
  if (!session || !taskId) return session;
  const task = (session.tasks || []).find((entry) => entry.id === taskId);
  if (!task) return session;
  let nextValue = '';
  if (task.type === 'mc') {
    const index = Number(value);
    nextValue = value === '' || value === null || value === undefined ? '' : Number.isInteger(index) ? String(index) : '';
  } else {
    nextValue = cleanBlock(value, 2000);
  }
  return {
    ...session,
    answers: { ...(session.answers || {}), [taskId]: nextValue },
  };
}

export function setMockCurrentIndex(session, index) {
  if (!session) return session;
  const max = Math.max(0, (session.tasks || []).length - 1);
  const next = Math.min(max, Math.max(0, Math.round(Number(index) || 0)));
  return { ...session, currentIndex: next };
}

export function mockAnswerCount(session) {
  const tasks = Array.isArray(session?.tasks) ? session.tasks : [];
  const answers = isObject(session?.answers) ? session.answers : {};
  return tasks.filter((task) => String(answers[task.id] ?? '').trim() !== '').length;
}

export function normalizeActiveMockSession(raw) {
  if (!isObject(raw) || raw.phase !== 'running') return null;
  const id = cleanLine(raw.id, 80);
  const endAtMs = Number(raw.endAtMs);
  const startedAtMs = Number(raw.startedAtMs);
  if (!id || !Array.isArray(raw.tasks) || !raw.tasks.length || !Number.isFinite(endAtMs) || !Number.isFinite(startedAtMs)) {
    return null;
  }
  const tasks = [];
  for (const entry of raw.tasks.slice(0, 20)) {
    if (!isObject(entry)) continue;
    const prompt = cleanBlock(entry.prompt, 1600);
    const answer = cleanBlock(entry.answer, 2500);
    if (!prompt || !answer) continue;
    const type = entry.type === 'mc' ? 'mc' : 'open';
    const options = Array.isArray(entry.options) ? entry.options.map((option) => cleanLine(option, 220)).filter(Boolean).slice(0, 6) : [];
    const correctIndex = Number(entry.correctIndex);
    if (type === 'mc' && (options.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length)) {
      continue;
    }
    const base = {
      id: cleanLine(entry.id, 20) || `Q${tasks.length + 1}`,
      type,
      topic: cleanLine(entry.topic, 80) || 'Allgemein',
      topicId: cleanLine(entry.topicId, 80),
      prompt,
      options: type === 'mc' ? options : [],
      correctIndex: type === 'mc' ? correctIndex : -1,
      answer,
      explanation: cleanBlock(entry.explanation, 600),
      points: type === 'mc' ? MOCK_EXAM_MC_POINTS : MOCK_EXAM_OPEN_POINTS,
      source: cleanLine(entry.source, 20),
      origin: entry.origin === 'ai' || entry.source === 'ai' ? 'ai' : 'stored',
    };
    tasks.push({ ...base, criteria: ensureTaskRubric(base) });
  }
  if (!tasks.length) return null;
  const answers = {};
  for (const task of tasks) {
    const value = isObject(raw.answers) ? raw.answers[task.id] : '';
    if (typeof value !== 'string') continue;
    if (task.type === 'mc') {
      const index = Number(value);
      answers[task.id] = value && Number.isInteger(index) && index >= 0 && index < task.options.length ? String(index) : '';
    } else {
      answers[task.id] = cleanBlock(value, 2000);
    }
  }
  const durationMinutes = normalizeMockExamDuration(raw.durationMinutes) || MOCK_EXAM_DEFAULT_DURATION;
  return {
    phase: 'running',
    id,
    title: cleanLine(raw.title, 100) || 'Probeprüfung',
    subjectId: cleanLine(raw.subjectId, 80),
    subjectName: cleanLine(raw.subjectName, 80),
    grade: cleanLine(raw.grade, 20),
    topics: Array.isArray(raw.topics)
      ? raw.topics.slice(0, 40).map((topic) => ({
          id: cleanLine(topic?.id, 80),
          title: cleanTopicTitle(topic?.title),
          status: normalizeTopicStatus(topic?.status),
        })).filter((topic) => topic.title)
      : [],
    tasks,
    durationMinutes,
    createdAt: cleanLine(raw.createdAt, 40) || nowIso(),
    startedAtMs,
    endAtMs,
    answers,
    currentIndex: Math.max(0, Math.min(tasks.length - 1, Math.round(Number(raw.currentIndex) || 0))),
    sourceNote: cleanLine(raw.sourceNote, 240),
  };
}

export function saveActiveMockSession(session, storage = globalThis.localStorage) {
  if (!session) return false;
  try {
    storage?.setItem(MOCK_EXAM_ACTIVE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveMockSession(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(MOCK_EXAM_ACTIVE_KEY);
    if (!raw) return null;
    return normalizeActiveMockSession(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearActiveMockSession(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(MOCK_EXAM_ACTIVE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** A finished exam with an open topic proposal survives tab changes/reloads. */
export function savePendingMockProposal(payload, storage = globalThis.localStorage) {
  if (
    !isObject(payload) ||
    !isObject(payload.result) ||
    !Array.isArray(payload.result.tasks) ||
    !Array.isArray(payload.proposal) ||
    !payload.proposal.length
  ) {
    return false;
  }
  try {
    storage?.setItem(MOCK_EXAM_PENDING_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadPendingMockProposal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(MOCK_EXAM_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !isObject(parsed) ||
      !isObject(parsed.result) ||
      !Array.isArray(parsed.result.tasks) ||
      !parsed.result.tasks.length ||
      !Array.isArray(parsed.proposal) ||
      !parsed.proposal.length
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingMockProposal(storage = globalThis.localStorage) {
  try {
    storage?.removeItem(MOCK_EXAM_PENDING_KEY);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Grading: local deterministic fallback and AI result normalisation
// ---------------------------------------------------------------------------

const ANSWER_STOPWORDS = new Set([
  'also', 'aber', 'alle', 'allem', 'allen', 'aller', 'alles', 'als', 'auch', 'auf', 'aus', 'bei',
  'beim', 'bin', 'bis', 'bist', 'da', 'damit', 'dann', 'das', 'dass', 'dein', 'dem', 'den',
  'denn', 'der', 'des', 'dich', 'die', 'dies', 'dir', 'doch', 'dort', 'du', 'durch', 'ein', 'eine',
  'einem', 'einen', 'einer', 'eines', 'er', 'es', 'etwas', 'für', 'fur', 'hat', 'haben', 'hier',
  'ich', 'ihr', 'ihre', 'im', 'in', 'ist', 'kann', 'man', 'mit', 'nach', 'nicht', 'noch', 'nur',
  'oder', 'ohne', 'sein', 'seine', 'sich', 'sie', 'sind', 'so', 'über', 'ueber', 'um', 'und',
  'vom', 'von', 'vor', 'war', 'was', 'wenn', 'werden', 'wie', 'wird', 'wo', 'zu', 'zum', 'zur',
  'the', 'and', 'of', 'is', 'are',
]);

const normalAnswerText = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function answerTokens(text) {
  const out = [];
  const seen = new Set();
  for (const token of normalAnswerText(text).split(' ')) {
    if (!token) continue;
    if (/^\d+$/.test(token)) {
      // numbers are strong content words, even one digit
    } else if (token.length < 2 || ANSWER_STOPWORDS.has(token)) {
      continue;
    }
    if (seen.has(token)) continue;
    seen.add(token);
    out.push(token);
  }
  return out;
}

function tokenPresentInAnswer(token, userWords) {
  if (userWords.includes(token)) return true;
  // Numbers must match as whole tokens: "12" must not satisfy "2".
  if (/^\d+$/.test(token)) return false;
  if (token.length >= 4) {
    const prefix = token.slice(0, Math.min(5, token.length));
    for (const word of userWords) {
      if (word.length >= 4 && word.startsWith(prefix)) return true;
      if (
        token.length >= 5 &&
        word.length >= 5 &&
        token.startsWith(word.slice(0, 5))
      ) {
        return true;
      }
    }
  }
  return false;
}

export function gradeOpenAnswerLocally(task, userAnswer) {
  const maxPoints = Math.max(0.5, roundHalf(task?.points ?? MOCK_EXAM_OPEN_POINTS) || MOCK_EXAM_OPEN_POINTS);
  const answer = cleanBlock(userAnswer, 2000);
  if (!answer) {
    return taskResultFromGrade(
      task,
      '',
      evaluateTaskGrade({
        task: { ...task, userAnswer: '', points: maxPoints },
        earnedPoints: 0,
        empty: true,
      }),
    );
  }
  const modelTokens = answerTokens(task?.answer || '');
  const userText = normalAnswerText(answer);
  const userWords = userText ? userText.split(' ') : [];
  const matched = [];
  const missing = [];
  let earned = 0;
  if (!modelTokens.length) {
    // Short model answers (for example "Ja" or just "x") are compared exactly.
    const modelText = normalAnswerText(task?.answer || '');
    if (modelText && userText === modelText) earned = maxPoints;
  } else {
    for (const token of modelTokens) {
      if (tokenPresentInAnswer(token, userWords)) matched.push(token);
      else missing.push(token);
    }
    const ratio = matched.length / modelTokens.length;
    earned = roundHalf(maxPoints * ratio);
    if (ratio >= 0.85) earned = maxPoints;
    else if (ratio < 0.15) earned = 0;
  }
  const missingList = missing.slice(0, 4).join(', ');
  const full = earned >= maxPoints;
  const feedback = full
    ? 'Die Kernaussagen der Musterlösung sind enthalten.'
    : missing.length
      ? `Von der Musterlösung fehlen noch: ${missingList}.`
      : 'Die Antwort stimmt nicht mit der Musterlösung überein.';
  const missingHint = full
    ? ''
    : missing.length
      ? `Es fehlten: ${missingList}.`
      : 'Vergleiche deine Antwort mit der Musterlösung und ergänze die fehlenden Schritte.';
  const graded = evaluateTaskGrade({
    task: { ...task, userAnswer: answer, points: maxPoints },
    earnedPoints: earned,
    feedback,
    missing: missingHint,
    repeat: full ? '' : `Musterlösung: ${cleanBlock(task?.answer, 280)}`,
    empty: false,
  });
  return taskResultFromGrade(task, answer, graded);
}

export function gradeMockTaskLocally(task, rawAnswer) {
  if (!task) return null;
  if (task.type === 'mc') {
    const maxPoints = Math.max(0.5, roundHalf(task.points ?? MOCK_EXAM_MC_POINTS) || MOCK_EXAM_MC_POINTS);
    const raw = rawAnswer === undefined || rawAnswer === null ? '' : String(rawAnswer);
    const selectedIndex = raw === '' ? -1 : Number(raw);
    const hasSelection = Number.isInteger(selectedIndex) && selectedIndex >= 0 && selectedIndex < (task.options || []).length;
    const userText = hasSelection ? task.options[selectedIndex] : '';
    if (!hasSelection) {
      return taskResultFromGrade(
        task,
        '',
        evaluateTaskGrade({
          task: { ...task, userAnswer: '', points: maxPoints },
          earnedPoints: 0,
          empty: true,
        }),
        { selectedIndex: -1 },
      );
    }
    const correct = selectedIndex === task.correctIndex;
    const correctText = task.options?.[task.correctIndex] || task.answer || '';
    const graded = evaluateTaskGrade({
      task: { ...task, userAnswer: userText, answer: correctText, points: maxPoints },
      earnedPoints: correct ? maxPoints : 0,
      feedback: correct ? 'Richtig.' : `Falsch. Richtig ist „${correctText}“.`,
      missing: correct
        ? ''
        : `Richtig ist „${correctText}“.${task.explanation ? ` ${task.explanation}` : ''}`,
      repeat: correct ? '' : `Richtig merken: ${correctText}.`,
      empty: false,
    });
    return taskResultFromGrade(task, userText, graded, { selectedIndex });
  }
  return gradeOpenAnswerLocally(task, rawAnswer);
}

export function taskResultFromAiGrade(task, userAnswer, graded) {
  const answer = cleanBlock(userAnswer, 2000);
  if (!answer) {
    return {
      ...gradeMockTaskLocally(task, ''),
      missing: 'Die Aufgabe wurde nicht bearbeitet.',
    };
  }
  if (!graded || typeof graded !== 'object') return gradeOpenAnswerLocally(task, answer);
  const maxPoints = Math.max(0.5, roundHalf(task?.points ?? MOCK_EXAM_OPEN_POINTS) || MOCK_EXAM_OPEN_POINTS);
  const rawEarned = Number(graded.earnedPoints ?? graded.points);
  const earned = Number.isFinite(rawEarned) ? Math.min(maxPoints, Math.max(0, roundHalf(rawEarned))) : 0;
  const normalized = evaluateTaskGrade({
    task: { ...task, userAnswer: answer, points: maxPoints },
    earnedPoints: earned,
    criteria: graded.criteria,
    verdict: graded.verdict,
    reason: graded.reason,
    strengths: graded.strengths,
    improvements: graded.improvements,
    example: graded.example,
    feedback: graded.feedback,
    missing: graded.missing,
    repeat: graded.repeat,
    empty: false,
  });
  if (!normalized.missing && earned < maxPoints) {
    normalized.missing =
      normalized.improvements?.[0] || 'Vergleiche mit der Musterlösung und ergänze die fehlenden Schritte.';
  }
  return taskResultFromGrade(task, answer, normalized);
}

function taskResultFromGrade(task, userAnswer, graded, extra = {}) {
  const maxPoints = Math.max(0.5, roundHalf(task?.points ?? (task?.type === 'mc' ? MOCK_EXAM_MC_POINTS : MOCK_EXAM_OPEN_POINTS)) || 5);
  const userText = cleanBlock(userAnswer, 2000);
  const empty = !userText;
  const evaluation = graded || {};
  const earned = empty
    ? 0
    : Math.min(maxPoints, Math.max(0, roundHalf(evaluation.earnedPoints ?? evaluation.points ?? 0)));
  return {
    id: cleanLine(task?.id, 20) || 'Q1',
    type: task?.type === 'mc' ? 'mc' : 'open',
    topic: cleanLine(task?.topic, 80) || 'Allgemein',
    topicId: cleanLine(task?.topicId, 80),
    prompt: cleanBlock(task?.prompt, 1600),
    options: Array.isArray(task?.options) ? task.options.map((option) => cleanLine(option, 220)).filter(Boolean).slice(0, 6) : [],
    correctIndex: Number.isInteger(Number(task?.correctIndex)) ? Number(task.correctIndex) : -1,
    answer: cleanBlock(task?.answer, 2500),
    explanation: cleanBlock(task?.explanation, 600),
    origin: task?.origin === 'stored' || task?.origin === 'local' || task?.origin === 'ai' ? task.origin : task?.source === 'ai' ? 'ai' : 'stored',
    userAnswer: empty ? '' : userText,
    earnedPoints: earned,
    points: maxPoints,
    feedback: cleanLine(evaluation.feedback, 320),
    missing: cleanLine(evaluation.missing, 320),
    repeat: cleanLine(evaluation.repeat, 320),
    criteria: Array.isArray(evaluation.criteria) ? evaluation.criteria : [],
    grade: empty ? null : evaluation.grade ?? null,
    percent: empty ? 0 : evaluation.percent ?? 0,
    verdict: cleanLine(evaluation.verdict, 300),
    reason: cleanLine(evaluation.reason, 700),
    strengths: Array.isArray(evaluation.strengths) ? evaluation.strengths.slice(0, 4) : [],
    improvements: Array.isArray(evaluation.improvements) ? evaluation.improvements.slice(0, 4) : [],
    example: cleanLine(evaluation.example, 500),
    empty,
    ...(Number.isInteger(extra.selectedIndex) ? { selectedIndex: extra.selectedIndex } : {}),
  };
}

export function missingHintForTask(task) {
  if (!task) return '';
  const explicit = cleanLine(task.missing, 320);
  if (explicit) return explicit;
  if (task.empty === true) return 'Die Aufgabe wurde nicht bearbeitet.';
  const improvement = Array.isArray(task.improvements) ? cleanLine(task.improvements[0], 320) : '';
  if (improvement) return improvement;
  return cleanLine(task.feedback, 320) || 'Vergleiche deine Antwort mit der Musterlösung.';
}

export function buildMockExamAttemptFromTasks({
  session = {},
  tasks = [],
  completedAt = nowIso(),
  nowMs = Date.now(),
  submittedBecause = 'manual',
} = {}) {
  const list = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
  const totalPoints = roundHalf(list.reduce((sum, task) => sum + (Number(task.points) || 0), 0));
  const earnedPoints = roundHalf(list.reduce((sum, task) => sum + (Number(task.earnedPoints) || 0), 0));
  return {
    id: cleanLine(session.id, 80) || learnId('probe'),
    libraryId: MOCK_EXAM_LIBRARY_ID,
    title: cleanLine(session.title, 100) || 'Probeprüfung',
    subjectId: cleanLine(session.subjectId, 80),
    subjectName: cleanLine(session.subjectName, 80),
    grade: cleanLine(session.grade, 20),
    examId: null,
    sources: [],
    tasks: list,
    totalPoints,
    earnedPoints,
    durationMinutes: normalizeMockExamDuration(session.durationMinutes) || MOCK_EXAM_DEFAULT_DURATION,
    timeUsedSeconds: mockUsedSeconds(session, nowMs),
    submittedBecause: submittedBecause === 'time' ? 'time' : 'manual',
    topics: (Array.isArray(session.topics) ? session.topics : []).map((topic) => ({
      id: String(topic?.id || ''),
      title: cleanTopicTitle(topic?.title || topic),
      status: normalizeTopicStatus(topic?.status),
    })).filter((topic) => topic.title),
    sourceNote: cleanLine(session.sourceNote, 240),
    instructions: '',
    createdAt: cleanLine(session.createdAt, 40) || completedAt,
    completedAt,
  };
}

export function gradeMockSessionLocally(session, { nowMs = Date.now(), completedAt = nowIso(), submittedBecause = 'manual' } = {}) {
  const tasks = (Array.isArray(session?.tasks) ? session.tasks : []).map((task) =>
    gradeMockTaskLocally(task, session?.answers?.[task.id] ?? ''),
  );
  return buildMockExamAttemptFromTasks({ session, tasks, completedAt, nowMs, submittedBecause });
}

// ---------------------------------------------------------------------------
// Topic results and weaker-only proposal
// ---------------------------------------------------------------------------

export function buildMockTopicResults(result, selectedTopics = []) {
  const tasks = Array.isArray(result?.tasks) ? result.tasks : Array.isArray(result) ? result : [];
  const selected = (Array.isArray(selectedTopics) ? selectedTopics : [])
    .map((topic) => ({
      id: String(topic?.id || ''),
      title: cleanTopicTitle(topic?.title || topic),
      status: normalizeTopicStatus(topic?.status),
    }))
    .filter((topic) => topic.title);
  const groups = new Map();
  tasks.forEach((task) => {
    if (!task) return;
    const rawTitle = cleanLine(task.topic, 80) || 'Allgemein';
    const canonical =
      selected.find((topic) => topic.id && topic.id === task.topicId) ||
      selected.find((topic) => mockTopicMatches(rawTitle, topic.title));
    const title = canonical?.title || rawTitle;
    const key = mockTopicKey(title);
    if (!groups.has(key)) {
      groups.set(key, {
        topicId: canonical?.id || cleanLine(task.topicId, 80),
        title,
        earnedPoints: 0,
        totalPoints: 0,
        count: 0,
      });
    }
    const group = groups.get(key);
    const max = Math.max(0, Number(task.points) || 0);
    const earned = Math.min(max, Math.max(0, Number(task.earnedPoints) || 0));
    group.earnedPoints = roundHalf(group.earnedPoints + earned);
    group.totalPoints = roundHalf(group.totalPoints + max);
    group.count += 1;
  });
  const order = new Map(selected.map((topic, index) => [mockTopicKey(topic.title), index]));
  return [...groups.values()]
    .map((group) => {
      const percent = group.totalPoints > 0 ? Math.round((group.earnedPoints / group.totalPoints) * 100) : 0;
      const strong = group.totalPoints > 0 && percent >= MOCK_EXAM_STRONG_PCT;
      const suggestedStatus = strong
        ? null
        : percent < MOCK_EXAM_CANNOT_PCT
          ? 'cannot'
          : 'unsure';
      return {
        ...group,
        percent,
        strong,
        suggestedStatus,
        statusLabel: strong ? TOPIC_STATUS_LABELS.safe : suggestedStatus ? TOPIC_STATUS_LABELS[suggestedStatus] : '',
      };
    })
    .sort(
      (a, b) =>
        Number(a.strong) - Number(b.strong) ||
        b.percent - a.percent ||
        (order.get(mockTopicKey(a.title)) ?? 99) - (order.get(mockTopicKey(b.title)) ?? 99) ||
        a.title.localeCompare(b.title, 'de'),
    );
}

/**
 * Builds the editable proposal after the exam. Only weaker changes are
 * proposed: a topic that is already weaker or equally marked is left alone,
 * and safe/good results never upgrade an existing status.
 */
export function buildMockExamTopicProposal(learning, subjectId, topicResults) {
  const current = isObject(learning) ? learning : {};
  const rawTopics = Array.isArray(current.trainerTopics) ? current.trainerTopics : [];
  const seen = new Set();
  const items = [];
  for (const group of Array.isArray(topicResults) ? topicResults : []) {
    if (!group || group.strong || !group.totalPoints) continue;
    const suggested = normalizeTopicStatus(group.suggestedStatus || 'unsure');
    if (suggested === 'safe') continue;
    let existing = rawTopics.find(
      (topic) =>
        isObject(topic) &&
        group.topicId &&
        String(topic.id || '') === String(group.topicId) &&
        (!subjectId || topic.subjectId === subjectId),
    );
    if (!existing) {
      existing = rawTopics.find(
        (topic) =>
          isObject(topic) &&
          topic.subjectId === subjectId &&
          mockTopicMatches(topic.title, group.title),
      );
    }
    if (!existing) continue;
    const id = String(existing.id || '');
    if (!id || seen.has(id)) continue;
    const currentStatus = normalizeTopicStatus(existing.status);
    if (topicStatusRank(suggested) >= topicStatusRank(currentStatus)) continue;
    seen.add(id);
    items.push({
      id,
      title: cleanTopicTitle(existing.title) || group.title,
      currentStatus,
      nextStatus: suggested,
      percent: Math.round(Number(group.percent) || 0),
      checked: true,
    });
  }
  return items;
}

export function toggleMockTopicProposal(items, id) {
  return (Array.isArray(items) ? items : []).map((item) =>
    item && item.id === id ? { ...item, checked: item.checked === false } : item,
  );
}

/**
 * Applies only checked items and only when the new status is weaker than the
 * status that is current at confirmation time. Unchecked items, upgrades and
 * equal statuses change nothing.
 */
export function applyMockTopicProposal(learning, items, { now = nowIso() } = {}) {
  const current = isObject(learning) ? learning : {};
  const rawTopics = Array.isArray(current.trainerTopics) ? current.trainerTopics : [];
  const checked = (Array.isArray(items) ? items : []).filter((item) => item && item.checked !== false);
  const byId = new Map(checked.map((item) => [String(item.id || ''), item]));
  const changed = [];
  let skipped = 0;
  const nextTopics = rawTopics.map((topic) => {
    if (!isObject(topic)) return topic;
    const item = byId.get(String(topic.id || ''));
    if (!item) return topic;
    const currentStatus = normalizeTopicStatus(topic.status);
    const nextStatus = normalizeTopicStatus(item.nextStatus);
    if (topicStatusRank(nextStatus) >= topicStatusRank(currentStatus)) {
      skipped += 1;
      return topic;
    }
    changed.push({
      id: String(topic.id || ''),
      title: cleanTopicTitle(topic.title) || cleanTopicTitle(item.title),
      from: currentStatus,
      to: nextStatus,
    });
    return { ...topic, status: nextStatus, updatedAt: now };
  });
  if (!changed.length) return { learning: current, changed: [], skipped };
  return { learning: { ...current, trainerTopics: nextTopics }, changed, skipped };
}
