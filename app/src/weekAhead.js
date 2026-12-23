/**
 * Public "Was steht diese Woche an": joins upcoming exams, open (weak) topics
 * and open tasks into one calm overview. Every entry appears only once:
 * - exams and tasks are deduplicated by id/refId and content key,
 * - weak topics are unique per subject and title,
 * - a study-plan task for a weak topic that is already shown as an open topic
 *   is left out of the task list (the topic is already in the overview).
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

export function buildWeekAhead(
  state,
  today,
  { days = 7, showLearning = true, showTasks = true } = {},
) {
  const rawState = state && typeof state === 'object' ? state : {};
  const safeToday = DATE_RE.test(String(today || '')) ? String(today) : toDateKey(new Date());
  const count = Math.max(1, Math.min(14, Math.round(Number(days) || 7)));
  const weekEnd = addDays(safeToday, count - 1);
  const rawLearning = rawState.learning && typeof rawState.learning === 'object' ? rawState.learning : {};
  const learning = withTopicStatuses(rawLearning, normalizeLearning(rawLearning));
  const subjects = Array.isArray(learning.subjects) ? learning.subjects : [];
  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
  const subjectNameFor = (subjectId, fallback = '') =>
    subjectById.get(subjectId)?.name || cleanLine(fallback, 80) || 'Fach';

  // 1. Upcoming exams within the next 7 days (unique by id/refId).
  const exams = [];
  const examKeys = new Set();
  const examTitleKeys = new Set();
  if (showLearning) {
    const all = getAllExams({ ...rawState, learning: rawLearning });
    for (const exam of all) {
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
  const examSubjectIds = new Set(exams.map((exam) => exam.subjectId).filter(Boolean));

  // 2. Open weak topics, unique per subject and title.
  const topics = [];
  const openTopicKeys = new Set();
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
      if (openTopicKeys.has(key)) continue;
      openTopicKeys.add(key);
      topics.push({ ...topic, key: `topic:${key}` });
    }
  }

  // 3. Open tasks due up to the end of this week (overdue included).
  const tasks = [];
  const seenTaskIds = new Set();
  const seenTaskKeys = new Set();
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
      if (plan && topicText && topicText !== 'Alle Themen') {
        const topicMatchKey = `${subjectId}|${normKey(topicText)}`;
        if (openTopicKeys.has(topicMatchKey)) {
          skippedPlanTopicDuplicates += 1;
          continue;
        }
      }
      if (!plan && examTitleKeys.has(`${subjectId}|${normKey(title)}|${date}`)) continue;
      const dupKey = `${subjectId}|${normKey(title)}|${date}|${plan ? planKind || 'plan' : 'task'}`;
      if (seenTaskKeys.has(dupKey)) continue;
      if (id) seenTaskIds.add(id);
      seenTaskKeys.add(dupKey);
      const kindLabel = plan
        ? planKind === 'review'
          ? 'Wiederholung'
          : planKind === 'final'
            ? 'Alles wiederholen'
            : 'Lernen'
        : 'Aufgabe';
      tasks.push({
        key: `task:${id || dupKey}`,
        id: id || dupKey,
        title,
        subjectId,
        subjectName: subjectId ? subjectNameFor(subjectId, task.subject || '') : cleanLine(task.subject, 80),
        dueDate: date,
        daysUntil: dayDiff(date, safeToday),
        overdue: date < safeToday,
        plan,
        planKind,
        kindLabel,
      });
    }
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
  };
}
