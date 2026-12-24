/**
 * Public "Prüfungsreife" (exam readiness) model.
 *
 * Pure helpers only: no React, no DOM. The score uses only real data that is
 * already in the app:
 * - graded tasks from exam mode, trainer, quiz and mock exam (gradeHistory,
 *   with a fallback to older raw attempts when no history entry exists),
 * - completed study-plan units (review units give a small, visible boost).
 *
 * Same attempts are counted once, even if they exist in the grade history and
 * in the raw attempt lists. Old results lose weight and fall out after 60 days.
 * Without enough graded tasks there is no invented number and no invented grade.
 */
import { dayDiff, toDateKey } from '../../src/lib/dates.js';
import {
  getAllExams,
  normalizeLearning,
} from '../../src/lib/learning.js';
import { normalizeGradeHistory } from '../../src/lib/grades.js';
import {
  examEntryFeeling,
  gradeToReadinessPercent,
  isExamHistoryEntry,
} from './examDay.js';
import {
  TOPIC_STATUS_LABELS,
  isWeakTopicStatus,
  normalizeTopicStatus,
  topicStatusRank,
  withTopicStatuses,
} from './topicList.js';

export const READINESS_MIN_TASKS = 5;
export const READINESS_GRADE_MIN_TASKS = 3;
export const READINESS_MAX_AGE_DAYS = 60;
export const READINESS_FRESH_DAYS = 14;
export const READINESS_MID_AGE_DAYS = 35;
export const READINESS_WEAK_THRESHOLD = 67;
export const READINESS_PLAN_BOOST = Object.freeze({ learn: 1, review: 2, final: 2 });
export const READINESS_PLAN_BOOST_MAX = 12;
export const READINESS_TOO_LITTLE =
  'Zu wenig Daten. Mach eine Probeklausur, dann kann ich es einschätzen.';
export const READINESS_NO_AI = 'Keine KI verbunden.';
export const READINESS_METHOD_NOTE =
  'Schätzwert aus deinen eigenen Ergebnissen: Nur die letzten 60 Tage zählen; ältere fallen heraus, dazwischen zählen sie mit dem Alter weniger. Erledigte Lernplan-Einheiten geben einen kleinen Zuschlag. Die Prozentwerte sind auf ganze Prozent gerundet und keine Vorhersage deiner Prüfungsnote.';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const KIND_WEIGHT = Object.freeze({ mock: 1, trainer: 0.8, quiz: 0.7 });

const cleanTopic = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);

export function readinessTopicKey(value) {
  return cleanTopic(value).toLowerCase();
}

const clampPercent = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
};

function dateKeyOf(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DATE_RE.test(String(value)) ? String(value) : '';
  return toDateKey(date);
}

function recencyWeight(ageDays) {
  if (ageDays <= READINESS_FRESH_DAYS) return 1;
  if (ageDays <= READINESS_MID_AGE_DAYS) return 0.75;
  return 0.5;
}

function historyAttemptKey(kind, attemptId) {
  if (!attemptId) return '';
  const safeKind = ['mock', 'trainer', 'quiz'].includes(kind) ? kind : 'mock';
  return `${safeKind}:${attemptId}`;
}

function subjectForExam(exams, examId) {
  if (!examId) return '';
  const exam = (exams || []).find((entry) => entry.id === examId || entry.refId === examId);
  return exam?.subjectId || '';
}

function planBoostFor(planUnits, subjectId) {
  let boost = 0;
  const own = (planUnits || []).filter((unit) => unit.subjectId === subjectId);
  for (const unit of own) {
    boost += READINESS_PLAN_BOOST[unit.kind] ?? 0;
  }
  return {
    boost: Math.min(READINESS_PLAN_BOOST_MAX, Math.round(boost)),
    planDoneCount: own.length,
    reviewDoneCount: own.filter((unit) => unit.kind === 'review').length,
  };
}

function planDonePhrase(planDoneCount, reviewDoneCount) {
  if (!planDoneCount) return '';
  if (reviewDoneCount === planDoneCount) {
    return `${planDoneCount} ${planDoneCount === 1 ? 'Wiederholung' : 'Wiederholungen'} erledigt`;
  }
  return `${planDoneCount} ${planDoneCount === 1 ? 'Lernplan-Einheit' : 'Lernplan-Einheiten'} erledigt`;
}

function lastDaysPhrase(lastDays) {
  if (lastDays === null || lastDays === undefined) return '';
  if (lastDays <= 0) return 'letzte heute';
  return `letzte vor ${lastDays} ${lastDays === 1 ? 'Tag' : 'Tagen'}`;
}

/**
 * Collects all graded tasks and completed plan units once.
 * Returns tasks with recency + kind weights, already filtered to 60 days.
 */
export function collectReadinessEvidence(state, today) {
  const rawLearning = state?.learning || {};
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const exams = getAllExams(state || {});
  const todayKey = DATE_RE.test(today || '') ? today : toDateKey(new Date());
  const history = normalizeGradeHistory(
    Array.isArray(rawLearning.gradeHistory)
      ? rawLearning.gradeHistory
      : learning.gradeHistory || [],
  );

  const tasks = [];
  const examResults = [];
  const historyKeys = new Set();

  const pushTask = ({
    kind = 'trainer',
    subjectId = '',
    examId = '',
    topic = '',
    prompt = '',
    earnedPoints,
    totalPoints,
    empty = false,
    completedAt = '',
  }) => {
    if (empty === true) return;
    const owner = subjectId || subjectForExam(exams, examId);
    if (!owner) return;
    const total = Number(totalPoints);
    const rawEarned = Number(earnedPoints);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(rawEarned)) return;
    const completedDate = dateKeyOf(completedAt);
    if (!completedDate) return;
    const ageDays = Math.max(0, dayDiff(todayKey, completedDate));
    if (ageDays > READINESS_MAX_AGE_DAYS) return;
    const earned = Math.min(total, Math.max(0, rawEarned));
    const percent = clampPercent((earned / total) * 100);
    const name = cleanTopic(topic) || 'Allgemein';
    const key = readinessTopicKey(name);
    const safeKind = ['mock', 'trainer', 'quiz'].includes(kind) ? kind : 'trainer';
    const weight = (KIND_WEIGHT[safeKind] ?? 0.8) * recencyWeight(ageDays);
    tasks.push({
      kind: safeKind,
      subjectId: owner,
      examId: examId || '',
      topic: name,
      topicKey: key,
      percent,
      earnedPoints: earned,
      totalPoints: total,
      weight,
      ageDays,
      dateKey: completedDate,
      completedAt,
    });
  };

  // 1. Canonical graded history (exam mode, mock exam, trainer, quiz).
  // normalizeGradeHistory already merges duplicate entries of one attempt, so
  // every remaining task is a real task of its own attempt.
  for (const entry of history) {
    const key = historyAttemptKey(entry.kind, String(entry.attemptId || ''));
    if (key) historyKeys.add(key);
    // A real exam result is evidence for readiness, but never a practiced task.
    if (isExamHistoryEntry(entry)) {
      const owner = entry.subjectId || subjectForExam(exams, entry.examId);
      const grade = Number(entry.grade);
      const percent = gradeToReadinessPercent(grade);
      const completedDate = dateKeyOf(entry.completedAt);
      if (owner && percent !== null && completedDate) {
        const ageDays = Math.max(0, dayDiff(todayKey, completedDate));
        if (ageDays <= READINESS_MAX_AGE_DAYS) {
          examResults.push({
            kind: 'exam',
            subjectId: owner,
            examId: entry.examId || '',
            grade,
            percent,
            feeling: examEntryFeeling(entry),
            weight: KIND_WEIGHT.mock * recencyWeight(ageDays),
            ageDays,
            dateKey: completedDate,
            completedAt: entry.completedAt,
            isExam: true,
          });
        }
      }
      continue;
    }
    for (const task of entry.tasks || []) {
      pushTask({
        kind: entry.kind,
        subjectId: entry.subjectId || subjectForExam(exams, entry.examId),
        examId: entry.examId || '',
        topic: task.topic,
        prompt: task.prompt,
        earnedPoints: task.earnedPoints,
        totalPoints: task.totalPoints ?? task.maxPoints,
        empty: task.empty === true,
        completedAt: entry.completedAt,
      });
    }
  }

  // 2. Older raw attempts without a history entry. Only the same attempt id of
  // the same kind is skipped, so nothing counts twice while separate attempts
  // with equal content stay separate.
  const rawMockAttempts = Array.isArray(rawLearning.mockAttempts)
    ? rawLearning.mockAttempts
    : learning.mockAttempts || [];
  const seenRawMockIds = new Set();
  for (const attempt of rawMockAttempts) {
    if (!attempt || typeof attempt !== 'object') continue;
    const attemptId = String(attempt.id || '');
    if (attemptId) {
      if (historyKeys.has(historyAttemptKey('mock', attemptId)) || seenRawMockIds.has(attemptId)) {
        continue;
      }
      seenRawMockIds.add(attemptId);
    }
    for (const task of attempt.tasks || []) {
      pushTask({
        kind: 'mock',
        subjectId: attempt.subjectId || '',
        examId: attempt.examId || '',
        topic: task.topic,
        prompt: task.prompt,
        earnedPoints: task.earnedPoints,
        totalPoints: task.points ?? task.maxPoints,
        empty: task.empty === true,
        completedAt: attempt.completedAt || attempt.createdAt,
      });
    }
  }

  const rawQuizzes = Array.isArray(rawLearning.quizzes) ? rawLearning.quizzes : learning.quizzes || [];
  const seenRawQuizIds = new Set();
  for (const quiz of rawQuizzes) {
    if (!quiz || typeof quiz !== 'object') continue;
    const attemptId = String(quiz.id || '');
    if (attemptId) {
      if (historyKeys.has(historyAttemptKey('quiz', attemptId)) || seenRawQuizIds.has(attemptId)) {
        continue;
      }
      seenRawQuizIds.add(attemptId);
    }
    for (const question of quiz.questions || []) {
      const userAnswer = String(question.userAnswer || '').trim();
      pushTask({
        kind: 'quiz',
        subjectId: quiz.subjectId || '',
        examId: quiz.examId || '',
        topic: question.topic,
        prompt: question.prompt,
        earnedPoints: question.earnedPoints,
        totalPoints: question.points,
        empty: question.empty === true || (!userAnswer && !question.correct),
        completedAt: quiz.completedAt || quiz.createdAt,
      });
    }
  }

  const rawTrainerAttempts = Array.isArray(rawLearning.trainerAttempts)
    ? rawLearning.trainerAttempts
    : learning.trainerAttempts || [];
  const seenRawTrainerIds = new Set();
  for (const record of rawTrainerAttempts) {
    if (!record || typeof record !== 'object') continue;
    const runId = String(record.runId || '');
    const recordId = String(record.id || '');
    const recordKey = runId || recordId;
    if (recordKey) {
      const knownId = [runId, recordId]
        .filter(Boolean)
        .some((id) => historyKeys.has(historyAttemptKey('trainer', id)));
      if (knownId || seenRawTrainerIds.has(recordKey)) continue;
      seenRawTrainerIds.add(recordKey);
    }
    pushTask({
      kind: 'trainer',
      subjectId: record.subjectId || '',
      examId: '',
      topic: record.topic,
      prompt: record.prompt,
      earnedPoints: record.earnedPoints,
      totalPoints: record.points,
      empty: record.empty === true,
      completedAt: record.completedAt || record.createdAt,
    });
  }

  // 3. Completed study-plan units from current or upcoming exam plans.
  const plans = learning.plans || [];
  const planMap = new Map(plans.map((plan) => [plan.id, plan]));
  const planUnits = [];
  const seenUnits = new Set();
  for (const task of Array.isArray(state?.tasks) ? state.tasks : []) {
    if (!task || task.done !== true || !task.planId || !task.planEntryId) continue;
    const plan = planMap.get(task.planId);
    if (!plan || !DATE_RE.test(plan.examDate || '') || plan.examDate < todayKey) continue;
    const unitKey = `${task.planId}|${task.planEntryId}`;
    if (seenUnits.has(unitKey)) continue;
    const entry = (plan.entries || []).find((item) => item.id === task.planEntryId) || null;
    const kind = ['learn', 'review', 'final'].includes(entry?.kind)
      ? entry.kind
      : ['learn', 'review', 'final'].includes(task.planKind)
        ? task.planKind
        : 'learn';
    const completedDate = dateKeyOf(task.completedAt) || (DATE_RE.test(task.dueDate || '') ? task.dueDate : '');
    if (!completedDate) continue;
    const ageDays = Math.max(0, dayDiff(todayKey, completedDate));
    if (ageDays > READINESS_MAX_AGE_DAYS) continue;
    const topic = cleanTopic(entry?.topic || task.topic || '') || (kind === 'final' ? 'Alle Themen' : '');
    const subjectId = plan.subjectId || task.subjectId || '';
    if (!subjectId) continue;
    seenUnits.add(unitKey);
    planUnits.push({
      unitKey,
      planId: plan.id,
      entryId: task.planEntryId,
      kind,
      topic,
      topicKey: readinessTopicKey(topic),
      subjectId,
      examId: plan.examId || null,
      dateKey: completedDate,
      ageDays,
    });
  }

  return { learning, exams, today: todayKey, tasks, history, planUnits, examResults };
}

function subjectEvidenceTasks(evidence, subjectId) {
  return evidence.tasks.filter((task) => task.subjectId === subjectId);
}

/**
 * Readiness for one subject: 0 to 100 only when at least 5 graded tasks are
 * available in the last 60 days. Completed plan units add a small visible bonus.
 */
export function subjectReadinessFromEvidence(subject, evidence) {
  const subjectId = subject?.id || '';
  const subjectName = subject?.name || 'Fach';
  const ownTasks = subjectEvidenceTasks(evidence, subjectId);
  const ownExams = (evidence.examResults || []).filter((item) => item.subjectId === subjectId);
  const combined = [...ownTasks, ...ownExams];
  const taskCount = ownTasks.length;
  const examCount = ownExams.length;
  const ratedCount = combined.length;
  const { boost, planDoneCount, reviewDoneCount } = planBoostFor(evidence.planUnits, subjectId);
  const base = {
    subjectId,
    subjectName,
    status: 'insufficient',
    score: null,
    percent: null,
    baseScore: null,
    ratedCount,
    taskCount,
    examCount,
    lastDays: null,
    lastAt: '',
    planBoost: boost,
    planDoneCount,
    reviewDoneCount,
    weak: false,
    sentence: READINESS_TOO_LITTLE,
  };
  if (ratedCount < READINESS_MIN_TASKS) return base;

  const weightSum = combined.reduce((sum, item) => sum + item.weight, 0);
  if (weightSum <= 0) return base;
  const weighted = combined.reduce((sum, item) => sum + item.weight * item.percent, 0) / weightSum;
  const baseScore = clampPercent(weighted);
  const score = clampPercent(weighted + boost);
  const lastTask = combined.reduce(
    (latest, item) => (!latest || item.ageDays < latest.ageDays ? item : latest),
    null,
  );
  const lastDays = lastTask ? lastTask.ageDays : null;
  const evidenceCount =
    examCount > 0
      ? taskCount > 0
        ? `${taskCount} bewerteten ${taskCount === 1 ? 'Aufgabe' : 'Aufgaben'} und ${examCount} ${examCount === 1 ? 'Prüfung' : 'Prüfungen'}`
        : `${examCount} ${examCount === 1 ? 'Prüfung' : 'Prüfungen'}`
      : `${ratedCount} bewerteten ${ratedCount === 1 ? 'Aufgabe' : 'Aufgaben'}`;
  const parts = [`${score} % aus ${evidenceCount}`];
  const lastPhrase = lastDaysPhrase(lastDays);
  if (lastPhrase) parts.push(lastPhrase);
  if (planDoneCount > 0) parts.push(`dazu ${planDonePhrase(planDoneCount, reviewDoneCount)}`);
  return {
    ...base,
    status: 'ready',
    score,
    percent: score,
    baseScore,
    lastDays,
    lastAt: lastTask?.completedAt || '',
    weak: score < READINESS_WEAK_THRESHOLD,
    sentence: `${parts.join(', ')}.`,
  };
}

function buildOverall(subjectRows, evidence, upcomingExamSubjectIds) {
  const activePlanSubjectIds = new Set(
    (evidence.learning.plans || [])
      .filter((plan) => DATE_RE.test(plan.examDate || '') && plan.examDate >= evidence.today)
      .map((plan) => plan.subjectId)
      .filter(Boolean),
  );
  const relevantIds = new Set([...upcomingExamSubjectIds, ...activePlanSubjectIds]);
  let basis = subjectRows.filter((row) => relevantIds.has(row.subjectId));
  if (!basis.length) basis = subjectRows;
  const readyRows = basis.filter((row) => row.status === 'ready');
  const missingRows = basis.filter((row) => row.status !== 'ready');
  const taskCount = readyRows.reduce((sum, row) => sum + (row.taskCount ?? 0), 0);
  const examCount = readyRows.reduce((sum, row) => sum + (row.examCount ?? 0), 0);
  const ratedCount = readyRows.reduce((sum, row) => sum + row.ratedCount, 0);
  const totalWeight = readyRows.reduce((sum, row) => sum + row.ratedCount, 0);

  if (!basis.length || !readyRows.length) {
    return {
      status: 'insufficient',
      score: null,
      sentence: READINESS_TOO_LITTLE,
      taskCount: 0,
      examCount: 0,
      subjectCount: basis.length,
      readyCount: 0,
      missingSubjects: missingRows.map((row) => row.subjectName),
      lastDays: null,
    };
  }

  if (missingRows.length > 0) {
    return {
      status: 'insufficient',
      score: null,
      sentence: READINESS_TOO_LITTLE,
      taskCount,
      examCount,
      ratedCount,
      subjectCount: basis.length,
      readyCount: readyRows.length,
      missingSubjects: missingRows.map((row) => row.subjectName),
      lastDays: null,
    };
  }

  const weighted = readyRows.reduce((sum, row) => sum + row.score * row.ratedCount, 0) / totalWeight;
  const lastDays = readyRows.reduce(
    (latest, row) => (latest === null || (row.lastDays !== null && row.lastDays < latest) ? row.lastDays : latest),
    null,
  );
  const lastPhrase = lastDaysPhrase(lastDays);
  const evidenceCount =
    examCount > 0
      ? taskCount > 0
        ? `${taskCount} bewerteten ${taskCount === 1 ? 'Aufgabe' : 'Aufgaben'} und ${examCount} ${examCount === 1 ? 'Prüfung' : 'Prüfungen'}`
        : `${examCount} ${examCount === 1 ? 'Prüfung' : 'Prüfungen'}`
      : `${taskCount} bewerteten ${taskCount === 1 ? 'Aufgabe' : 'Aufgaben'}`;
  return {
    status: 'ready',
    score: clampPercent(weighted),
    sentence: `${clampPercent(weighted)} % aus ${evidenceCount} in ${readyRows.length} ${
      readyRows.length === 1 ? 'Fach' : 'Fächern'
    }${lastPhrase ? `, ${lastPhrase}` : ''}.`,
    taskCount,
    examCount,
    ratedCount,
    subjectCount: basis.length,
    readyCount: readyRows.length,
    missingSubjects: [],
    lastDays,
  };
}

function formatTopicGapSentence({ gap, ratedCount, missedCount }) {
  const parts = [`Noch ${gap} ${gap === 1 ? 'Punkt' : 'Punkte'} Abstand`];
  parts.push(`${ratedCount} bewertete ${ratedCount === 1 ? 'Aufgabe' : 'Aufgaben'}`);
  if (missedCount > 0) {
    parts.push(
      `${missedCount} offene ${missedCount === 1 ? 'Quizfrage' : 'Quizfragen'}`,
    );
  }
  return `${parts.join(', ')}.`;
}

function buildRecommendations(evidence, subjectRows) {
  const subjectNameById = new Map(subjectRows.map((row) => [row.subjectId, row.subjectName]));
  const subjectOrder = new Map(subjectRows.map((row, index) => [row.subjectId, index]));
  const statusByKey = new Map();
  let statusCounter = 0;
  for (const topic of evidence.learning.trainerTopics || []) {
    const owner = topic.subjectId || '';
    const name = cleanTopic(topic.title);
    const topicKey = readinessTopicKey(name);
    if (!owner || !topicKey || !subjectNameById.has(owner)) continue;
    const status = normalizeTopicStatus(topic.status);
    const rank = topicStatusRank(status);
    const key = `${owner}|${topicKey}`;
    const existing = statusByKey.get(key);
    if (!existing) {
      statusByKey.set(key, { status, rank, topic: name, subjectId: owner, order: statusCounter });
      statusCounter += 1;
    } else if (rank < existing.rank) {
      existing.status = status;
      existing.rank = rank;
      if (name) existing.topic = name;
    }
  }
  const measured = new Map();
  for (const task of evidence.tasks) {
    if (!subjectNameById.has(task.subjectId) || !task.topicKey) continue;
    const key = `${task.subjectId}|${task.topicKey}`;
    if (!measured.has(key)) {
      measured.set(key, {
        key,
        subjectId: task.subjectId,
        subjectName: subjectNameById.get(task.subjectId) || 'Fach',
        topic: task.topic,
        topicKey: task.topicKey,
        weightedPercent: 0,
        weightSum: 0,
        ratedCount: 0,
        lastDays: null,
        missedCount: 0,
        inPlan: false,
        measured: true,
      });
    }
    const bucket = measured.get(key);
    bucket.weightedPercent += task.percent * task.weight;
    bucket.weightSum += task.weight;
    bucket.ratedCount += 1;
    bucket.lastDays = bucket.lastDays === null ? task.ageDays : Math.min(bucket.lastDays, task.ageDays);
  }

  const missedByKey = new Map();
  for (const missed of evidence.learning.missedQuestions || []) {
    const owner =
      missed.subjectId || subjectForExam(evidence.exams, missed.examId) || '';
    const name = cleanTopic(missed.topic);
    const key = `${owner}|${readinessTopicKey(name)}`;
    if (!owner || !name) continue;
    missedByKey.set(key, (missedByKey.get(key) || 0) + Math.max(1, Number(missed.wrongCount) || 1));
  }
  for (const [key, count] of missedByKey) {
    if (measured.has(key)) measured.get(key).missedCount = count;
  }

  const activePlans = (evidence.learning.plans || []).filter(
    (plan) => DATE_RE.test(plan.examDate || '') && plan.examDate >= evidence.today,
  );
  const planTopics = new Map();
  for (const plan of activePlans) {
    const owner = plan.subjectId || '';
    if (!owner) continue;
    for (const rawTopic of plan.topics || []) {
      const topic = cleanTopic(rawTopic);
      const topicKey = readinessTopicKey(topic);
      if (!topicKey) continue;
      const key = `${owner}|${topicKey}`;
      if (measured.has(key)) {
        measured.get(key).inPlan = true;
        continue;
      }
      if (!planTopics.has(key)) {
        const statusInfo = statusByKey.get(key);
        planTopics.set(key, {
          key,
          subjectId: owner,
          subjectName: subjectNameById.get(owner) || 'Fach',
          topic,
          topicKey,
          weightedPercent: 0,
          weightSum: 0,
          ratedCount: 0,
          lastDays: null,
          missedCount: missedByKey.get(key) || 0,
          inPlan: true,
          measured: false,
          status: statusInfo?.status || '',
          statusRank: statusInfo?.rank ?? 9,
          statusOrder: statusInfo?.order ?? 0,
        });
      }
    }
  }
  for (const [key, info] of statusByKey) {
    if (measured.has(key) || planTopics.has(key)) continue;
    planTopics.set(key, {
      key,
      subjectId: info.subjectId,
      subjectName: subjectNameById.get(info.subjectId) || 'Fach',
      topic: info.topic,
      topicKey: readinessTopicKey(info.topic),
      weightedPercent: 0,
      weightSum: 0,
      ratedCount: 0,
      lastDays: null,
      missedCount: missedByKey.get(key) || 0,
      inPlan: false,
      measured: false,
      status: info.status,
      statusRank: info.rank,
      statusOrder: info.order,
    });
  }

  const measuredList = [...measured.values()]
    .map((item) => {
      const percent = item.weightSum > 0 ? clampPercent(item.weightedPercent / item.weightSum) : 0;
      const gap = 100 - percent;
      const statusInfo = statusByKey.get(item.key);
      const status = statusInfo?.status || '';
      const statusWeak = isWeakTopicStatus(status);
      const baseReason = formatTopicGapSentence({
        gap,
        ratedCount: item.ratedCount,
        missedCount: item.missedCount,
      });
      return {
        ...item,
        percent,
        gap,
        status,
        statusLabel: status ? TOPIC_STATUS_LABELS[status] : '',
        statusRank: statusInfo?.rank ?? 9,
        statusOrder: statusInfo?.order ?? 0,
        weak:
          percent < READINESS_WEAK_THRESHOLD || item.missedCount > 0 || statusWeak,
        reason: statusWeak
          ? `Selbsteinschätzung: ${TOPIC_STATUS_LABELS[status]}. ${baseReason}`
          : baseReason,
      };
    })
    .sort((a, b) => {
      const aStatus = isWeakTopicStatus(a.status);
      const bStatus = isWeakTopicStatus(b.status);
      if (aStatus || bStatus) {
        if (aStatus !== bStatus) return aStatus ? -1 : 1;
        const rankDiff = a.statusRank - b.statusRank;
        if (rankDiff) return rankDiff;
        const subjectDiff =
          (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99);
        if (subjectDiff) return subjectDiff;
        if (a.statusOrder !== b.statusOrder) return a.statusOrder - b.statusOrder;
      }
      return (
        b.gap - a.gap ||
        b.weightSum - a.weightSum ||
        (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99) ||
        a.topic.localeCompare(b.topic, 'de')
      );
    });

  const unmeasuredList = [...planTopics.values()]
    .map((item) => {
      const status = item.status || '';
      const statusWeak = isWeakTopicStatus(status);
      let reason = 'Noch keine Ergebnisse in der App. Ein kurzer Check zeigt, wo du stehst.';
      if (statusWeak) {
        reason = `Selbsteinschätzung: ${TOPIC_STATUS_LABELS[status]}.${
          item.missedCount > 0
            ? ` Noch ${item.missedCount} offene ${item.missedCount === 1 ? 'Quizfrage' : 'Quizfragen'}.`
            : ''
        }`;
      } else if (item.missedCount > 0) {
        reason = `Noch ${item.missedCount} offene ${item.missedCount === 1 ? 'Quizfrage' : 'Quizfragen'} und keine bewertete Aufgabe.`;
      } else if (status === 'safe') {
        reason =
          'Selbsteinschätzung: kann ich. Noch keine Ergebnisse in der App. Ein kurzer Check zeigt, ob es stimmt.';
      }
      return {
        ...item,
        percent: null,
        gap: null,
        status,
        statusLabel: status ? TOPIC_STATUS_LABELS[status] : '',
        weak: item.missedCount > 0 || statusWeak,
        reason,
      };
    })
    .sort((a, b) => {
      const aStatus = isWeakTopicStatus(a.status);
      const bStatus = isWeakTopicStatus(b.status);
      if (aStatus || bStatus) {
        if (aStatus !== bStatus) return aStatus ? -1 : 1;
        const rankDiff = a.statusRank - b.statusRank;
        if (rankDiff) return rankDiff;
        const subjectDiff =
          (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99);
        if (subjectDiff) return subjectDiff;
        if (a.statusOrder !== b.statusOrder) return a.statusOrder - b.statusOrder;
      }
      return (
        b.missedCount - a.missedCount ||
        (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99) ||
        a.topic.localeCompare(b.topic, 'de')
      );
    });

  const picked = [];
  const pickedKeys = new Set();
  const addPicked = (item) => {
    if (!item || picked.length >= 3 || pickedKeys.has(item.key)) return;
    picked.push(item);
    pickedKeys.add(item.key);
  };
  const weakStatusList = [...measuredList, ...unmeasuredList]
    .filter((item) => isWeakTopicStatus(item.status))
    .sort(
      (a, b) =>
        a.statusRank - b.statusRank ||
        (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99) ||
        a.statusOrder - b.statusOrder,
    );
  weakStatusList.forEach(addPicked);
  measuredList.forEach(addPicked);
  if (picked.length < 2) unmeasuredList.forEach(addPicked);
  return picked;
}

/**
 * Full readiness report for the start page and study plan overview.
 */
export function buildReadinessReport(state, today) {
  const evidence = collectReadinessEvidence(state, today);
  const subjects = evidence.learning.subjects || [];
  const subjectRows = subjects.map((subject) => subjectReadinessFromEvidence(subject, evidence));
  const upcomingExamSubjectIds = new Set(
    (evidence.exams || [])
      .filter((exam) => DATE_RE.test(exam.date || '') && exam.date >= evidence.today)
      .map((exam) => exam.subjectId)
      .filter(Boolean),
  );
  const overall = buildOverall(subjectRows, evidence, upcomingExamSubjectIds);
  const recommendations = buildRecommendations(evidence, subjectRows);
  return {
    today: evidence.today,
    overall,
    subjects: subjectRows,
    recommendations,
    evidence,
  };
}

export function readinessForSubject(report, subjectId) {
  if (!report || !subjectId) return null;
  return (report.subjects || []).find((row) => row.subjectId === subjectId) || null;
}


