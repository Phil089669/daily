/**
 * Pure helpers for exam preparation (Lernen Schritt 2): quiz review pool,
 * mock exam topics, study plans, methods recommendation and progress.
 * No React, no DOM, so the Node tests can use the same functions.
 */
import { addDays, dayDiff, formatShortDate, toDateKey } from './dates.js';
import {
  dueCards,
  examCountdown,
  examDisplayTitle,
  getAllExams,
  learnId,
  normalizeLearning,
  nowIso,
  sortExamsByDate,
} from './learning.js';

export const PLAN_INTERVALS = [1, 3, 7];
/** Small daily units: a new topic takes 20 minutes, a review 15, the final 25. */
export const PLAN_UNIT_MINUTES = { learn: 20, review: 15, final: 25 };
/** Calm plan: at most two small units per day, at most one new topic per day. */
export const PLAN_MAX_UNITS_PER_DAY = 2;
export const PLAN_MAX_TOPICS = 30;

export const STUDY_RHYTHMS = [
  { id: 'off', label: 'Ohne feste Pausen', focusMinutes: 0, breakMinutes: 0 },
  { id: '25', label: '25 Min. lernen, 5 Min. Pause', focusMinutes: 25, breakMinutes: 5 },
  { id: '50', label: '50 Min. lernen, 10 Min. Pause', focusMinutes: 50, breakMinutes: 10 },
];

export const LEARNING_METHODS = [
  {
    id: 'active-recall',
    title: 'Aktiv abfragen',
    lead: 'Fragen laut beantworten, bevor du nachsiehst.',
    duration: '15–20 Min.',
    steps: [
      'Nimm dir einen Lernzettel oder eine Karte vor und lies nur die Frage.',
      'Beantworte sie laut oder auf einem Zettel, ohne im Material zu blättern.',
      'Vergleiche danach mit der Antwort und markiere, was gefehlt hat.',
      'Wiederhole nur die Lücken, nicht alles.',
    ],
    tip: 'Das Abrufen aus dem Kopf festigt Wissen stärker als erneutes Lesen.',
  },
  {
    id: 'karteikasten',
    title: 'Karteikasten',
    lead: 'Fällige Karten ehrlich bewerten und Fehler zurücklegen.',
    duration: '15 Min.',
    steps: [
      'Übe nur die Karten, die heute fällig sind.',
      'Bewerte jede Karte ehrlich: „Gut“ nur, wenn die Antwort vollständig saß.',
      'Lege Fehler mit „Nochmal“ zurück in die Runde, statt sie zu überspringen.',
      'Beende die Runde, auch wenn nicht alle Karten leicht fielen.',
    ],
    tip: 'Die Abstände im Kasten sind ein Vorschlag. Deine ehrliche Bewertung steuert sie.',
  },
  {
    id: 'zusammenfassen',
    title: 'Zusammenfassen aus dem Kopf',
    lead: 'Kernpunkte ohne Vorlage aufschreiben und dann prüfen.',
    duration: '20–25 Min.',
    steps: [
      'Lege Material und Lernzettel zu und nimm ein leeres Blatt.',
      'Schreibe die wichtigsten Punkte eines Themas aus dem Kopf auf.',
      'Vergleiche mit dem Lernzettel und ergänze nur, was wirklich fehlt.',
      'Markiere Stellen, die du nicht erklären konntest, für den nächsten Durchgang.',
    ],
    tip: 'Abschreiben fühlt sich leicht an, ist aber kein Test. Erst der leere Zettel zeigt, was sitzt.',
  },
  {
    id: 'erklaeren',
    title: 'Erklären in eigenen Worten',
    lead: 'Einen Begriff so erklären, dass ihn jemand ohne Vorwissen versteht.',
    duration: '10–15 Min.',
    steps: [
      'Wähle einen Begriff oder eine Regel aus dem Stoff.',
      'Erkläre ihn in zwei bis drei Sätzen in eigenen Worten, ohne Fachjargon.',
      'Ergänze ein Beispiel oder eine Anwendung.',
      'Notiere, wo du ins Stocken kamst, und lies genau dort nach.',
    ],
    tip: 'Wenn dir ein einfaches Beispiel fehlt, hast du die Idee noch nicht ganz verstanden.',
  },
  {
    id: 'alte-arbeiten',
    title: 'Alte Arbeiten durchgehen',
    lead: 'Aufgaben unter Zeit lösen und Fehler nach Ursache auswerten.',
    duration: '45–60 Min.',
    steps: [
      'Löse eine Probeklausur oder ein Übungsblatt mit Zeitvorgabe und ohne Hilfsmittel.',
      'Prüfe danach mit der Musterlösung und zähle die Punkte ehrlich.',
      'Ordne jeden Fehler ein: Wissen fehlt, Ansatz falsch, oder Flüchtigkeitsfehler.',
      'Wiederhole die Aufgaben, die du nicht konntest, nach ein bis zwei Tagen erneut.',
    ],
    tip: 'Eine Aufgabe zweimal zu lösen bringt mehr als zehn verschiedene Aufgaben nur zu lesen.',
  },
];

export function formatPoints(value) {
  const number = Number(value) || 0;
  if (Number.isInteger(number)) return String(number);
  return number.toFixed(1).replace('.', ',');
}

export function quizScore(attempts) {
  const list = Array.isArray(attempts) ? attempts : [];
  let earned = 0;
  let total = 0;
  for (const attempt of list) {
    earned += Number(attempt?.earnedPoints) || 0;
    total += Number(attempt?.totalPoints) || 0;
  }
  return {
    count: list.length,
    earned,
    total,
    pct: total > 0 ? Math.round((earned / total) * 100) : null,
  };
}

export function attemptPercent(attempt) {
  const total = Number(attempt?.totalPoints) || 0;
  const earned = Number(attempt?.earnedPoints) || 0;
  return total > 0 ? Math.round((earned / total) * 100) : 0;
}

// ---------------------------------------------------------------------------
// Quellen & falsche Quizfragen
// ---------------------------------------------------------------------------

export function sourceLabelFor(sources, sourceIds) {
  const list = Array.isArray(sources) ? sources : [];
  const ids = Array.isArray(sourceIds) ? sourceIds : [];
  return ids
    .map((id) => list.find((source) => source.id === id))
    .filter(Boolean)
    .map((source) => `${source.code ? `${source.code} · ` : ''}${source.title}`)
    .join(' · ');
}

export function questionSourceText(question, sources) {
  const label = sourceLabelFor(sources, question?.sourceIds);
  if (question?.sourceQuote) {
    return label ? `${label} – „${question.sourceQuote}“` : `„${question.sourceQuote}“`;
  }
  return label;
}

export function missedFingerprint(question) {
  return `${question?.type === 'mc' ? 'mc' : 'open'}:${String(question?.prompt || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()}`;
}

export function addToMissedPool(missedQuestions, questions, { quizId, subjectId, examId, sources, today }) {
  const pool = Array.isArray(missedQuestions) ? [...missedQuestions] : [];
  const now = nowIso();
  const dueDate = addDays(today, 1);
  for (const question of questions) {
    const snapshot = {
      type: question?.type === 'mc' ? 'mc' : 'open',
      topic: question?.topic || 'Allgemein',
      prompt: question?.prompt || '',
      options: Array.isArray(question?.options) ? question.options : [],
      correctIndex: Number.isInteger(question?.correctIndex) ? question.correctIndex : -1,
      answer: question?.answer || '',
      explanation: question?.explanation || '',
      sourceIds: Array.isArray(question?.sourceIds) ? question.sourceIds : [],
      sourceQuote: question?.sourceQuote || '',
      points: Number(question?.points) || 1,
    };
    if (!snapshot.prompt) continue;
    const fingerprint = missedFingerprint(snapshot);
    const existingIndex = pool.findIndex((entry) => missedFingerprint(entry) === fingerprint);
    if (existingIndex >= 0) {
      const existing = pool[existingIndex];
      pool[existingIndex] = {
        ...existing,
        ...snapshot,
        id: existing.id,
        sources,
        subjectId: subjectId || existing.subjectId || '',
        examId: examId || existing.examId || null,
        wrongCount: (Number(existing.wrongCount) || 1) + 1,
        dueDate,
        lastWrongAt: now,
        updatedAt: now,
      };
    } else {
      pool.unshift({
        id: learnId('missed'),
        quizId: quizId || null,
        ...snapshot,
        sources,
        subjectId: subjectId || '',
        examId: examId || null,
        wrongCount: 1,
        dueDate,
        lastWrongAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }
  }
  return pool.slice(0, 150);
}

/** Removes questions that were answered correctly in a review round. */
export function resolveMissedQuestions(missedQuestions, correctQuestions) {
  const fingerprints = new Set((correctQuestions || []).map(missedFingerprint));
  return (missedQuestions || []).filter((entry) => !fingerprints.has(missedFingerprint(entry)));
}

export function missedDueLabel(item, today) {
  if (!item?.dueDate) return 'Heute fällig';
  const diff = dayDiff(item.dueDate, today);
  if (diff <= 0) return 'Heute fällig';
  if (diff === 1) return 'Morgen wiederholen';
  return `Ab ${formatShortDate(item.dueDate)} wiederholen`;
}

export function dueMissedQuestions(missedQuestions, today) {
  return (missedQuestions || []).filter((item) => !item.dueDate || item.dueDate <= today);
}

// ---------------------------------------------------------------------------
// Probeklausur: Themenauswertung
// ---------------------------------------------------------------------------

/** Groups mock exam tasks by topic: strong topics sit at 2/3 of the points or more. */
export function mockTopicSummary(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const map = new Map();
  for (const task of list) {
    const topic = String(task?.topic || 'Allgemein').trim() || 'Allgemein';
    const key = topic.toLowerCase();
    const maxPoints = Number(task?.points) || 0;
    const earnedPoints = Math.min(maxPoints, Math.max(0, Number(task?.earnedPoints) || 0));
    const current = map.get(key) || { topic, points: 0, maxPoints: 0 };
    current.points += earnedPoints;
    current.maxPoints += maxPoints;
    current.topic = current.topic || topic;
    map.set(key, current);
  }
  return [...map.values()]
    .map((entry) => {
      const pct = entry.maxPoints > 0 ? Math.round((entry.points / entry.maxPoints) * 100) : 0;
      return {
        ...entry,
        points: Math.round(entry.points * 2) / 2,
        maxPoints: Math.round(entry.maxPoints * 2) / 2,
        pct,
        strong: entry.maxPoints > 0 && pct >= 67,
      };
    })
    .sort((a, b) => Number(b.strong) - Number(a.strong) || b.pct - a.pct || a.topic.localeCompare(b.topic, 'de'));
}

// ---------------------------------------------------------------------------
// Lernplan
// ---------------------------------------------------------------------------

export function normalizePlanTopics(rawTopics) {
  const topics = [];
  for (const raw of Array.isArray(rawTopics) ? rawTopics : String(rawTopics || '').split(/\r?\n/)) {
    const text = String(raw ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90);
    if (!text || topics.some((entry) => entry.toLowerCase() === text.toLowerCase())) continue;
    topics.push(text);
    if (topics.length >= PLAN_MAX_TOPICS) break;
  }
  return topics;
}

export function planTaskTitle(entry, subjectName = '') {
  if (entry.kind === 'final') return `Alles wiederholen: ${subjectName || 'Stoff'}`;
  if (entry.kind === 'review') return `Wiederholen: ${entry.topic}`;
  return `Lernen: ${entry.topic}`;
}

export function planEntryUnitLabel(entry) {
  if (entry.kind === 'final') return 'Alles wiederholen';
  if (entry.kind === 'review') {
    return entry.step ? `Wiederholung ${entry.step} von 3` : 'Wiederholung';
  }
  return 'Neues Thema';
}

/**
 * Calm daily plan from today to the day before the exam:
 * at most one new topic per day and at most two small units per day
 * (15 to 25 minutes each). Reviews follow after 1, 3 and 7 days when
 * there is room on that day. Topics that no longer fit stay unscheduled
 * so the app can say openly which topics are tight.
 */
export function buildPlanEntries({ planId = 'plan', examDate, today, topics: rawTopics, skipDates = [] }) {
  const topics = normalizePlanTopics(rawTopics);
  const result = { entries: [], pauseDates: [] };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate || '') || examDate <= today || !topics.length) return result;
  const skipped = new Set(
    (Array.isArray(skipDates) ? skipDates : []).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date || '')),
  );

  const activeDays = [];
  let cursor = today;
  let guard = 0;
  while (cursor < examDate && guard < 1000) {
    if (!skipped.has(cursor)) activeDays.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  if (!activeDays.length) return result;

  let learningDays = activeDays;
  if (activeDays.length >= 3) {
    result.pauseDates = [activeDays[activeDays.length - 1]];
    learningDays = activeDays.slice(0, -1);
  }
  if (!learningDays.length) return result;

  const entries = [];
  const unitsPerDay = new Map();
  const unitsOn = (date) => unitsPerDay.get(date) || 0;
  const addUnit = (date, kind, topic, extra = {}) => {
    if (unitsOn(date) >= PLAN_MAX_UNITS_PER_DAY) return false;
    entries.push({
      id: learnId('entry'),
      date,
      kind,
      topic,
      minutes: PLAN_UNIT_MINUTES[kind] || PLAN_UNIT_MINUTES.learn,
      ...extra,
    });
    unitsPerDay.set(date, unitsOn(date) + 1);
    return true;
  };

  const firstDates = new Map();
  const queued = new Set();
  const pending = [];
  let topicIndex = 0;
  for (const date of learningDays) {
    // Reviews after 1, 3 and 7 days; if a day is full, the review waits for the next day.
    for (const [topic, first] of firstDates) {
      for (let index = 0; index < PLAN_INTERVALS.length; index += 1) {
        const key = `${topic}|${index + 1}`;
        if (queued.has(key)) continue;
        const dueDate = addDays(first, PLAN_INTERVALS[index]);
        if (dueDate <= date) {
          queued.add(key);
          pending.push({ topic, step: index + 1, dueDate });
        }
      }
    }
    pending.sort(
      (a, b) =>
        b.step - a.step ||
        a.dueDate.localeCompare(b.dueDate) ||
        a.topic.localeCompare(b.topic, 'de'),
    );
    while (pending.length && unitsOn(date) < PLAN_MAX_UNITS_PER_DAY) {
      const review = pending.shift();
      addUnit(date, 'review', review.topic, { step: review.step });
    }
    // One new topic per day, and only if a small unit still fits.
    if (topicIndex < topics.length && unitsOn(date) < PLAN_MAX_UNITS_PER_DAY) {
      const topic = topics[topicIndex];
      topicIndex += 1;
      firstDates.set(topic, date);
      addUnit(date, 'learn', topic);
    }
  }

  const lastDay = learningDays[learningDays.length - 1];
  if (learningDays.length >= 2 && unitsOn(lastDay) < PLAN_MAX_UNITS_PER_DAY) {
    addUnit(lastDay, 'final', 'Alle Themen');
  }

  const kindOrder = { learn: 0, review: 1, final: 2 };
  entries.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      kindOrder[a.kind] - kindOrder[b.kind] ||
      a.topic.localeCompare(b.topic, 'de'),
  );
  // Keep the plan id in the data so entries can be traced back in tests and exports.
  result.entries = entries.map((entry) => ({ ...entry, planId }));
  return result;
}

/**
 * Says openly what does not fit: topics without a learning unit and topics
 * that get fewer than the three reviews after 1, 3 and 7 days.
 */
export function planShortfall(plan) {
  const topics = normalizePlanTopics(plan?.topics || []);
  const entries = Array.isArray(plan?.entries) ? plan.entries : [];
  const unscheduled = [];
  const missingReviews = [];
  for (const topic of topics) {
    const own = entries.filter((entry) => entry.topic === topic);
    const hasLearn = own.some((entry) => entry.kind === 'learn');
    if (!hasLearn) {
      unscheduled.push(topic);
      continue;
    }
    const reviews = own.filter((entry) => entry.kind === 'review').length;
    if (reviews < PLAN_INTERVALS.length) {
      missingReviews.push({ topic, reviews, missing: PLAN_INTERVALS.length - reviews });
    }
  }
  return {
    unscheduled,
    missingReviews,
    complete: unscheduled.length === 0 && missingReviews.length === 0,
  };
}

/** Simple numbers per topic: how many plan units exist and how many are done. */
export function buildPlanTopicProgress(plan, tasks) {
  const topics = normalizePlanTopics(plan?.topics || []);
  const entries = Array.isArray(plan?.entries) ? plan.entries : [];
  const taskByEntry = new Map(
    (Array.isArray(tasks) ? tasks : []).map((task) => [task.planEntryId, task]),
  );
  return topics.map((topic) => {
    const own = entries.filter((entry) => entry.topic === topic && entry.kind !== 'final');
    const done = own.filter((entry) => taskByEntry.get(entry.id)?.done === true).length;
    const reviews = own.filter((entry) => entry.kind === 'review');
    const reviewsDone = reviews.filter((entry) => taskByEntry.get(entry.id)?.done === true).length;
    return { topic, total: own.length, done, reviews: reviews.length, reviewsDone };
  });
}

/** Today's plan units (optionally for one subject), joined with their task state. */
export function todayPlanEntries({ learning, tasks, today, subjectId = '' }) {
  const data = normalizeLearning(learning);
  const taskList = Array.isArray(tasks) ? tasks : [];
  const list = [];
  for (const plan of data.plans) {
    if (subjectId && plan.subjectId !== subjectId) continue;
    const subject = data.subjects.find((entry) => entry.id === plan.subjectId) || null;
    for (const entry of plan.entries || []) {
      if (entry.date !== today) continue;
      const task =
        taskList.find((item) => item.planId === plan.id && item.planEntryId === entry.id) || null;
      list.push({
        ...entry,
        minutes: Number(entry.minutes) || PLAN_UNIT_MINUTES[entry.kind] || PLAN_UNIT_MINUTES.learn,
        planId: plan.id,
        examId: plan.examId || null,
        examDate: plan.examDate,
        subjectId: plan.subjectId || '',
        subjectName: subject?.name || '',
        done: task?.done === true,
        taskId: task?.id || null,
      });
    }
  }
  const kindOrder = { learn: 0, review: 1, final: 2 };
  return list.sort(
    (a, b) =>
      kindOrder[a.kind] - kindOrder[b.kind] ||
      a.subjectName.localeCompare(b.subjectName, 'de') ||
      a.topic.localeCompare(b.topic, 'de'),
  );
}

/**
 * Marks today's open study-plan tasks as done when the matching trainer unit
 * was completed. A single unit matches its topic; a full run matches every
 * open plan task of the subject for today.
 */
export function completePlanTasksForTrainer({
  tasks,
  learning,
  subjectId = '',
  subjectName = '',
  topic = '',
  mode = 'single',
  today,
  now = nowIso(),
} = {}) {
  const list = Array.isArray(tasks) ? tasks : [];
  const plans = Array.isArray(learning?.plans) ? learning.plans : [];
  const planSubject = new Map(plans.map((plan) => [plan.id, plan.subjectId || '']));
  const wantedTopic = String(topic || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const wantedSubject = String(subjectName || '').trim().toLowerCase();
  let completed = 0;
  const next = list.map((task) => {
    if (!task || task.done || !task.planId || task.dueDate !== today) return task;
    const taskSubjectId = task.subjectId || planSubject.get(task.planId) || '';
    const subjectMatches = subjectId
      ? taskSubjectId === subjectId
      : Boolean(wantedSubject) && String(task.subject || '').trim().toLowerCase() === wantedSubject;
    if (!subjectMatches) return task;
    const isFinal = task.planKind === 'final' || task.topic === 'Alle Themen';
    const topicMatches =
      mode === 'full'
        ? true
        : !isFinal && Boolean(wantedTopic) && String(task.topic || '').trim().toLowerCase() === wantedTopic;
    if (!topicMatches) return task;
    completed += 1;
    return { ...task, done: true, completedAt: now, updatedAt: now };
  });
  return { tasks: completed ? next : list, completed };
}

function planTaskFromEntry(plan, entry, subjectName, now, taskId) {
  return {
    id: taskId,
    title: planTaskTitle(entry, subjectName),
    subject: subjectName,
    projectId: null,
    dueDate: entry.date,
    priority: entry.kind === 'final' ? 'high' : 'normal',
    repeat: 'none',
    done: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    source: 'learn',
    externalId: null,
    planId: plan.id,
    planEntryId: entry.id,
    topic: entry.topic || '',
    planKind: entry.kind,
    minutes: Number(entry.minutes) || 0,
  };
}

/**
 * Rebuilds the future part of a plan and its tasks in the Tagesplan.
 * Past entries and completed tasks stay; open tasks are replaced.
 */
export function rebuildPlanData({ learning, tasks, plan, today }) {
  const now = nowIso();
  const currentPlans = Array.isArray(learning?.plans) ? learning.plans : [];
  const existing = currentPlans.find((entry) => entry.id === plan.id) || null;
  const planId = plan.id || learnId('plan');
  const nextPlanInput = { ...plan, id: planId };
  const previousTasks = Array.isArray(tasks) ? tasks : [];
  const doneEntryIds = new Set(
    previousTasks.filter((task) => task.planId === planId && task.done).map((task) => task.planEntryId),
  );
  const keptEntries = (existing?.entries || []).filter(
    (entry) => entry.date < today || doneEntryIds.has(entry.id),
  );
  // A slot that is already done must not be generated a second time as an open task.
  const doneSlotKeys = new Set(
    keptEntries
      .filter((entry) => doneEntryIds.has(entry.id))
      .map((entry) => `${entry.date}|${entry.kind}|${entry.topic}`),
  );
  const { entries: generatedEntries, pauseDates } = buildPlanEntries({
    planId,
    examDate: plan.examDate,
    today,
    topics: plan.topics,
    skipDates: plan.skipDates,
  });
  const futureEntries = generatedEntries.filter(
    (entry) => !doneSlotKeys.has(`${entry.date}|${entry.kind}|${entry.topic}`),
  );
  const entries = [...keptEntries, ...futureEntries];
  const subject = (learning?.subjects || []).find((entry) => entry.id === plan.subjectId) || null;
  const subjectName = subject?.name || '';
  const newTasks = futureEntries.map((entry) =>
    planTaskFromEntry(nextPlanInput, entry, subjectName, now, learnId('task')),
  );
  // Past open entries stay, so their open tasks must stay too (otherwise they
  // count in the progress forever but can never be completed).
  const keptEntryIds = new Set(keptEntries.map((entry) => entry.id));
  const keptTasks = previousTasks.filter(
    (task) =>
      task.planId !== planId || task.done || keptEntryIds.has(task.planEntryId),
  );
  const updatedPlan = {
    id: planId,
    examId: plan.examId || null,
    subjectId: plan.subjectId || '',
    examDate: plan.examDate,
    topics: normalizePlanTopics(plan.topics),
    entries,
    pauseDates,
    skipDates: [...new Set(Array.isArray(plan.skipDates) ? plan.skipDates : [])].sort(),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  const plans = existing
    ? currentPlans.map((entry) => (entry.id === planId ? updatedPlan : entry))
    : [...currentPlans, updatedPlan];
  return {
    learning: { ...learning, plans },
    tasks: [...keptTasks, ...newTasks],
    plan: updatedPlan,
  };
}

function topicFromTitle(title) {
  return String(title || '')
    .replace(/^(merkblatt|übungsblatt|uebungsblatt|skript|arbeitsblatt|zusammenfassung|text|pdf|foto)\s*:\s*/i, '')
    .trim();
}

/** Suggested topics for an exam from its notes (section headings) or materials. */
export function suggestTopicsForExam(learning, exam) {
  if (!learning || !exam) return [];
  const examKeys = new Set([exam.id, exam.refId].filter(Boolean));
  const subjectNotes = learning.notes.filter((note) => note.subjectId === exam.subjectId);
  const examNotes = subjectNotes.filter((note) => examKeys.has(note.examId));
  const notes = examNotes.length ? examNotes : subjectNotes;
  const topics = [];
  const push = (value) => {
    const text = String(value || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (!text || topics.some((entry) => entry.toLowerCase() === text.toLowerCase())) return;
    topics.push(text);
  };
  for (const note of notes) {
    for (const section of note.sections || []) push(section.heading);
  }
  if (topics.length < 2) {
    const examMaterials = learning.materials.filter((material) => examKeys.has(material.examId));
    const subjectMaterials = learning.materials.filter((material) => material.subjectId === exam.subjectId);
    const materials = examMaterials.length ? examMaterials : subjectMaterials;
    for (const material of materials) push(topicFromTitle(material.title));
  }
  return topics.slice(0, 20);
}

// ---------------------------------------------------------------------------
// Lernmethoden: Empfehlung für heute
// ---------------------------------------------------------------------------

export function recommendStudyMethod({ state, today }) {
  const learning = normalizeLearning(state?.learning);
  const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
  const upcoming = sortExamsByDate(getAllExams(state).filter((exam) => exam.date >= today));
  const nearest = upcoming[0] || null;
  const countdown = nearest ? examCountdown(nearest.date, today) : null;

  const missedDue = dueMissedQuestions(learning.missedQuestions, today);
  if (missedDue.length > 0) {
    return {
      methodId: 'active-recall',
      title: 'Falsche Quizfragen wiederholen',
      reason: `${missedDue.length} ${missedDue.length === 1 ? 'falsche Frage ist' : 'falsche Fragen sind'} heute zur Wiederholung fällig.`,
      actionLabel: 'Zum Quiz',
      tab: 'quiz',
    };
  }

  const openPlanTasks = tasks.filter(
    (task) => task.planId && !task.done && task.dueDate === today,
  );
  if (openPlanTasks.length > 0) {
    return {
      methodId: 'active-recall',
      title: 'Lernplan für heute',
      reason: `${openPlanTasks.length} ${openPlanTasks.length === 1 ? 'Aufgabe steht' : 'Aufgaben stehen'} heute im Lernplan.`,
      actionLabel: 'Lernplan öffnen',
      tab: 'plan',
    };
  }

  const due = dueCards(learning.cards, today);
  if (due.length > 0) {
    return {
      methodId: 'karteikasten',
      title: 'Karteikasten',
      reason: `${due.length} ${due.length === 1 ? 'Karte ist' : 'Karten sind'} heute fällig.`,
      actionLabel: 'Karteikarten öffnen',
      tab: 'cards',
    };
  }

  if (nearest && countdown.days <= 4) {
    return {
      methodId: 'alte-arbeiten',
      title: 'Probeklausur unter Zeit',
      reason: `„${examDisplayTitle(nearest)}“ ist ${countdown.long}. Teste dich unter Prüfungsbedingungen.`,
      actionLabel: 'Probeklausur öffnen',
      tab: 'mock',
    };
  }

  if (nearest && countdown.days <= 10) {
    return {
      methodId: 'zusammenfassen',
      title: 'Zusammenfassen aus dem Kopf',
      reason: `„${examDisplayTitle(nearest)}“ ist ${countdown.long}. Schreibe die Kernpunkte ohne Vorlage auf.`,
      actionLabel: 'Lernzettel öffnen',
      tab: 'notes',
    };
  }

  if (learning.subjects.length === 0) {
    return {
      methodId: 'active-recall',
      title: 'Erster Schritt',
      reason: 'Lege Fächer und Materialien an. Danach empfiehlt dir die App hier jeden Tag den nächsten Schritt.',
      actionLabel: 'Zu den Fächern',
      tab: 'subjects',
    };
  }

  if (learning.materials.some((material) => material.text.trim())) {
    return {
      methodId: 'erklaeren',
      title: 'Erklären in eigenen Worten',
      reason: 'Heute sind keine Karten oder falschen Fragen fällig. Erkläre ein Thema aus einem Material in eigenen Worten.',
      actionLabel: 'Materialien öffnen',
      tab: 'materials',
    };
  }

  return {
    methodId: 'active-recall',
    title: 'Lernzettel oder Quiz anlegen',
    reason: 'Es gibt noch keine Materialien mit Text. Lege zuerst eine Grundlage an, damit du aktiv abfragen kannst.',
    actionLabel: 'Zu den Materialien',
    tab: 'materials',
  };
}

// ---------------------------------------------------------------------------
// Fortschritt
// ---------------------------------------------------------------------------

export function masteryStats(cards) {
  const list = Array.isArray(cards) ? cards : [];
  const mastered = list.filter((card) => Number(card?.box) >= 3).length;
  return {
    total: list.length,
    mastered,
    pct: list.length ? Math.round((mastered / list.length) * 100) : 0,
  };
}

export function formatStudyTime(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  if (value === 0) return '0 Min.';
  if (value < 60) return '< 1 Min.';
  const minutes = Math.round(value / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} Min.`;
  return rest === 0 ? `${hours} Std.` : `${hours} Std. ${rest} Min.`;
}

function examKeySet(exam) {
  return new Set([exam?.id, exam?.refId].filter(Boolean));
}

function localDayOf(value) {
  const date = new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : toDateKey(date);
}

function averageAttempts(attempts) {
  const score = quizScore(attempts);
  return { count: score.count, earned: score.earned, total: score.total, pct: score.pct };
}

/**
 * Builds the progress view per subject and exam, plus an honest day history:
 * days without sessions, reviews, quizzes or mock exams stay at zero.
 */
export function buildProgressReport({ learning, exams, today, days = 14 }) {
  const data = normalizeLearning(learning);
  const allExams = Array.isArray(exams) ? exams : [];
  const sessions = data.sessions;
  const quizzes = data.quizzes;
  const mocks = data.mockAttempts;

  const subjectReports = data.subjects.map((subject) => {
    const subjectExams = sortExamsByDate(allExams.filter((exam) => exam.subjectId === subject.id));
    const subjectExamIds = new Set();
    for (const exam of subjectExams) for (const key of examKeySet(exam)) subjectExamIds.add(key);

    const subjectCards = data.cards.filter((card) => card.subjectId === subject.id);
    const subjectQuizzes = quizzes.filter(
      (attempt) => attempt.subjectId === subject.id || (attempt.examId && subjectExamIds.has(attempt.examId)),
    );
    const subjectMocks = mocks.filter(
      (attempt) => attempt.subjectId === subject.id || (attempt.examId && subjectExamIds.has(attempt.examId)),
    );
    const subjectSessions = sessions.filter(
      (session) =>
        session.subjectId === subject.id || (session.examId && subjectExamIds.has(session.examId)),
    );
    const studySeconds = subjectSessions.reduce((sum, session) => sum + session.focusSeconds, 0);
    const quiz = averageAttempts(subjectQuizzes);
    const mock = averageAttempts(subjectMocks);

    const examReports = subjectExams.map((exam) => {
      const keys = examKeySet(exam);
      const cards = data.cards.filter((card) => card.examId && keys.has(card.examId));
      const examQuizzes = quizzes.filter((attempt) => attempt.examId && keys.has(attempt.examId));
      const examMocks = mocks.filter((attempt) => attempt.examId && keys.has(attempt.examId));
      const examSessions = sessions.filter((session) => session.examId && keys.has(session.examId));
      const latestMock = examMocks[0] || null;
      const topics = latestMock ? mockTopicSummary(latestMock.tasks) : [];
      return {
        exam,
        cards: masteryStats(cards),
        studySeconds: examSessions.reduce((sum, session) => sum + session.focusSeconds, 0),
        quiz: averageAttempts(examQuizzes),
        mock: averageAttempts(examMocks),
        mockCount: examMocks.length,
        latestMock,
        topicsStrong: topics.filter((topic) => topic.strong),
        topicsWeak: topics.filter((topic) => !topic.strong),
      };
    });

    return {
      subject,
      cards: masteryStats(subjectCards),
      studySeconds,
      quiz,
      mock,
      mockCount: subjectMocks.length,
      exams: examReports,
    };
  });

  const withoutSubject = data.cards.filter(
    (card) => !data.subjects.some((subject) => subject.id === card.subjectId),
  );

  const history = [];
  const historyDays = Math.min(60, Math.max(7, Math.round(Number(days) || 14)));
  for (let offset = historyDays - 1; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset);
    const daySessions = sessions.filter((session) => session.day === date);
    const dayReviews = data.reviews.filter((review) => review.day === date);
    const dayQuizzes = quizzes.filter((attempt) => localDayOf(attempt.completedAt) === date);
    const dayMocks = mocks.filter((attempt) => localDayOf(attempt.completedAt) === date);
    history.push({
      date,
      focusSeconds: daySessions.reduce((sum, session) => sum + session.focusSeconds, 0),
      reviews: dayReviews.length,
      quizzes: dayQuizzes.length,
      quiz: quizScore(dayQuizzes),
      mocks: dayMocks.length,
    });
  }

  return {
    totals: {
      cards: masteryStats(data.cards),
      studySeconds: sessions.reduce((sum, session) => sum + session.focusSeconds, 0),
      quiz: averageAttempts(quizzes),
      mock: averageAttempts(mocks),
      mockCount: mocks.length,
      missedOpen: data.missedQuestions.length,
    },
    subjects: subjectReports,
    withoutSubject: masteryStats(withoutSubject),
    history,
  };
}
