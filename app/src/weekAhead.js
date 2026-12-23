/**
 * Public "Was steht diese Woche an": joins upcoming exams, open (weak) topics,
 * readiness recommendations and open tasks into one calm overview. Every entry
 * appears only once:
 * - exams and tasks are deduplicated by id/refId and content key,
 * - weak topics are unique per subject and title; readiness recommendations
 *   are merged into the same list instead of adding another topic block,
 * - a study-plan task for a listed topic is left out of the task list and its
 *   start action is attached to that topic instead,
 * - a task duplicating an exam title/subject/date is left out.
 */
import { addDays, dayDiff, toDateKey } from '../../src/lib/dates.js';
import { getAllExams, examDisplayTitle, examTypeLabel, normalizeLearning } from '../../src/lib/learning.js';
import { PRIORITY_ORDER } from '../../src/lib/format.js';
import {
  TOPIC_STATUS_LABELS,
  allTopics,
  isWeakTopicStatus,
  normalizeTopicStatus,
  topicStatusRank,
  withTopicStatuses,
} from './topicList.js';
import { isStudyPlanTask } from './studyPlan.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const cleanLine = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const normKey = (value) => cleanLine(value, 120).toLowerCase();

function recommendationInfo(rec) {
  if (!rec || typeof rec !== 'object') return null;
  const subjectId = cleanLine(rec.subjectId, 80);
  const topic = cleanLine(rec.topic, 110);
  if (!topic) return null;
  return {
    key: cleanLine(rec.key, 160) || `${subjectId}|${normKey(topic)}`,
    subjectId,
    subjectName: cleanLine(rec.subjectName, 80),
    topic,
    percent: rec.percent ?? null,
    gap: rec.gap ?? null,
    reason: cleanLine(rec.reason, 180),
    inPlan: rec.inPlan === true,
    status: ['safe', 'unsure', 'cannot'].includes(rec.status) ? rec.status : '',
    statusLabel: cleanLine(rec.statusLabel, 40),
  };
}

export function buildWeekAhead(
  state,
  today,
  { days = 7, showLearning = true, showTasks = true, recommendations = [] } = {},
) {
  const rawState = state && typeof state === 'object' ? state : {};
  const safeToday = DATE_RE.test(String(today || '')) ? String(today) : toDateKey(new Date());
  const count = Math.max(1, Math.min(14, Math.round(Number(days) || 7)));
  const weekEnd = addDays(safeToday, count - 1);
  const rawLearning = rawState.learning && typeof rawState.learning === 'object' ? rawState.learning : {};
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const subjects = Array.isArray(learning.subjects) ? learning.subjects : [];
  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
  const planById = new Map(
    (Array.isArray(learning.plans) ? learning.plans : [])
      .filter((plan) => plan && plan.id)
      .map((plan) => [plan.id, plan]),
  );
  const subjectNameFor = (subjectId, fallback = '') =>
    subjectById.get(subjectId)?.name || cleanLine(fallback, 80) || 'Fach';

  // 1. Upcoming exams within the next 7 days (unique by id/refId), plus the
  // next exam beyond the week so its countdown stays reachable on the page.
  const allExams = showLearning ? getAllExams({ ...rawState, learning: rawLearning }) : [];
  const exams = [];
  const examKeys = new Set();
  const examTitleKeys = new Set();
  if (showLearning) {
    for (const exam of allExams) {
      const date = cleanLine(exam?.date, 10);
      if (!DATE_RE.test(date) || date < safeToday || date > weekEnd) continue;
      const ids = [exam.id, exam.refId].map((value) => cleanLine(value, 100)).filter(Boolean);
      if (ids.some((id) => examKeys.has(id))) continue;
      const title = cleanLine(examDisplayTitle(exam, subjectById.get(exam.subjectId)?.name || ''), 110) || 'Arbeit';
      const subjectId = cleanLine(exam.subjectId, 80);
      const key = ids[0] || `${subjectId}|${date}|${normKey(title)}`;
      ids.forEach((id) => examKeys.add(id));
      examKeys.add(key);
      examTitleKeys.add(`${subjectId}|${normKey(title)}|${date}`);
      exams.push({
        key: `exam:${key}`,
        id: ids[0] || key,
        title,
        subjectId,
        subjectName: subjectNameFor(subjectId, exam.subjectName || ''),
        date,
        daysUntil: dayDiff(date, safeToday),
        type: cleanLine(exam.type, 30),
        typeLabel: examTypeLabel(exam.type),
        imported: exam.imported === true,
      });
    }
    exams.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.title.localeCompare(b.title, 'de') ||
        a.subjectName.localeCompare(b.subjectName, 'de'),
    );
  }
  let laterExam = null;
  if (showLearning) {
    const outside = [];
    for (const exam of allExams) {
      const date = cleanLine(exam?.date, 10);
      if (!DATE_RE.test(date) || date <= weekEnd) continue;
      const title = cleanLine(examDisplayTitle(exam, subjectById.get(exam.subjectId)?.name || ''), 110) || 'Arbeit';
      outside.push({
        title,
        subjectName: subjectNameFor(exam.subjectId, exam.subjectName || ''),
        date,
        daysUntil: dayDiff(date, safeToday),
      });
    }
    outside.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.title.localeCompare(b.title, 'de') ||
        a.subjectName.localeCompare(b.subjectName, 'de'),
    );
    laterExam = outside[0] || null;
  }
  const examSubjectIds = new Set(exams.map((exam) => exam.subjectId).filter(Boolean));

  // 2. Open weak topics, unique per subject and title, merged with readiness
  // recommendations so their actions live in this overview instead of a
  // second topic block on the start page.
  let topics = [];
  const topicKeys = new Set();
  if (showLearning) {
    const subjectOrder = new Map(subjects.map((subject, index) => [subject.id, index]));
    const weak = allTopics(learning)
      .filter((topic) => subjectById.has(topic.subjectId) && isWeakTopicStatus(topic.status))
      .map((topic) => {
        const status = normalizeTopicStatus(topic.status);
        const subjectId = topic.subjectId;
        return {
          id: topic.id,
          title: topic.title,
          subjectId,
          subjectName: subjectNameFor(subjectId),
          status,
          statusLabel: TOPIC_STATUS_LABELS[status] || TOPIC_STATUS_LABELS.unsure,
          hasExamThisWeek: examSubjectIds.has(subjectId),
          recommended: false,
          recommendation: null,
          planTask: null,
        };
      })
      .sort(
        (a, b) =>
          Number(b.hasExamThisWeek) - Number(a.hasExamThisWeek) ||
          topicStatusRank(a.status) - topicStatusRank(b.status) ||
          (subjectOrder.get(a.subjectId) ?? 99) - (subjectOrder.get(b.subjectId) ?? 99) ||
          a.title.localeCompare(b.title, 'de'),
      );
    for (const topic of weak) {
      const key = `${topic.subjectId}|${normKey(topic.title)}`;
      if (topicKeys.has(key)) continue;
      topicKeys.add(key);
      topics.push({ ...topic, key: `topic:${key}` });
    }

    const recByKey = new Map();
    for (const raw of Array.isArray(recommendations) ? recommendations : []) {
      const rec = recommendationInfo(raw);
      if (!rec) continue;
      const key = `${rec.subjectId}|${normKey(rec.topic)}`;
      if (!recByKey.has(key)) recByKey.set(key, rec);
    }
    if (recByKey.size) {
      topics = topics.map((topic) => {
        const rec = recByKey.get(`${topic.subjectId}|${normKey(topic.title)}`);
        if (!rec) return topic;
        return {
          ...topic,
          recommended: true,
          recommendation: rec,
          hasExamThisWeek: topic.hasExamThisWeek || examSubjectIds.has(rec.subjectId),
        };
      });
      for (const [key, rec] of recByKey) {
        if (topicKeys.has(key)) continue;
        topicKeys.add(key);
        topics.push({
          key: `topic:${key}`,
          id: `rec-${key}`,
          title: rec.topic,
          subjectId: rec.subjectId,
          subjectName: subjectNameFor(rec.subjectId, rec.subjectName),
          status: rec.status || '',
          statusLabel:
            rec.statusLabel ||
            (rec.status ? TOPIC_STATUS_LABELS[rec.status] : 'Empfohlen'),
          hasExamThisWeek: examSubjectIds.has(rec.subjectId),
          recommended: true,
          recommendation: rec,
          planTask: null,
        });
      }
    }
  }

  // 3. Open tasks due up to the end of this week (overdue included).
  const tasks = [];
  const seenTaskIds = new Set();
  const seenTaskKeys = new Set();
  const topicPlanTasks = new Map();
  let skippedPlanTopicDuplicates = 0;
  if (showTasks) {
    const rawTasks = Array.isArray(rawState.tasks) ? rawState.tasks : [];
    const candidates = rawTasks
      .filter(
        (task) =>
          task &&
          task.done !== true &&
          DATE_RE.test(String(task.dueDate || '')) &&
          String(task.dueDate) <= weekEnd,
      )
      .map((task) => ({
        task,
        title: cleanLine(task.title, 120),
        date: cleanLine(task.dueDate, 10),
        priority: PRIORITY_ORDER[task.priority] ?? 9,
      }))
      .filter((entry) => entry.title && DATE_RE.test(entry.date))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.priority - b.priority ||
          a.title.localeCompare(b.title, 'de'),
      );
    for (const { task, title, date } of candidates) {
      const id = cleanLine(task.id, 100);
      if (id && seenTaskIds.has(id)) continue;
      const subjectId = cleanLine(task.subjectId, 80);
      const plan = isStudyPlanTask(task);
      const planKind = cleanLine(task.planKind, 20);
      const topicText = cleanLine(task.topic, 90);
      const planId = cleanLine(task.planId, 100);
      const planEntryId = cleanLine(task.planEntryId, 100);
      const planRecord = planId ? planById.get(planId) : null;
      const entryKind = planKind === 'review' || planKind === 'final' ? planKind : 'learn';
      const planInfo = {
        id: id || `${subjectId}|${normKey(title)}|${date}`,
        planId,
        planEntryId,
        entryId: planEntryId,
        subjectId,
        subjectName: subjectId ? subjectNameFor(subjectId, task.subject || '') : cleanLine(task.subject, 80),
        examId: planRecord?.examId || '',
        title,
        topic: topicText,
        kind: entryKind,
        planKind: planKind || entryKind,
        minutes: Math.max(0, Math.min(180, Math.round(Number(task.minutes) || 0))),
        step: Math.max(0, Math.min(9, Math.round(Number(task.step) || 0))),
        dueDate: date,
      };
      if (plan && topicText && topicText !== 'Alle Themen') {
        const topicMatchKey = `${subjectId}|${normKey(topicText)}`;
        if (topicKeys.has(topicMatchKey)) {
          skippedPlanTopicDuplicates += 1;
          const list = topicPlanTasks.get(topicMatchKey) || [];
          if (!list.some((item) => item.planEntryId === planInfo.planEntryId)) list.push(planInfo);
          topicPlanTasks.set(topicMatchKey, list);
          continue;
        }
      }
      if (!plan && examTitleKeys.has(`${subjectId}|${normKey(title)}|${date}`)) continue;
      const dupKey = `${subjectId}|${normKey(title)}|${date}|${plan ? planKind || 'plan' : 'task'}`;
      if (seenTaskKeys.has(dupKey)) continue;
      if (id) seenTaskIds.add(id);
      seenTaskKeys.add(dupKey);
      const kindLabel = plan
        ? entryKind === 'review'
          ? 'Wiederholung'
          : entryKind === 'final'
            ? 'Alles wiederholen'
            : 'Lernen'
        : 'Aufgabe';
      tasks.push({
        key: `task:${id || dupKey}`,
        ...planInfo,
        id: id || dupKey,
        dueDate: date,
        daysUntil: dayDiff(date, safeToday),
        overdue: date < safeToday,
        plan,
        kindLabel,
      });
    }
  }
  if (topicPlanTasks.size) {
    topics = topics.map((topic) => {
      const planTasks = topicPlanTasks.get(`${topic.subjectId}|${normKey(topic.title)}`) || [];
      return planTasks.length
        ? { ...topic, planTask: planTasks[0], planTasks }
        : topic;
    });
  }

  const counts = {
    exams: exams.length,
    topics: topics.length,
    tasks: tasks.length,
  };
  const total = counts.exams + counts.topics + counts.tasks;
  const summary = total
    ? `Diese Woche: ${counts.exams} ${counts.exams === 1 ? 'Prüfung' : 'Prüfungen'}, ${counts.topics} offene ${counts.topics === 1 ? 'Thema' : 'Themen'} und ${counts.tasks} ${counts.tasks === 1 ? 'Aufgabe' : 'Aufgaben'}.`
    : 'Diese Woche steht nichts Offenes an.';
  return {
    weekStart: safeToday,
    weekEnd,
    days: count,
    exams,
    topics,
    tasks,
    counts,
    total,
    empty: total === 0,
    summary,
    skippedPlanTopicDuplicates,
    laterExam,
  };
}
