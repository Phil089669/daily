/**
 * Prüfungsmodus "Abschlussprüfung": pure helpers around existing data only.
 *
 * The exam date comes from an existing learning exam of type
 * "abschlusspruefung" (created in the learning area or in this view). The
 * plan and progress use only real topics (trainerTopics with self-assessment)
 * and cards that are already stored. Nothing is invented; days without a
 * topic or due card are marked as review/puffer days.
 */
import { addDays, dayDiff, toDateKey } from '../../src/lib/dates.js';
import {
  dueCards,
  getAllExams,
  normalizeLearning,
} from '../../src/lib/learning.js';
import {
  allTopics,
  normalizeTopicStatus,
  topicStatusRank,
  withTopicStatuses,
} from './topicList.js';

export const FINAL_EXAM_TYPE = 'abschlusspruefung';
export const FINAL_EXAM_TITLE = 'Abschlussprüfung';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Rejects regex-valid but non-existing dates such as 2027-02-31. */
function isRealDateKey(value) {
  const text = String(value || '');
  if (!DATE_RE.test(text)) return false;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function validDateKey(value) {
  return isRealDateKey(value) ? String(value) : '';
}

function subjectNameOf(learning, subjectId) {
  if (!subjectId) return '';
  return (learning.subjects || []).find((subject) => subject.id === subjectId)?.name || '';
}

/** Finds the next upcoming Abschlussprüfung (and falls back to the last past one). */
export function findFinalExam(state, today = toDateKey(new Date())) {
  const source = state && typeof state === 'object' ? state : {};
  const todayKey = validDateKey(today) || toDateKey(new Date());
  const rawLearning = source.learning && typeof source.learning === 'object' ? source.learning : {};
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const exams = (getAllExams(source) || [])
    .filter((exam) => exam && exam.type === FINAL_EXAM_TYPE && validDateKey(exam.date))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.title).localeCompare(String(b.title), 'de'));
  const upcoming = exams.filter((exam) => exam.date >= todayKey);
  const past = exams.filter((exam) => exam.date < todayKey);
  return {
    today: todayKey,
    learning,
    exam: upcoming[0] || null,
    upcoming,
    pastExam: upcoming.length ? null : past[past.length - 1] || null,
  };
}

/** Title for an Abschlussprüfung row, based on the selected subject. */
export function finalExamTitle(subjectName = '') {
  const clean = String(subjectName || '').replace(/\s+/g, ' ').trim();
  return clean ? `${FINAL_EXAM_TITLE} ${clean}` : FINAL_EXAM_TITLE;
}

/** Builds a normal learning exam record of type Abschlussprüfung. */
export function buildFinalExamRecord({
  id,
  subjectId = '',
  subjectName = '',
  date,
  now = new Date().toISOString(),
} = {}) {
  const cleanDate = validDateKey(date);
  if (!id || !cleanDate) return null;
  return {
    id,
    title: finalExamTitle(subjectName),
    subjectId: String(subjectId || ''),
    date: cleanDate,
    type: FINAL_EXAM_TYPE,
    note: '',
    createdAt: now,
    updatedAt: now,
    source: 'local',
    externalId: null,
  };
}

/** Updates date/subject of an existing exam without throwing away its history. */
export function updateFinalExamRecord(
  exam,
  { subjectId = '', subjectName = '', date, now = new Date().toISOString() } = {},
) {
  if (!exam || !exam.id) return null;
  const cleanDate = validDateKey(date);
  if (!cleanDate) return null;
  const sameSubject = String(exam.subjectId || '') === String(subjectId || '');
  const title = sameSubject && exam.title ? exam.title : finalExamTitle(subjectName);
  return {
    ...exam,
    title,
    subjectId: String(subjectId || ''),
    date: cleanDate,
    type: FINAL_EXAM_TYPE,
    updatedAt: now,
  };
}

/** Calm validation for the small date form. */
export function validateFinalExamDate(date, today = toDateKey(new Date())) {
  const value = String(date || '').trim();
  if (!value) return 'Bitte wähle das Datum deiner Abschlussprüfung.';
  if (!DATE_RE.test(value) || !isRealDateKey(value)) return 'Bitte wähle ein gültiges Datum.';
  if (validDateKey(today) && value < today) return 'Das Prüfungsdatum muss heute oder später liegen.';
  return '';
}

/**
 * Spreads open topics over the prep days: first today, last on the day before
 * the exam. If there are more open topics than prep days, only one topic fits
 * per day; the rest stays unscheduled and is named explicitly in the view.
 */
function topicDayIndexes(openCount, prepDays) {
  const indexes = [];
  if (openCount <= 0 || prepDays <= 0) return indexes;
  if (openCount === 1) return [0];
  if (openCount > prepDays) {
    for (let index = 0; index < prepDays; index += 1) indexes.push(index);
    return indexes;
  }
  for (let index = 0; index < openCount; index += 1) {
    indexes.push(Math.round((index * (prepDays - 1)) / (openCount - 1)));
  }
  return indexes;
}

/**
 * Builds the complete Abschlussprüfung overview from existing topics, cards
 * and exam rows. Without a final exam it returns `exam: null` and no numbers.
 */
export function buildFinalExamOverview(state, today = toDateKey(new Date())) {
  const found = findFinalExam(state, today);
  const { learning, exam, pastExam } = found;
  const todayKey = found.today;
  if (!exam) {
    return {
      today: todayKey,
      exam: null,
      pastExam,
      learning,
      subject: null,
      subjectId: '',
      subjectName: '',
      progress: null,
      daysLeft: null,
      days: [],
      todayPlan: null,
      learnTopic: null,
      learnCards: [],
      openTopics: [],
      safeTopics: [],
      unscheduledTopics: [],
      overflow: null,
      cardsTotal: 0,
      cardsDueToday: 0,
    };
  }

  const subjectId = exam.subjectId || '';
  const subject = (learning.subjects || []).find((entry) => entry.id === subjectId) || null;
  const subjectOrder = new Map(
    (learning.subjects || []).map((entry, index) => [entry.id, index]),
  );
  const scopedTopics = allTopics(learning).filter(
    (topic) => !subjectId || topic.subjectId === subjectId,
  );
  const scopedCards = (learning.cards || []).filter(
    (card) => !subjectId || card.subjectId === subjectId,
  );
  const openTopics = scopedTopics
    .filter((topic) => normalizeTopicStatus(topic.status) !== 'safe')
    .sort(
      (a, b) =>
        topicStatusRank(a.status) - topicStatusRank(b.status) ||
        (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99) ||
        a.title.localeCompare(b.title, 'de'),
    );
  const safeTopics = scopedTopics
    .filter((topic) => normalizeTopicStatus(topic.status) === 'safe')
    .sort(
      (a, b) =>
        (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99) ||
        a.title.localeCompare(b.title, 'de'),
    );
  const safeCount = safeTopics.length;
  const progress = {
    total: scopedTopics.length,
    safe: safeCount,
    open: openTopics.length,
    unsure: scopedTopics.filter((topic) => normalizeTopicStatus(topic.status) === 'unsure').length,
    cannot: scopedTopics.filter((topic) => normalizeTopicStatus(topic.status) === 'cannot').length,
    percent: scopedTopics.length ? Math.round((safeCount / scopedTopics.length) * 100) : 0,
  };

  const daysLeft = Math.max(0, dayDiff(exam.date, todayKey));
  const prepDays = daysLeft;
  const days = [];
  for (let offset = 0; offset < prepDays; offset += 1) {
    days.push({
      date: addDays(todayKey, offset),
      isExamDay: false,
      isToday: offset === 0,
      topics: [],
      cards: [],
      cardsDue: 0,
    });
  }

  if (prepDays > 0) {
    const indexes = topicDayIndexes(openTopics.length, prepDays);
    openTopics.forEach((topic, index) => {
      const dayIndex = indexes[index];
      const day = dayIndex === undefined ? null : days[dayIndex];
      if (day) day.topics.push(topic);
    });
  }

  const cardBuckets = new Map();
  for (const card of scopedCards) {
    const due = !card.dueDate || card.dueDate <= todayKey ? todayKey : card.dueDate;
    if (due > exam.date) continue;
    if (!cardBuckets.has(due)) cardBuckets.set(due, []);
    cardBuckets.get(due).push(card);
  }
  for (const day of days) {
    day.cards = cardBuckets.get(day.date) || [];
    day.cardsDue = day.cards.length;
  }

  const examDay = {
    date: exam.date,
    isExamDay: true,
    isToday: exam.date === todayKey,
    topics: [],
    cards: cardBuckets.get(exam.date) || [],
    cardsDue: (cardBuckets.get(exam.date) || []).length,
  };
  days.push(examDay);

  const todayCards = dueCards(scopedCards, todayKey);
  const todayPlan = days[0];
  const scheduledIds = new Set(
    days.flatMap((day) => day.topics.map((topic) => topic.id)),
  );
  const unscheduledTopics = openTopics.filter((topic) => !scheduledIds.has(topic.id));
  const learnTopic = daysLeft === 0 ? null : todayPlan?.topics?.[0] || openTopics[0] || null;
  const overflow = prepDays > 0 && openTopics.length > prepDays
    ? { open: openTopics.length, days: prepDays, excess: openTopics.length - prepDays }
    : null;

  return {
    today: todayKey,
    exam,
    pastExam: null,
    learning,
    subject,
    subjectId,
    subjectName: subject?.name || subjectNameOf(learning, subjectId),
    progress,
    daysLeft,
    days,
    todayPlan,
    learnTopic,
    learnCards: todayCards,
    openTopics,
    safeTopics,
    unscheduledTopics,
    overflow,
    cardsTotal: scopedCards.length,
    cardsDueToday: todayCards.length,
  };
}

/** Clear sentence when more topics are open than there are days before the exam. */
export function finalExamOverflowNotice(overview) {
  if (!overview?.exam || !overview.overflow) return '';
  const { open, days, excess } = overview.overflow;
  return `${open} offene Themen, aber nur ${days} ${days === 1 ? 'Tag' : 'Tage'} bis zur Prüfung: ${excess} ${excess === 1 ? 'Thema passt' : 'Themen passen'} nicht in den Tagesplan. ${excess === 1 ? 'Es steht' : 'Sie stehen'} unten als Zusatz und ${excess === 1 ? 'wird' : 'werden'} nicht auf die Tage gestapelt.`;
}

/** Honest hint below "Heute lernen": differs on exam day and with no data. */
export function finalExamTodayHint(overview, action = nextFinalExamAction(overview)) {
  if (!overview?.exam || !action) return '';
  if (action.kind === 'topic') {
    return `Heute: ${action.topic.title} (${action.subjectName})`;
  }
  if (action.kind === 'cards') {
    const count = action.cards.length;
    return `Heute: ${count} ${count === 1 ? 'fällige Karte' : 'fällige Karten'} wiederholen`;
  }
  const openCount = overview.progress?.open || 0;
  const total = overview.progress?.total || 0;
  if (overview.daysLeft === 0) {
    if (openCount > 0) {
      return `Heute ist die Prüfung. ${openCount} offene ${openCount === 1 ? 'Thema wird' : 'Themen werden'} nicht mehr eingeplant; keine Karten fällig.`;
    }
    return 'Heute ist die Prüfung. Alle Themen sicher und keine Karten fällig.';
  }
  if (total === 0 && overview.cardsTotal === 0) {
    return 'Heute nichts Offenes – noch keine Themen oder Karten angelegt.';
  }
  return 'Heute nichts Offenes – alle Themen sicher und keine Karten fällig.';
}

/** The action for "Heute lernen", from today's plan or the weakest open topic. */
export function nextFinalExamAction(overview) {
  if (!overview?.exam) return { kind: 'none' };
  if (overview.learnTopic) {
    return {
      kind: 'topic',
      topic: overview.learnTopic,
      subjectId: overview.learnTopic.subjectId,
      subjectName:
        subjectNameOf(overview.learning, overview.learnTopic.subjectId) ||
        overview.subjectName ||
        'Fach',
    };
  }
  if (overview.learnCards?.length) {
    return {
      kind: 'cards',
      cards: overview.learnCards,
      subjectName: overview.subjectName || 'Alle Fächer',
    };
  }
  return { kind: 'none' };
}
