/**
 * Runde 40: reine Logik für die Probeläufe der Abschlussprüfung Klasse 10.
 * Kein React, kein DOM. Timer, Pause, Bewertung, Notenschlüssel, Auswertung
 * nach Themen, Fehlerheft-Auftrag und Speicherung sind in Node testbar.
 */
import { demoIsolatedKey } from './demoMode.js';
import {
  PROBELAUF_CLASS,
  PROBELAUF_EXAMS,
  PROBELAUF_GRADE_RULES,
  PROBELAUF_PASS_PCT,
  PROBELAUF_STRONG_PCT,
  probelaufExam,
} from './probelaufData.js';

export const PROBELAUF_SESSION_KEY = demoIsolatedKey('dayclear.probelauf.session.v1');
export const PROBELAUF_VERSION = 1;

const cleanLine = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const cleanDraft = (value, max = 2000) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .slice(0, max);

function toMs(value, fallback = NaN) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function isoOrEmpty(ms) {
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Normalisiert kurze Antworten: Groß/Klein, Umlaute, Leerzeichen und
 * nachrangige Satzzeichen. Rechenzeichen wie /, |, :, = und Dezimalzeichen
 * bleiben erhalten, damit „12“ nicht als „1/2“ oder „25“ nicht als „(2|5)“
 * durchgeht. Dezimalpunkt und Dezimalkomma werden gleich behandelt.
 */
export function normalizeProbelaufAnswer(value) {
  return String(value ?? '')
    .toLocaleLowerCase('de-DE')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, '')
    .replace(/(\d)[.,](\d)/g, '$1,$2')
    .replace(/,(?!\d)/g, '')
    .replace(/;/g, '|')
    .replace(/[^a-z0-9=/|:,]/g, '');
}

export function probelaufTasks(exam) {
  if (!exam || !Array.isArray(exam.sections)) return [];
  const out = [];
  for (const section of exam.sections) {
    for (const task of Array.isArray(section.tasks) ? section.tasks : []) {
      out.push({
        ...task,
        number: out.length + 1,
        sectionId: section.id,
        sectionTitle: section.title,
        sectionHint: section.hint || '',
        sectionMinutes: Number(section.minutes) || 0,
        sectionMaterial: section.material || '',
        sectionMaterialTitle: section.materialTitle || '',
      });
    }
  }
  return out;
}

/** Aufbau, Punkteverteilung und Themenübersicht eines Probelaufs. */
export function probelaufStructure(exam) {
  if (!exam) return { sections: [], topics: [], types: [], taskCount: 0, totalPoints: 0 };
  const sections = exam.sections.map((section) => ({
    id: section.id,
    title: section.title,
    hint: section.hint || '',
    minutes: Number(section.minutes) || 0,
    taskCount: section.tasks.length,
    totalPoints: section.tasks.reduce((sum, task) => sum + task.points, 0),
  }));
  const tasks = probelaufTasks(exam);
  const topicMap = new Map();
  for (const task of tasks) {
    if (!topicMap.has(task.topic)) topicMap.set(task.topic, { topic: task.topic, tasks: 0, points: 0 });
    const row = topicMap.get(task.topic);
    row.tasks += 1;
    row.points += task.points;
  }
  const topics = [...topicMap.values()].sort((a, b) => a.topic.localeCompare(b.topic, 'de'));
  const typeMap = new Map();
  for (const task of tasks) {
    if (!typeMap.has(task.type)) typeMap.set(task.type, { type: task.type, tasks: 0, points: 0 });
    const row = typeMap.get(task.type);
    row.tasks += 1;
    row.points += task.points;
  }
  const types = [...typeMap.values()].map((row) => ({
    ...row,
    label: row.type === 'mc' ? 'Multiple Choice' : 'Kurzantwort',
  }));
  return {
    sections,
    topics,
    types,
    taskCount: tasks.length,
    totalPoints: tasks.reduce((sum, task) => sum + task.points, 0),
  };
}

export function probelaufGradeLabel(note) {
  return PROBELAUF_GRADE_RULES.find((rule) => rule.note === Number(note))?.label || '';
}

/**
 * Druckmodell: Für das Aufgabenblatt werden Lösungen, Erklärungen und
 * richtige Antworten gar nicht erst übernommen. So kann das Aufgabenblatt
 * keine Lösung enthalten.
 */
export function buildProbelaufPrintModel(exam, mode = 'tasks') {
  if (!exam || !Array.isArray(exam.sections)) return null;
  const solutions = mode === 'solutions';
  let number = 0;
  const sections = exam.sections.map((section) => ({
    id: section.id,
    title: section.title,
    hint: section.hint || '',
    material: section.material || '',
    materialTitle: section.materialTitle || '',
    tasks: section.tasks.map((task) => {
      number += 1;
      const base = {
        id: task.id,
        number,
        frage: task.frage,
        points: task.points,
        type: task.type,
        material: task.material || '',
        materialTitle: task.materialTitle || '',
        antworten: task.type === 'mc' ? [...task.antworten] : [],
      };
      if (!solutions) return base;
      return {
        ...base,
        loesung: {
          antwort: task.antwort || task.antworten[task.richtig],
          erklaerung: task.erklaerung,
        },
      };
    }),
  }));
  return {
    mode: solutions ? 'solutions' : 'tasks',
    examId: exam.id,
    fach: exam.fach,
    klasse: PROBELAUF_CLASS,
    minutes: exam.minutes,
    totalPoints: exam.totalPoints,
    sections,
    gradeRows: solutions ? probelaufGradeRows(exam) : [],
  };
}

/** Note 1 bis 6 aus Punkten; die Prozentgrenzen gelten ohne Rundung. */
export function gradeForProbelauf(pointsInput, maxPointsInput) {
  const max = Math.max(0, Number(maxPointsInput) || 0);
  if (max <= 0) return 6;
  const points = clamp(Number(pointsInput) || 0, 0, max);
  const percent = (points / max) * 100;
  const rule = PROBELAUF_GRADE_RULES.find((entry) => percent >= entry.minPercent - 1e-9);
  return rule ? rule.note : 6;
}

/** Offener Notenschlüssel mit benötigten Punkten für genau diesen Probelauf. */
export function probelaufGradeRows(exam) {
  const max = Math.max(0, Number(exam?.totalPoints) || 0);
  return PROBELAUF_GRADE_RULES.map((rule, index) => {
    const minPoints = Math.max(0, Math.ceil((rule.minPercent / 100) * max - 1e-9));
    const upper = index > 0 ? Math.ceil((PROBELAUF_GRADE_RULES[index - 1].minPercent / 100) * max - 1e-9) - 1 : max;
    return {
      ...rule,
      minPoints,
      maxPoints: Math.max(minPoints, upper),
      passed: rule.minPercent >= PROBELAUF_PASS_PCT,
    };
  });
}

export function formatProbelaufClock(totalSeconds) {
  const total = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const pad = (value) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`;
}

function examTotalSeconds(exam) {
  return Math.max(1, Math.round(Number(exam?.minutes) * 60));
}

export function createProbelaufSession(exam, { now = Date.now(), id = '' } = {}) {
  if (!exam || !Array.isArray(exam.sections)) return null;
  const tasks = probelaufTasks(exam);
  if (!tasks.length) return null;
  const nowMs = toMs(now, Date.now());
  const totalSeconds = examTotalSeconds(exam);
  return {
    version: PROBELAUF_VERSION,
    id:
      cleanLine(id, 80) ||
      `probelauf-${Math.max(0, Math.floor(nowMs)).toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    examId: exam.id,
    startedAt: isoOrEmpty(nowMs),
    endsAt: isoOrEmpty(nowMs + totalSeconds * 1000),
    totalSeconds,
    paused: false,
    pausedRemainingSeconds: null,
    answers: {},
    index: 0,
    finished: false,
    finishReason: '',
    finishedAt: '',
    timeUsedSeconds: 0,
  };
}

export function remainingProbelaufSeconds(session, now = Date.now()) {
  if (!session || typeof session !== 'object' || session.finished) return 0;
  const total = Math.max(0, Math.round(Number(session.totalSeconds) || 0));
  if (session.paused) {
    return clamp(Math.round(Number(session.pausedRemainingSeconds) || 0), 0, total);
  }
  const endsMs = toMs(session.endsAt);
  if (!Number.isFinite(endsMs)) return 0;
  const raw = Math.ceil((endsMs - toMs(now, Date.now())) / 1000);
  return clamp(raw, 0, total);
}

export function elapsedProbelaufSeconds(session, now = Date.now()) {
  if (!session || typeof session !== 'object') return 0;
  const total = Math.max(0, Math.round(Number(session.totalSeconds) || 0));
  if (session.finished) {
    const used = Number(session.timeUsedSeconds);
    return Number.isFinite(used) ? clamp(Math.round(used), 0, total) : total;
  }
  return clamp(total - remainingProbelaufSeconds(session, now), 0, total);
}

export function pauseProbelauf(session, now = Date.now()) {
  if (!session || session.finished || session.paused) return session;
  const remaining = remainingProbelaufSeconds(session, now);
  if (remaining <= 0) return session;
  return { ...session, paused: true, pausedRemainingSeconds: remaining };
}

export function resumeProbelauf(session, now = Date.now()) {
  if (!session || session.finished || !session.paused) return session;
  const remaining = clamp(Math.round(Number(session.pausedRemainingSeconds) || 0), 0, session.totalSeconds);
  const nowMs = toMs(now, Date.now());
  return {
    ...session,
    paused: false,
    pausedRemainingSeconds: null,
    endsAt: isoOrEmpty(nowMs + remaining * 1000),
  };
}

export function setProbelaufAnswer(session, exam, taskId, value) {
  if (!session || session.finished) return session;
  const task = probelaufTasks(exam).find((entry) => entry.id === taskId);
  if (!task) return session;
  const answers = { ...(session.answers || {}) };
  if (task.type === 'mc') {
    const index = Number(value);
    if (!Number.isInteger(index) || index < 0 || index >= task.antworten.length) return session;
    answers[taskId] = index;
    return { ...session, answers };
  }
  const text = cleanDraft(value, 2000);
  if (!text.trim()) delete answers[taskId];
  else answers[taskId] = text;
  return { ...session, answers };
}

export function setProbelaufIndex(session, exam, index) {
  if (!session || !exam) return session;
  const count = probelaufTasks(exam).length;
  if (!count) return session;
  const value = Number(index);
  if (!Number.isInteger(value)) return session;
  return { ...session, index: clamp(value, 0, count - 1) };
}

export function finishProbelaufSession(session, exam, { now = Date.now(), reason = 'manual' } = {}) {
  if (!session || typeof session !== 'object' || session.finished) return session;
  const total = Math.max(0, Math.round(Number(session.totalSeconds) || 0)) || examTotalSeconds(exam);
  const nowMs = toMs(now, Date.now());
  const running = { ...session, finished: false };
  const remaining = remainingProbelaufSeconds(running, nowMs);
  const timeUp = remaining <= 0 || reason === 'time';
  const finishReason = timeUp ? 'time' : 'manual';
  const timeUsedSeconds = finishReason === 'time' ? total : clamp(total - remaining, 0, total);
  return {
    ...session,
    paused: false,
    pausedRemainingSeconds: null,
    finished: true,
    finishReason,
    finishedAt: isoOrEmpty(finishReason === 'time' ? Math.min(nowMs, toMs(session.endsAt, nowMs)) : nowMs),
    timeUsedSeconds,
    index: clamp(Number(session.index) || 0, 0, Math.max(0, probelaufTasks(exam).length - 1)),
  };
}

export function isProbelaufAnswerCorrect(task, rawAnswer) {
  if (!task || rawAnswer === null || rawAnswer === undefined || rawAnswer === '') return false;
  if (task.type === 'mc') {
    const index = Number(rawAnswer);
    return Number.isInteger(index) && index === task.richtig;
  }
  const text = cleanDraft(rawAnswer, 2000).trim();
  if (!text) return false;
  const normalized = normalizeProbelaufAnswer(text);
  if (!normalized) return false;
  const accepted = Array.isArray(task.akzeptiert) && task.akzeptiert.length
    ? task.akzeptiert
    : [task.antwort];
  return accepted.some((candidate) => normalizeProbelaufAnswer(candidate) === normalized);
}

function reviewSentence(weakTopics, strongTopics, points, maxPoints) {
  if (weakTopics.length) {
    const parts = weakTopics.map(
      (topic) =>
        `${topic.topic} (${topic.percent} %${topic.points < topic.maxPoints ? `, ${topic.points} von ${topic.maxPoints} Punkten` : ''})`,
    );
    let sentence = `Zuerst wiederholen: ${parts.join(', danach ')}.`;
    if (strongTopics.length) {
      sentence += ` Saß: ${strongTopics.map((topic) => topic.topic).join(', ')}.`;
    }
    return sentence;
  }
  const lost = Math.max(0, maxPoints - points);
  if (lost > 0) {
    return `Alle Themen saßen (mindestens ${PROBELAUF_STRONG_PCT} %). Wiederhole kurz die Aufgaben mit Punktabzug (${lost} ${lost === 1 ? 'Punkt' : 'Punkte'}).`;
  }
  return 'Alle Themen saßen und alle Punkte sind erreicht. Wiederhole nur, was du sicher halten willst.';
}

export function gradeProbelauf(session, exam, { now = Date.now() } = {}) {
  if (!session || !exam) return null;
  const tasks = probelaufTasks(exam);
  const answers = session.answers && typeof session.answers === 'object' ? session.answers : {};
  const results = tasks.map((task) => {
    const raw = answers[task.id];
    let answered = false;
    let selectedIndex = -1;
    let userAnswer = '';
    let correct = false;
    let correctAnswer = '';
    if (task.type === 'mc') {
      const index = typeof raw === 'number' ? raw : Number(raw);
      if (Number.isInteger(index) && index >= 0 && index < task.antworten.length) {
        answered = true;
        selectedIndex = index;
        userAnswer = task.antworten[index];
      }
      correctAnswer = task.antworten[task.richtig];
      correct = answered && selectedIndex === task.richtig;
    } else {
      userAnswer = cleanDraft(raw, 2000).trim();
      answered = Boolean(userAnswer);
      correctAnswer = task.antwort;
      correct = answered && isProbelaufAnswerCorrect(task, userAnswer);
    }
    return {
      id: task.id,
      number: task.number,
      sectionId: task.sectionId,
      sectionTitle: task.sectionTitle,
      topic: task.topic,
      type: task.type,
      frage: task.frage,
      antworten: task.antworten || [],
      richtig: task.richtig,
      antwort: task.antwort || '',
      akzeptiert: task.type === 'short' && Array.isArray(task.akzeptiert) ? [...task.akzeptiert] : [],
      erklaerung: task.erklaerung,
      material: task.material || '',
      materialTitle: task.materialTitle || '',
      points: task.points,
      earnedPoints: correct ? task.points : 0,
      selectedIndex,
      userAnswer,
      correctAnswer,
      correct,
      answered,
      empty: !answered,
    };
  });

  const maxPoints = results.reduce((sum, row) => sum + row.points, 0);
  const points = results.reduce((sum, row) => sum + row.earnedPoints, 0);
  const percent = maxPoints ? Math.round((points / maxPoints) * 100) : 0;
  const grade = gradeForProbelauf(points, maxPoints);
  const gradeLabel = probelaufGradeLabel(grade);
  const timeUsedSeconds = session.finished
    ? elapsedProbelaufSeconds(session, now)
    : clamp(session.totalSeconds - remainingProbelaufSeconds(session, now), 0, session.totalSeconds);
  const completedAt = session.finishedAt || isoOrEmpty(toMs(now, Date.now()));
  const dayKey = completedAt.slice(0, 10);

  const topicMap = new Map();
  for (const row of results) {
    if (!topicMap.has(row.topic)) {
      topicMap.set(row.topic, {
        topic: row.topic,
        tasks: 0,
        correctTasks: 0,
        points: 0,
        maxPoints: 0,
        results: [],
      });
    }
    const group = topicMap.get(row.topic);
    group.tasks += 1;
    if (row.correct) group.correctTasks += 1;
    group.points += row.earnedPoints;
    group.maxPoints += row.points;
    group.results.push(row);
  }
  const topics = [...topicMap.values()]
    .map((group) => {
      // Die Schwelle gilt exakt: 6 von 9 Punkten sind 66,67 % und damit noch
      // nicht „ab 67 %“. Für die Anzeige wird abgerundet, damit 66,67 % nicht
      // als 67 % neben „sitzt noch nicht“ erscheint.
      const topicPercent = group.maxPoints
        ? Math.floor((group.points / group.maxPoints) * 100 + 1e-9)
        : 0;
      const strong =
        group.maxPoints > 0 &&
        group.points * 100 >= group.maxPoints * PROBELAUF_STRONG_PCT;
      return {
        ...group,
        percent: topicPercent,
        strong,
        label: strong ? 'sitzt' : 'sitzt noch nicht',
      };
    })
    .sort((a, b) => a.topic.localeCompare(b.topic, 'de'));
  const strongTopics = topics.filter((topic) => topic.strong).sort((a, b) => b.percent - a.percent || a.topic.localeCompare(b.topic, 'de'));
  const weakTopics = topics.filter((topic) => !topic.strong).sort((a, b) => a.percent - b.percent || a.topic.localeCompare(b.topic, 'de'));
  const sentence = reviewSentence(weakTopics, strongTopics, points, maxPoints);
  const answeredCount = results.filter((row) => row.answered).length;
  const unansweredCount = results.length - answeredCount;
  const wrongAnswered = results.filter((row) => row.answered && !row.correct).length;
  const title = `Probelauf ${exam.fach} · Klasse ${PROBELAUF_CLASS} · ${exam.minutes} Min.`;

  const records = results.map((row) => {
    const answerText =
      row.type === 'mc'
        ? `${String.fromCharCode(65 + row.richtig)}) ${row.correctAnswer}`
        : row.correctAnswer;
    return {
      id: `${session.id}-${row.id}`.slice(0, 100),
      runId: session.id,
      source: 'probelauf',
      origin: 'probelauf',
      examId: exam.id,
      subjectId: exam.subjectId,
      mode: 'single',
      title,
      topic: row.topic,
      prompt: row.frage,
      points: row.points,
      answer: answerText,
      explanation: row.erklaerung,
      sourceIds: [],
      sourceQuote: '',
      sources: [],
      userAnswer: row.userAnswer,
      earnedPoints: row.earnedPoints,
      feedback: row.correct ? 'Richtig.' : row.answered ? 'Noch nicht richtig.' : 'Nicht beantwortet.',
      missing: row.correct ? '' : row.erklaerung,
      repeat: row.correct ? '' : 'Diese Aufgabe kommt in deinem Fehlerheft wieder.',
      criteria: [],
      grade: null,
      percent: null,
      verdict: '',
      reason: '',
      strengths: [],
      improvements: [],
      example: '',
      empty: !row.answered,
      durationMinutes: Math.max(1, Math.round(exam.minutes / Math.max(1, results.length))),
      timeUsedSeconds: 0,
      createdAt: completedAt,
      completedAt,
      type: row.type,
      options: row.type === 'mc' ? [...row.antworten] : [],
      correctIndex: row.type === 'mc' ? row.richtig : -1,
      selectedIndex: row.selectedIndex,
      fachKey: exam.fachKey,
      klasse: PROBELAUF_CLASS,
      schwierigkeit: 'mittel',
    };
  });

  const mistakeAttempt = {
    id: session.id,
    runId: session.id,
    source: 'probelauf',
    subjectId: exam.subjectId,
    subjectName: exam.fach,
    klasse: PROBELAUF_CLASS,
    examId: exam.id,
    title,
    completedAt,
    tasks: results.map((row) => ({
      id: row.id,
      prompt: row.frage,
      topic: row.topic,
      type: row.type === 'mc' ? 'mc' : 'open',
      options: row.type === 'mc' ? [...row.antworten] : [],
      correctIndex: row.type === 'mc' ? row.richtig : -1,
      answer: row.correctAnswer,
      akzeptiert: row.akzeptiert,
      explanation: row.erklaerung,
      points: row.points,
      earnedPoints: row.earnedPoints,
      userAnswer: row.userAnswer,
      empty: !row.answered,
      klasse: PROBELAUF_CLASS,
    })),
  };

  const reviewEntries = topics.map((topic) => ({
    subjectId: exam.subjectId,
    topic: topic.topic,
    pct: topic.percent,
  }));

  return {
    examId: exam.id,
    fach: exam.fach,
    klasse: PROBELAUF_CLASS,
    minutes: exam.minutes,
    title,
    completedAt,
    dayKey,
    total: results.length,
    answeredCount,
    unansweredCount,
    wrongAnswered,
    points,
    maxPoints,
    percent,
    grade,
    gradeLabel,
    passed: grade <= 4,
    timeUsedSeconds,
    results,
    topics,
    strongTopics,
    weakTopics,
    reviewByTopic: topics,
    reviewSentence: sentence,
    mistakeAttempt,
    records,
    reviewEntries,
  };
}

function resolveStorage(storage) {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  return null;
}

/** Prüft einen gespeicherten Stand gegen die aktuellen Prüfungsdefinitionen. */
export function normalizeProbelaufSession(raw, exams = PROBELAUF_EXAMS) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const exam = (Array.isArray(exams) ? exams : []).find((entry) => entry && entry.id === raw.examId);
  if (!exam) return null;
  const tasks = probelaufTasks(exam);
  if (!tasks.length) return null;
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const totalSeconds = examTotalSeconds(exam);
  if (Number(raw.totalSeconds) !== totalSeconds) return null;
  const startedMs = toMs(raw.startedAt);
  const endsMs = toMs(raw.endsAt);
  if (!Number.isFinite(startedMs) || !Number.isFinite(endsMs) || endsMs < startedMs) return null;

  const answers = {};
  const rawAnswers = raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers) ? raw.answers : {};
  for (const [taskId, value] of Object.entries(rawAnswers)) {
    const task = byId.get(taskId);
    if (!task) continue;
    if (task.type === 'mc') {
      const index = Number(value);
      if (Number.isInteger(index) && index >= 0 && index < task.antworten.length) answers[taskId] = index;
    } else {
      const text = cleanDraft(value, 2000);
      if (text.trim()) answers[taskId] = text;
    }
  }

  const finished = raw.finished === true;
  let paused = raw.paused === true && !finished;
  let pausedRemainingSeconds = null;
  if (paused) {
    const stored = Number(raw.pausedRemainingSeconds);
    if (!Number.isFinite(stored) || stored < 0 || stored > totalSeconds) return null;
    pausedRemainingSeconds = Math.round(stored);
    if (pausedRemainingSeconds === 0) {
      paused = false;
      pausedRemainingSeconds = null;
    }
  }
  let finishReason = '';
  let finishedAt = '';
  let timeUsedSeconds = 0;
  if (finished) {
    if (!['manual', 'time'].includes(raw.finishReason)) return null;
    const finishedMs = toMs(raw.finishedAt);
    if (!Number.isFinite(finishedMs)) return null;
    finishReason = raw.finishReason;
    finishedAt = isoOrEmpty(finishedMs);
    const used = Number(raw.timeUsedSeconds);
    if (!Number.isFinite(used) || used < 0 || used > totalSeconds) return null;
    timeUsedSeconds = clamp(Math.round(used), 0, totalSeconds);
  }
  const index = Number(raw.index);
  return {
    version: PROBELAUF_VERSION,
    id: cleanLine(raw.id, 80) || `probelauf-${Math.floor(startedMs).toString(36)}`,
    examId: exam.id,
    startedAt: isoOrEmpty(startedMs),
    endsAt: isoOrEmpty(endsMs),
    totalSeconds,
    paused,
    pausedRemainingSeconds,
    answers,
    index: Number.isInteger(index) ? clamp(index, 0, tasks.length - 1) : 0,
    finished,
    finishReason,
    finishedAt,
    timeUsedSeconds,
  };
}

export function loadProbelaufSession(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return null;
    const raw = store.getItem(PROBELAUF_SESSION_KEY);
    if (!raw) return null;
    return normalizeProbelaufSession(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveProbelaufSession(session, storage) {
  try {
    const store = resolveStorage(storage);
    if (!store || !session) return false;
    store.setItem(PROBELAUF_SESSION_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearProbelaufSession(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    store.removeItem(PROBELAUF_SESSION_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Findet einen Probelauf anhand der ID (für Oberflächen und Tests). */
