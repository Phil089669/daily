import { toMinutes, weekdayKey } from './dates.js';

function eventSourceLabel(event) {
  if (event.source === 'webuntis') return 'WebUntis';
  if (event.source === 'calendar') {
    return event.calendarName ? `Kalender · ${event.calendarName}` : 'Kalender';
  }
  return 'Eigener Termin';
}

/**
 * Merges fixed timetable lessons (for the weekday of `dateKey`), imported
 * WebUntis lessons for that date and appointments (local, calendar, exams) for
 * that date into one sorted agenda list.
 */
export function buildDayEvents(
  timetable,
  events,
  dateKey,
  today,
  nowMinutes,
  schoolLessons = [],
) {
  const dayKey = weekdayKey(dateKey);

  const lessons = dayKey
    ? (timetable[dayKey] || []).map((lesson) => ({
        id: `class-${lesson.id}`,
        title: lesson.subject,
        start: lesson.start,
        end: lesson.end || '',
        meta: lesson.room ? `Raum ${lesson.room}` : '',
        sourceLabel: 'Stundenplan',
        kind: 'class',
        editable: false,
      }))
    : [];

  const importedLessons = (Array.isArray(schoolLessons) ? schoolLessons : [])
    .filter((lesson) => lesson && lesson.date === dateKey && lesson.start)
    .map((lesson) => ({
      id: `school-${lesson.id}`,
      title: lesson.subject || 'Unterricht',
      start: lesson.start,
      end: lesson.end || '',
      meta: [lesson.room ? `Raum ${lesson.room}` : '', lesson.note || '']
        .filter(Boolean)
        .join(' · '),
      sourceLabel: 'WebUntis',
      kind: 'class',
      editable: false,
      cancelled: Boolean(lesson.cancelled),
    }));

  const appointments = (Array.isArray(events) ? events : [])
    .filter(
      (event) =>
        event &&
        (event.date === dateKey ||
          (event.allDay &&
            event.endDate &&
            event.date <= dateKey &&
            dateKey <= event.endDate)),
    )
    .map((event) => ({
      id: event.id,
      title: event.title,
      start: event.start || '00:00',
      end: event.end || '',
      allDay: Boolean(event.allDay),
      meta: event.note || '',
      sourceLabel: eventSourceLabel(event),
      kind: 'event',
      editable: event.source === 'local' || !event.source,
    }));

  const sorted = [...lessons, ...importedLessons, ...appointments].sort(
    (a, b) =>
      Number(Boolean(b.allDay)) - Number(Boolean(a.allDay)) ||
      toMinutes(a.start) - toMinutes(b.start) ||
      toMinutes(a.end || a.start) - toMinutes(b.end || b.start),
  );

  const relation = dateKey === today ? 'today' : dateKey < today ? 'past' : 'future';
  let nextFound = false;

  return sorted.map((item) => {
    const start = toMinutes(item.start);
    const end = item.end ? toMinutes(item.end) : start;
    let status = 'upcoming';

    if (relation === 'past') {
      status = 'past';
    } else if (item.allDay) {
      status = relation === 'today' ? 'live' : 'upcoming';
    } else if (relation === 'today') {
      if (end <= nowMinutes) status = 'past';
      else if (start <= nowMinutes && nowMinutes < end) status = 'live';
    }

    const isNext =
      relation !== 'past' && !item.allDay && !nextFound && status !== 'past' && !item.cancelled;
    if (isNext) nextFound = true;

    return { ...item, status, isNext };
  });
}
