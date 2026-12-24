/**
 * Public "Jetzt üben" round: three short tasks on one topic, graded together
 * with one AI call and saved as a real trainer attempt.
 *
 * The three tasks use the existing recall exercise type in three levels from
 * light to medium. They are built from the topic text that is already in the
 * app, so the whole round needs exactly one AI action: the grading of all
 * answers at the end. Leaving the round before that uses no action at all.
 */
import { toDateKey } from '../../src/lib/dates.js';
import { cleanAndNotify, cleanUserText } from '../../src/lib/cleanInput.js';
import { normalizeLearning } from '../../src/lib/learning.js';
import {
  appendGradeHistory,
  buildHistoryEntry,
  evaluateTaskGrade,
  formatPointNumber,
  gradeForPercent,
} from '../../src/lib/grades.js';
import { updateTrainerReviews } from '../../src/lib/trainer.js';
import { gradeMockTaskLocally } from './mockExam.js';
import { planTopicKey, topicLearningContent } from './studyPlan.js';
import { buildReadinessReport, READINESS_GRADE_MIN_TASKS, READINESS_WEAK_THRESHOLD } from './readiness.js';

export const PRACTICE_ROUND_TASKS = 3;
export const PRACTICE_TASK_POINTS = 6;
export const PRACTICE_ROUND_TOTAL = PRACTICE_ROUND_TASKS * PRACTICE_TASK_POINTS;
export const PRACTICE_ROUND_FALLBACK_SOURCE = 'Allgemeiner Erwartungshorizont';
export const PRACTICE_LOCAL_NOTE =
  'Diese Runde nutzt gespeicherte Aufgaben aus deiner Bibliothek, wenn vorhanden, sonst Aufgaben aus dem Thema, und vergleicht deine Antworten lokal mit der Musterlösung. Es wird keine KI-Aktion verbraucht.';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const cleanText = (value, max = 90) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const roundHalf = (value) => Math.round((Number(value) || 0) * 2) / 2;

const clampPercent = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
};

function hashText(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * One attempt per subject, topic and day. Finishing the same topic twice on
 * the same day replaces the earlier result instead of counting it twice.
 */
export function practiceRoundAttemptId({ subjectId = '', topic = '', today = '' } = {}) {
  const day = DATE_RE.test(today || '') ? today : toDateKey(new Date());
  return `practice-${hashText(`${subjectId || 'fach'}|${planTopicKey(topic)}|${day}`)}`;
}

const PRACTICE_TIERS = Object.freeze([
  {
    id: 'T1',
    difficulty: 'light',
    difficultyLabel: 'Leicht',
    focusLabel: 'Kernidee',
    prompt: (topic) => `Erkläre die Kernidee von „${topic}“ in ein bis zwei Sätzen.`,
    criteria: [
      {
        criterion: 'Kernidee',
        maxPoints: 3,
        expectation: 'Die zentrale Aussage ist fachlich richtig und knapp erklärt.',
      },
      {
        criterion: 'Fachbegriffe',
        maxPoints: 2,
        expectation: 'Die passenden Begriffe werden korrekt verwendet.',
      },
      {
        criterion: 'Klarheit',
        maxPoints: 1,
        expectation: 'Die Sätze sind verständlich und ohne Widerspruch.',
      },
    ],
  },
  {
    id: 'T2',
    difficulty: 'medium-light',
    difficultyLabel: 'Leicht bis mittel',
    focusLabel: 'Erklärung mit Beispiel',
    prompt: (topic) =>
      `Erkläre „${topic}“ mit den wichtigsten Regeln, Schritten oder Aussagen und nenne ein Beispiel.`,
    criteria: [
      {
        criterion: 'Inhalt',
        maxPoints: 3,
        expectation: 'Regeln, Schritte oder Aussagen sind fachlich richtig und vollständig erklärt.',
      },
      {
        criterion: 'Beispiel',
        maxPoints: 2,
        expectation: 'Das Beispiel passt zum Thema und macht den Inhalt nachvollziehbar.',
      },
      {
        criterion: 'Vollständigkeit',
        maxPoints: 1,
        expectation: 'Alle Teile der Aufgabe sind bearbeitet.',
      },
    ],
  },
  {
    id: 'T3',
    difficulty: 'medium',
    difficultyLabel: 'Mittel',
    focusLabel: 'Anwendung',
    prompt: (topic) =>
      `Erkläre „${topic}“ an einem eigenen Beispiel und beschreibe, worauf du dabei besonders achten musst.`,
    criteria: [
      {
        criterion: 'Eigenes Beispiel',
        maxPoints: 3,
        expectation: 'Das Beispiel ist fachlich richtig und passt zum Thema.',
      },
      {
        criterion: 'Begründung',
        maxPoints: 2,
        expectation: 'Die Begründung nennt den entscheidenden Zusammenhang oder typischen Fehler.',
      },
      {
        criterion: 'Fachbegriffe',
        maxPoints: 1,
        expectation: 'Die Fachbegriffe werden korrekt verwendet.',
      },
    ],
  },
]);

/**
 * Builds the three tasks for one topic from the reference text already in the
 * app (topic package, material or study note). If no material text is stored,
 * the round still works with a general expectation for the topic and says so
 * honestly; empty answers still never produce an invented note.
 */
export function buildPracticeRound(state, entry, { today = '' } = {}) {
  const subjectId = cleanText(entry?.subjectId, 80);
  const topic = cleanText(entry?.topic, 90) || 'Allgemein';
  const subjectName = cleanText(entry?.subjectName, 80) || 'Fach';
  const content = topicLearningContent(state, subjectId, topic);
  const storedText = [content.description, content.excerpt]
    .filter((part) => String(part || '').trim())
    .join('\n\n')
    .trim()
    .slice(0, 2400);
  const hasReference = Boolean(storedText);
  const fallbackReference = `Thema: ${topic} (${subjectName}). Erwartet werden die zentrale Aussage, die wichtigsten Regeln oder Schritte, ein passendes Beispiel und die korrekten Fachbegriffe.`;
  const referenceText = hasReference ? storedText : fallbackReference;
  const sourceLabel = content.sourceLabel || PRACTICE_ROUND_FALLBACK_SOURCE;
  const tasks = PRACTICE_TIERS.map((tier) => ({
    id: tier.id,
    topic,
    origin: 'local',
    prompt: tier.prompt(topic),
    points: PRACTICE_TASK_POINTS,
    maxPoints: PRACTICE_TASK_POINTS,
    answer: referenceText,
    explanation: hasReference
      ? `Vergleich mit dem Materialtext: ${sourceLabel}`
      : 'Ohne Materialtext in der App: Bewertung nach allgemeinem Erwartungshorizont zum Thema.',
    criteria: tier.criteria.map((criterion) => ({ ...criterion })),
    difficulty: tier.difficulty,
    difficultyLabel: tier.difficultyLabel,
    focusLabel: tier.focusLabel,
    referenceFallback: !hasReference,
  }));
  return {
    subjectId,
    subjectName,
    topic,
    today: DATE_RE.test(today || '') ? today : '',
    sourceLabel,
    referenceText,
    hasReference,
    fallbackReference: !hasReference,
    tasks,
    totalPoints: PRACTICE_ROUND_TOTAL,
  };
}

/** Clear sentence for the UI when a round runs without AI. */
export function localPracticeNote(reason = '', { prefix = true } = {}) {
  const lead =
    reason === 'missing-key'
      ? 'Keine KI verbunden.'
      : reason === 'quota'
        ? 'Alle KI-Aktionen sind aufgebraucht.'
        : reason === 'offline'
          ? 'KI gerade nicht erreichbar.'
          : reason === 'limit'
            ? 'KI-Kostenbremse erreicht.'
            : '';
  if (!prefix) return PRACTICE_LOCAL_NOTE;
  return lead ? `${lead} ${PRACTICE_LOCAL_NOTE}` : PRACTICE_LOCAL_NOTE;
}

/**
 * Collects stored tasks for the same subject and topic: saved mock/trainer
 * artifacts and trainer attempts from the local learning library. Newest first,
 * deduplicated by prompt, without inventing any content.
 */
export function collectStoredPracticeTasks(state, entry = {}) {
  const learning = normalizeLearning(state?.learning || {});
  const subjectId = cleanText(entry?.subjectId, 80);
  const topicKey = planTopicKey(entry?.topic || '');
  const out = [];
  const seen = new Set();
  const topicMatches = (value) => {
    const key = planTopicKey(value || '');
    if (!key || !topicKey) return false;
    return key === topicKey || key.includes(topicKey) || topicKey.includes(key);
  };
  const subjectMatches = (value) =>
    !subjectId || !cleanText(value, 80) || cleanText(value, 80) === subjectId;
  const pushTask = (raw, meta = {}) => {
    if (out.length >= PRACTICE_ROUND_TASKS) return false;
    const prompt = cleanText(raw?.prompt, 1600);
    const answer = cleanText(raw?.answer, 2500);
    if (!prompt || !answer) return false;
    const key = prompt.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) return false;
    seen.add(key);
    const pointsRaw = Number(raw?.points ?? raw?.maxPoints);
    const points = Number.isFinite(pointsRaw) && pointsRaw > 0
      ? Math.min(20, Math.max(0.5, roundHalf(pointsRaw)))
      : PRACTICE_TASK_POINTS;
    const topic = cleanText(raw?.topic, 80) || meta.topic || cleanText(entry?.topic, 90) || 'Allgemein';
    out.push({
      id: `S${out.length + 1}`,
      topic,
      prompt,
      answer,
      explanation: cleanText(raw?.explanation, 600),
      points,
      maxPoints: points,
      criteria: Array.isArray(raw?.criteria) ? raw.criteria : [],
      difficulty: 'stored',
      difficultyLabel: 'Gespeichert',
      focusLabel: meta.sourceLabel || 'Gespeicherte Aufgabe',
      origin: 'stored',
    });
    return true;
  };
  const sources = [];
  for (const artifact of Array.isArray(learning.library) ? learning.library : []) {
    if (!artifact || !subjectMatches(artifact.subjectId)) continue;
    if (artifact.kind !== 'mock' && artifact.kind !== 'trainer') continue;
    const tasks = Array.isArray(artifact.tasks) ? artifact.tasks : [];
    if (!tasks.length) continue;
    const artifactTopic = artifact.topic || artifact.title || '';
    const sourceLabel =
      artifact.kind === 'mock' ? 'Aus gespeicherter Probeprüfung' : 'Aus gespeichertem Prüfungstrainer';
    for (const task of tasks) {
      const taskTopic = task?.topic || artifactTopic;
      if (!topicMatches(taskTopic) && !topicMatches(artifactTopic) && !topicMatches(artifact.title)) continue;
      sources.push({ raw: task, meta: { topic: taskTopic, sourceLabel } });
    }
  }
  for (const attempt of Array.isArray(learning.trainerAttempts) ? learning.trainerAttempts : []) {
    if (!attempt || !subjectMatches(attempt.subjectId)) continue;
    if (!topicMatches(attempt.topic || entry?.topic || '')) continue;
    sources.push({
      raw: {
        ...attempt,
        topic: attempt.topic || entry?.topic,
        points: attempt.points,
      },
      meta: { topic: attempt.topic || entry?.topic || '', sourceLabel: 'Aus gespeichertem Prüfungstrainer' },
    });
  }
  for (const item of sources) {
    if (out.length >= PRACTICE_ROUND_TASKS) break;
    pushTask(item.raw, item.meta);
  }
  // If the topic has too few stored tasks, fill from the same subject.
  if (out.length < PRACTICE_ROUND_TASKS) {
    for (const artifact of Array.isArray(learning.library) ? learning.library : []) {
      if (out.length >= PRACTICE_ROUND_TASKS) break;
      if (!artifact || !subjectMatches(artifact.subjectId)) continue;
      if (artifact.kind !== 'mock' && artifact.kind !== 'trainer') continue;
      const sourceLabel =
        artifact.kind === 'mock' ? 'Aus gespeicherter Probeprüfung' : 'Aus gespeichertem Prüfungstrainer';
      for (const task of Array.isArray(artifact.tasks) ? artifact.tasks : []) {
        if (out.length >= PRACTICE_ROUND_TASKS) break;
        pushTask(task, { topic: task?.topic || artifact.topic || artifact.title || '', sourceLabel });
      }
    }
    for (const attempt of Array.isArray(learning.trainerAttempts) ? learning.trainerAttempts : []) {
      if (out.length >= PRACTICE_ROUND_TASKS) break;
      if (!attempt || !subjectMatches(attempt.subjectId)) continue;
      pushTask(
        { ...attempt, topic: attempt.topic || entry?.topic, points: attempt.points },
        { topic: attempt.topic || entry?.topic || '', sourceLabel: 'Aus gespeichertem Prüfungstrainer' },
      );
    }
  }
  return out.slice(0, PRACTICE_ROUND_TASKS);
}

/**
 * Local "Jetzt üben" round without AI: reuses up to three stored tasks for
 * the subject/topic and fills the rest with the three topic templates. All
 * answers are compared locally with the model solution; no AI action is used.
 */
export function buildLocalPracticeRound(state, entry, { today = '' } = {}) {
  const base = buildPracticeRound(state, entry, { today });
  const stored = collectStoredPracticeTasks(state, entry);
  const tasks = stored.map((task, index) => ({ ...task, id: `L${index + 1}` }));
  const templates = base.tasks.map((task) => ({ ...task, origin: 'local' }));
  for (const template of templates) {
    if (tasks.length >= PRACTICE_ROUND_TASKS) break;
    if (tasks.some((task) => task.prompt.toLowerCase() === template.prompt.toLowerCase())) continue;
    tasks.push({ ...template, id: `L${tasks.length + 1}` });
  }
  const trimmed = tasks.slice(0, PRACTICE_ROUND_TASKS);
  return {
    ...base,
    tasks: trimmed,
    totalPoints: roundHalf(trimmed.reduce((sum, task) => sum + (Number(task.points) || 0), 0)),
    local: true,
    mode: 'local',
    storedCount: stored.length,
    templateCount: trimmed.filter((task) => task.origin === 'local').length,
    note: PRACTICE_LOCAL_NOTE,
  };
}

export function emptyPracticeAnswers(round) {
  const answers = {};
  for (const task of round?.tasks || []) answers[task.id] = '';
  return answers;
}

/** Small pure state helpers for the running round and a clean cancel. */
export function createPracticeSession(round) {
  return {
    phase: 'running',
    step: 0,
    answers: emptyPracticeAnswers(round),
    result: null,
    error: '',
    actionUsed: 0,
  };
}

export function setPracticeAnswer(session, taskId, value) {
  if (!session || !taskId) return session;
  return {
    ...session,
    answers: { ...session.answers, [taskId]: String(value ?? '').slice(0, 2000) },
  };
}

export function setPracticeStep(session, step, taskCount) {
  const max = Math.max(0, Math.round(Number(taskCount) || 0) - 1);
  const next = Math.min(max, Math.max(0, Math.round(Number(step) || 0)));
  return { ...session, step: next };
}

export function markPracticeGrading(session) {
  return { ...session, phase: 'grading', error: '' };
}

export function markPracticeError(session, message) {
  return { ...session, phase: 'running', error: String(message || ''), actionUsed: 0 };
}

export function markPracticeResult(session, result) {
  return {
    ...session,
    phase: 'result',
    result,
    error: '',
    actionUsed: result?.usedAi ? 1 : 0,
  };
}

/**
 * Cancels a running round before grading. No answer is saved and no AI action
 * is used because the single AI call only starts when the round is submitted.
 */
export function cancelPracticeSession(session) {
  return {
    ...(session || {}),
    phase: 'cancelled',
    answers: {},
    result: null,
    error: '',
    attempt: null,
    actionUsed: 0,
  };
}

/**
 * Prepares the single AI grading request. Empty answers are left out and get
 * 0 points locally, so the AI never invents points for a blank task.
 */
export function buildPracticeRoundRequest(round, answers = {}) {
  const answered = [];
  for (let index = 0; index < (round?.tasks || []).length; index += 1) {
    const task = round.tasks[index];
    const answer = cleanAndNotify(answers?.[task.id] ?? '', { maxLength: 2000 }).trim();
    if (!answer) continue;
    answered.push({ task, index, answer });
  }
  if (!answered.length) return null;
  const tasks = answered.map(({ task }, position) => ({
    id: `T${position + 1}`,
    topic: task.topic,
    prompt: task.prompt,
    points: task.points,
    answer: task.answer,
    explanation: task.explanation,
    criteria: task.criteria,
  }));
  const requestAnswers = {};
  answered.forEach(({ answer }, position) => {
    requestAnswers[`T${position + 1}`] = answer;
  });
  return { answered, tasks, answers: requestAnswers };
}

function hintForTask(evaluated) {
  const improvements = Array.isArray(evaluated?.improvements) ? evaluated.improvements : [];
  return (
    cleanText(improvements[0], 280) ||
    cleanText(evaluated?.repeat, 280) ||
    cleanText(evaluated?.feedback, 280) ||
    'Lies die Aufgabe noch einmal und notiere zuerst die gefragten Begriffe.'
  );
}

function evaluatedStorageTask(task, answerText, evaluated) {
  return {
    id: task.id,
    topic: task.topic,
    origin: task.origin === 'stored' || task.origin === 'local' ? task.origin : 'ai',
    prompt: task.prompt,
    points: task.points,
    maxPoints: task.points,
    answer: task.answer,
    explanation: task.explanation || '',
    criteria: evaluated.criteria || task.criteria || [],
    userAnswer: answerText,
    earnedPoints: evaluated.earnedPoints,
    feedback: evaluated.feedback || '',
    missing: evaluated.missing || '',
    repeat: evaluated.repeat || '',
    grade: evaluated.grade ?? null,
    percent: evaluated.percent ?? 0,
    verdict: evaluated.verdict || '',
    reason: evaluated.reason || '',
    strengths: evaluated.strengths || [],
    improvements: evaluated.improvements || [],
    example: evaluated.example || '',
    empty: evaluated.empty === true,
    referenceFallback: task.referenceFallback === true || evaluated.referenceFallback === true,
    difficulty: task.difficulty || '',
    difficultyLabel: task.difficultyLabel || '',
    hint: hintForTask(evaluated),
  };
}

/**
 * Grades the answers of one round. All non-empty answers are sent in one AI
 * call; empty answers get 0 points with a hint and never reach the AI. An
 * all-empty round uses no AI call and gives no invented note.
 */

/**
 * Formal fallback for template tasks without material text. A keyword check
 * against the general expectation text would only look for meta words like
 * the topic name, so it checks structure instead and says clearly that the
 * subject-matter correctness stays open.
 */
function gradeFallbackPracticeTask(task, answerText) {
  const maxPoints = Math.max(
    0.5,
    roundHalf(task?.points ?? PRACTICE_TASK_POINTS) || PRACTICE_TASK_POINTS,
  );
  const text = cleanText(answerText, 2000);
  if (!text) return null;
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, ' ')
    .trim();
  const words = normalized ? normalized.split(' ').filter((word) => word.length >= 2) : [];
  const wordCount = words.length;
  const topicWords = cleanText(task?.topic, 80)
    .toLowerCase()
    .split(/[^a-z0-9äöüß]+/i)
    .filter((word) => word.length >= 4);
  const topicStems = [
    ...new Set(
      topicWords.flatMap((word) => [
        word,
        word.replace(/(ungen|ung|en|e|n|s)$/i, ''),
      ]),
    ),
  ].filter((word) => word.length >= 4);
  const hasTopic = topicStems.some((stem) => normalized.includes(stem));
  const hasExample = /(zum beispiel|beispiel|z\.\s?b\.|bsp\.|etwa|angenommen|für x|f\(x\)|=)/i.test(text);
  const sentenceCount =
    (text.match(/[.!?](?:\s|$)/g) || []).length + (text.includes('\n') ? 1 : 0);
  const hasLength = wordCount >= 6;
  const hasStructure = wordCount >= 10 && (sentenceCount >= 1 || wordCount >= 18);
  const missing = [];
  if (!hasLength) missing.push('mehr Ausführung (mindestens ein Satz)');
  if (!hasTopic) missing.push('klarer Bezug zum Thema');
  if (!hasExample) missing.push('ein Beispiel oder eine Formel');
  if (!hasStructure) missing.push('ein vollständiger Satz oder Rechenweg');
  let ratio = 0;
  if (hasLength) ratio += 0.35;
  if (hasTopic) ratio += 0.2;
  if (hasExample) ratio += 0.25;
  if (hasStructure) ratio += 0.2;
  const earned = ratio >= 0.99 ? maxPoints : roundHalf(maxPoints * ratio);
  const full = earned >= maxPoints;
  const feedback = full
    ? 'Formal geprüft: Umfang, Themenbezug, Beispiel und Aufbau passen. Ohne Materialtext in der App bleibt die fachliche Richtigkeit offen – gleiche sie mit deinem Heft ab.'
    : `Formal geprüft (ohne Materialtext): Noch offen: ${missing.join(', ')}. Die fachliche Richtigkeit bleibt offen.`;
  const improvements = missing.length
    ? [`Ergänze: ${missing.join(', ')}.`]
    : ['Gleiche deine Antwort mit Heft oder Material ab, weil kein Materialtext in der App liegt.'];
  const graded = evaluateTaskGrade({
    task: { ...task, userAnswer: text, points: maxPoints },
    earnedPoints: earned,
    verdict: full ? 'Formal vollständig.' : 'Formal noch ausbaufähig.',
    strengths: hasLength && hasTopic ? ['Themenbezug und Umfang sind erkennbar.'] : [],
    improvements,
    feedback,
    missing: missing.length
      ? `Ohne Materialtext nur formal geprüft; noch offen: ${missing.join(', ')}.`
      : 'Ohne Materialtext nur formal geprüft; die fachliche Richtigkeit bleibt offen.',
    repeat: full ? '' : `Formal ergänzen: ${missing.join(', ')}.`,
    empty: false,
  });
  return { ...graded, referenceFallback: true };
}

export async function evaluatePracticeRound({
  round,
  answers = {},
  entry = {},
  subjectName = '',
  learnApi,
  runAiAction,
  now = new Date().toISOString(),
  today = '',
  local = false,
} = {}) {
  const request = buildPracticeRoundRequest(round, answers);
  const rawByTaskId = new Map();
  let usedAi = false;

  if (local) {
    for (const task of round?.tasks || []) {
      const answerText = cleanUserText(answers?.[task.id] ?? '', { maxLength: 2000 }).text.trim();
      if (!answerText) continue;
      const localResult = task.referenceFallback
        ? gradeFallbackPracticeTask(task, answerText)
        : gradeMockTaskLocally(task, answerText);
      if (!localResult) continue;
      rawByTaskId.set(task.id, {
        points: localResult.earnedPoints ?? 0,
        earnedPoints: localResult.earnedPoints ?? 0,
        criteria: localResult.criteria || [],
        verdict: localResult.verdict || '',
        reason: localResult.reason || '',
        strengths: localResult.strengths || [],
        improvements: localResult.improvements || [],
        example: localResult.example || '',
        feedback: localResult.feedback || '',
        missing: localResult.missing || '',
        repeat: localResult.repeat || '',
      });
    }
  } else if (request) {
    const gradeAndValidate = async () => {
      const data = await learnApi.gradeMockExam({
        tasks: request.tasks,
        answers: request.answers,
        subjectName: subjectName || round?.subjectName || '',
        examTitle: 'Jetzt üben',
      });
      const results = Array.isArray(data?.result?.results) ? data.result.results : [];
      const parsed = request.tasks.map((task, index) => {
        const raw = results.find((item) => item?.id === task.id) || results[index] || null;
        const rawPoints = raw?.points ?? raw?.earnedPoints;
        if (
          !raw ||
          rawPoints === null ||
          rawPoints === undefined ||
          rawPoints === '' ||
          !Number.isFinite(Number(rawPoints))
        ) {
          throw new Error(
            'Die Bewertung kam ohne verwertbares Ergebnis zurück. Bitte versuche es noch einmal.',
          );
        }
        return { taskId: task.id, raw };
      });
      return { data, parsed };
    };
    const graded = await (runAiAction
      ? runAiAction('trainer-grade', gradeAndValidate)
      : gradeAndValidate());
    usedAi = true;
    request.answered.forEach((item, index) => {
      rawByTaskId.set(item.task.id, graded.parsed[index].raw);
    });
  }

  const tasks = (round?.tasks || []).map((task) => {
    const answerText = String(answers?.[task.id] ?? '').trim();
    if (!answerText) {
      const emptyEvaluated = evaluateTaskGrade({
        task: { ...task, userAnswer: '' },
        earnedPoints: 0,
        empty: true,
      });
      return evaluatedStorageTask(task, '', emptyEvaluated);
    }
    const raw = rawByTaskId.get(task.id) || {};
    const rawPoints = Number(raw.points ?? raw.earnedPoints ?? 0);
    const earned = Math.min(task.points, Math.max(0, roundHalf(rawPoints)));
    const evaluated = evaluateTaskGrade({
      task: { ...task, userAnswer: answerText },
      earnedPoints: earned,
      criteria: raw.criteria ?? null,
      verdict: raw.verdict ?? '',
      reason: raw.reason ?? '',
      strengths: raw.strengths ?? [],
      improvements: raw.improvements ?? [],
      example: raw.example ?? '',
      feedback: raw.feedback ?? '',
      missing: raw.missing ?? '',
      repeat: raw.repeat ?? '',
      empty: false,
    });
    return evaluatedStorageTask(task, answerText, evaluated);
  });

  const totalPoints = roundHalf(tasks.reduce((sum, task) => sum + (Number(task.points) || 0), 0));
  const earnedPoints = roundHalf(
    tasks.reduce((sum, task) => sum + (Number(task.earnedPoints) || 0), 0),
  );
  const answeredCount = tasks.filter((task) => !task.empty).length;
  const allEmpty = answeredCount === 0;
  const percent = totalPoints > 0 ? clampPercent((earnedPoints / totalPoints) * 100) : 0;
  const enoughForGrade = tasks.length >= READINESS_GRADE_MIN_TASKS;
  const scale = !allEmpty && enoughForGrade && totalPoints > 0 ? gradeForPercent(percent) : null;
  const grade = scale?.grade ?? null;
  const gradeWord = scale?.label || '';
  const pointsLabel = `${formatPointNumber(earnedPoints)} von ${formatPointNumber(totalPoints)} Punkten`;
  const feedback = allEmpty
    ? 'Keine Antwort abgegeben – für diese Runde gibt es keine Note.'
    : `${answeredCount} von ${tasks.length} Aufgaben beantwortet. ${
        grade ? `Das ist ${gradeWord}: Note ${grade}.` : 'Noch keine Note.'
      }`;
  const gradeNote = grade
    ? `Note ${grade}: ${gradeWord}.`
    : 'Keine Note: Alle Antworten waren leer.';

  const attemptId = practiceRoundAttemptId({
    subjectId: entry?.subjectId || round?.subjectId || '',
    topic: round?.topic || entry?.topic || '',
    today: today || toDateKey(new Date(now)),
  });
  const durationMinutes = Math.min(180, Math.max(5, Math.round(Number(entry?.minutes) || 15)));
  const attempt = {
    id: attemptId,
    runId: attemptId,
    libraryId: null,
    gradingMode: local ? 'local' : 'ai',
    usedAi,
    examId: entry?.examId || null,
    title: `Jetzt üben: ${round?.topic || entry?.topic || 'Allgemein'}`,
    subjectId: entry?.subjectId || round?.subjectId || '',
    focusTopic: round?.topic || entry?.topic || '',
    mode: 'single',
    sources: [],
    tasks: tasks.map((task) => ({ ...task })),
    totalPoints,
    earnedPoints,
    durationMinutes,
    timeUsedSeconds: 0,
    instructions: '',
    createdAt: now,
    completedAt: now,
    empty: allEmpty,
  };

  const view = {
    mode: local ? 'local' : 'ai',
    usedAi,
    pointsLabel,
    earnedPoints,
    maxPoints: totalPoints,
    percent,
    grade,
    gradeWord,
    gradeLabel: grade ? `Note ${grade}` : 'Keine Note',
    feedback,
    gradeNote,
    allEmpty,
    answeredCount,
    taskCount: tasks.length,
  };
  return {
    tasks,
    view,
    attempt,
    usedAi,
    actionUsed: usedAi ? 1 : 0,
    requestTaskCount: local ? 0 : request?.tasks.length || 0,
  };
}

/**
 * Saves the graded round like other real trainer attempts: one grade history
 * entry with the note and one trainer record per task. The same subject,
 * topic and day share an attempt id, so a repeated round on the same day
 * replaces the earlier one and is never counted twice.
 */
export function savePracticeRound(
  learning,
  { entry = {}, attempt, today = '', now = new Date().toISOString() } = {},
) {
  const current = normalizeLearning(learning);
  if (!attempt || typeof attempt !== 'object') return current;
  const attemptId =
    cleanText(attempt.id || attempt.runId, 80) ||
    practiceRoundAttemptId({
      subjectId: entry?.subjectId || attempt.subjectId || '',
      topic: attempt.focusTopic || entry?.topic || '',
      today: today || toDateKey(new Date(now)),
    });
  const completedAt = attempt.completedAt || now;
  const subjectId = cleanText(entry?.subjectId || attempt.subjectId, 80);
  const title = cleanText(attempt.title, 100) || `Jetzt üben: ${entry?.topic || 'Allgemein'}`;
  const focusTopic = cleanText(attempt.focusTopic || entry?.topic, 90);
  const normalizedAttempt = {
    ...attempt,
    id: attemptId,
    runId: attemptId,
    libraryId: null,
    examId: null,
    title,
    subjectId,
    focusTopic,
    mode: 'single',
    sources: [],
    completedAt,
  };
  const historyEntry = buildHistoryEntry(normalizedAttempt, 'trainer');
  const gradeHistory = appendGradeHistory(current.gradeHistory || [], historyEntry);

  const existingAttempts = Array.isArray(current.trainerAttempts) ? current.trainerAttempts : [];
  const taskList = Array.isArray(normalizedAttempt.tasks) ? normalizedAttempt.tasks : [];
  const allEmpty =
    normalizedAttempt.empty === true ||
    (taskList.length > 0 && taskList.every((task) => task && task.empty === true));
  const previousRecords = existingAttempts.filter(
    (item) =>
      item &&
      typeof item === 'object' &&
      (String(item.runId || '') === attemptId || String(item.id || '').startsWith(`${attemptId}-`)),
  );
  const previousHistory = (current.gradeHistory || []).find(
    (item) => item.kind === 'trainer' && item.attemptId === attemptId,
  );
  const hadGradedResult =
    previousRecords.some((item) => item.empty !== true) ||
    Boolean(
      previousHistory &&
        previousHistory.empty !== true &&
        (previousHistory.tasks || []).some((task) => task.empty !== true),
    );
  // A round without any answer has no grade. It must never erase a graded
  // attempt of the same day or downgrade its trainer review to 0 %.
  if (allEmpty && hadGradedResult) return current;
  normalizedAttempt.empty = allEmpty;

  const records = (normalizedAttempt.tasks || []).map((task, index) => {
    const taskId = cleanText(task.id, 20) || `T${index + 1}`;
    return {
      id: `${attemptId}-${taskId}`.slice(0, 80),
      runId: attemptId,
      subjectId,
      mode: 'single',
      title,
      topic: cleanText(task.topic, 80) || focusTopic || 'Allgemein',
      prompt: cleanText(task.prompt, 1600),
      points: task.points ?? task.maxPoints ?? 5,
      answer: task.answer || '',
      explanation: task.explanation || '',
      origin:
        task.origin === 'stored' || task.origin === 'local'
          ? task.origin
          : normalizedAttempt.gradingMode === 'local'
            ? 'stored'
            : 'ai',
      sourceIds: Array.isArray(task.sourceIds) ? task.sourceIds : [],
      sourceQuote: task.sourceQuote || '',
      sources: [],
      userAnswer: task.userAnswer || '',
      earnedPoints: task.earnedPoints,
      feedback: task.feedback || '',
      missing: task.missing || '',
      repeat: task.repeat || '',
      criteria: Array.isArray(task.criteria) ? task.criteria : [],
      grade: task.grade ?? null,
      percent: task.percent ?? null,
      verdict: task.verdict || '',
      reason: task.reason || '',
      strengths: Array.isArray(task.strengths) ? task.strengths : [],
      improvements: Array.isArray(task.improvements) ? task.improvements : [],
      example: task.example || '',
      empty: task.empty === true,
      durationMinutes: normalizedAttempt.durationMinutes,
      timeUsedSeconds: normalizedAttempt.timeUsedSeconds || 0,
      createdAt: normalizedAttempt.createdAt || completedAt,
      completedAt,
    };
  });
  const newRecordIds = new Set(records.map((record) => record.id));
  const keptAttempts = existingAttempts.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const id = String(item.id || '');
    const runId = String(item.runId || '');
    if (runId === attemptId || newRecordIds.has(id)) return false;
    if (id.startsWith(`${attemptId}-`)) return false;
    return true;
  });
  const day = DATE_RE.test(today || '') ? today : toDateKey(new Date(completedAt));
  const trainerReviews = allEmpty
    ? current.trainerReviews || []
    : updateTrainerReviews(
        current.trainerReviews || [],
        [
          {
            subjectId,
            topic: focusTopic || normalizedAttempt.tasks?.[0]?.topic || '',
            pct: historyEntry?.percent ?? 0,
          },
        ],
        { today: day, at: completedAt },
      );
  return {
    ...current,
    gradeHistory,
    trainerAttempts: [...records, ...keptAttempts].slice(0, 160),
    trainerReviews,
  };
}

/**
 * Direct next step after the result: a weak result leads back to the weakest
 * topic of the subject, a solid result leads to cards for the practiced topic.
 */
export function practiceNextStep({ state, today, entry = {}, outcome, cardsAvailable = true } = {}) {
  const view = outcome?.view || {};
  const subjectId = entry.subjectId || '';
  const subjectName = entry.subjectName || 'Fach';
  const topic = entry.topic || '';
  const strong = Boolean(
    cardsAvailable !== false && view.grade && Number(view.percent) >= READINESS_WEAK_THRESHOLD,
  );
  if (strong) {
    return {
      kind: 'cards',
      label: 'Karten dazu',
      subjectId,
      subjectName,
      topic,
    };
  }
  let recommendation = null;
  try {
    const report = buildReadinessReport(state, today);
    recommendation =
      (report.recommendations || []).find((rec) => rec.subjectId === subjectId) ||
      report.recommendations?.[0] ||
      null;
  } catch {
    recommendation = null;
  }
  return {
    kind: 'practice',
    label: 'Schwächstes Thema jetzt üben',
    entry: {
      entryId: '',
      planId: '',
      subjectId: recommendation?.subjectId || subjectId,
      subjectName: recommendation?.subjectName || subjectName,
      topic: recommendation?.topic || topic || 'Allgemein',
      kind: 'learn',
      minutes: 15,
      examId: '',
    },
  };
}
