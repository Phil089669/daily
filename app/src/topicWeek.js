/**
 * Weekly plan derived from the subject topic list.
 *
 * Weak topics ("kann ich nicht" before "unsicher") land on the first days.
 * The plan is computed from local data only, so it updates immediately when a
 * status, order or topic changes and is the same after a backup import.
 */
import { addDays, fromDateKey, formatShortDate, relativeDayLabel, toDateKey } from '../../src/lib/dates.js';
import {
  getSubjectTopics,
  isWeakTopicStatus,
  normalizeTopicStatus,
  topicStatusLabel,
  topicStatusRank,
} from './topicList.js';

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TOPIC_WEEK_MAX_PER_DAY = 3;

export function topicWeekOrder(topics) {
  return (Array.isArray(topics) ? topics : [])
    .map((topic, index) => ({ topic, index }))
    .sort(
      (a, b) =>
        topicStatusRank(normalizeTopicStatus(a.topic.status)) -
          topicStatusRank(normalizeTopicStatus(b.topic.status)) ||
        a.index - b.index,
    )
    .map((item) => item.topic);
}

export function buildTopicWeekPlan(learning, subjectId, today = '', { days = 7 } = {}) {
  const count = Math.max(1, Math.min(14, Math.round(Number(days) || 7)));
  const startDate = DATE_RE.test(String(today || '')) ? String(today) : toDateKey(new Date());
  const ordered = topicWeekOrder(getSubjectTopics(learning, subjectId));
  const scheduled = ordered.slice(0, count * TOPIC_WEEK_MAX_PER_DAY);
  const backlog = ordered.slice(count * TOPIC_WEEK_MAX_PER_DAY);
  const doneCount = scheduled.filter((topic) => normalizeTopicStatus(topic.status) === 'safe').length;
  const progress = {
    total: scheduled.length,
    done: doneCount,
    percent: scheduled.length ? Math.round((doneCount / scheduled.length) * 100) : 0,
    text: scheduled.length
      ? `Diese Woche sind ${doneCount} von ${scheduled.length} geplanten Themen geschafft.`
      : 'Für diese Woche sind keine Themen geplant.',
  };
  const base = Math.floor(scheduled.length / count);
  const extra = scheduled.length % count;
  let cursor = 0;
  const weekDays = Array.from({ length: count }, (_, index) => {
    const date = addDays(startDate, index);
    const relative = relativeDayLabel(date, startDate) || '';
    const weekday = WEEKDAYS[fromDateKey(date).getDay()];
    const size = Math.min(TOPIC_WEEK_MAX_PER_DAY, base + (index < extra ? 1 : 0));
    const topics = scheduled.slice(cursor, cursor + size).map((topic) => ({
      id: topic.id,
      title: topic.title,
      status: normalizeTopicStatus(topic.status),
      statusLabel: topicStatusLabel(topic.status),
    }));
    cursor += topics.length;
    return {
      date,
      weekday,
      dateLabel: formatShortDate(date),
      relative,
      label: `${weekday}, ${formatShortDate(date)}`,
      isToday: index === 0,
      topics,
    };
  });
  return {
    subjectId: subjectId || '',
    startDate,
    endDate: addDays(startDate, count - 1),
    days: weekDays,
    ordered,
    backlog,
    hasTopics: ordered.length > 0,
    totalTopics: ordered.length,
    scheduledCount: scheduled.length,
    progress,
    weakest: ordered.find((topic) => isWeakTopicStatus(topic.status)) || null,
  };
}
