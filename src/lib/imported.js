/**
 * Pure merge helpers for imported calendar and WebUntis data.
 * Imported entries carry `source` and an `externalId`; a new sync replaces the
 * previous entries of the same source, so nothing is duplicated and stable
 * ids keep reminders and checkmarks intact.
 */

const nowIso = () => new Date().toISOString();

/** Small deterministic hash so imported records get stable readable ids. */
function stableId(prefix, key) {
  let hash = 5381;
  const text = String(key || '');
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }
  return `${prefix}-${hash.toString(36)}`;
}

/** Replaces all imported calendar events with the freshly fetched list. */
export function mergeCalendarEvents(state, { events = [], calendarName = 'Kalender' } = {}) {
  const now = nowIso();
  const previous = new Map(
    (state.events || [])
      .filter((event) => event.source === 'calendar' && event.externalId)
      .map((event) => [event.externalId, event]),
  );

  const imported = [];
  for (const item of Array.isArray(events) ? events : []) {
    if (!item || !item.externalId || !item.date) continue;
    // A feed can list the same UID twice: keep the first entry only.
    if (imported.some((entry) => entry.externalId === item.externalId)) continue;
    const prev = previous.get(item.externalId);
    imported.push({
      id: prev?.id || stableId('event-cal', item.externalId),
      title: item.title || '(Kein Titel)',
      date: item.date,
      endDate: item.endDate || '',
      start: item.start || '00:00',
      end: item.end || '',
      allDay: Boolean(item.allDay),
      note: item.note || '',
      calendarId: item.calendarId || 'calendar-main',
      calendarName,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
      source: 'calendar',
      externalId: item.externalId,
    });
  }

  return {
    ...state,
    events: [...(state.events || []).filter((event) => event.source !== 'calendar'), ...imported],
  };
}

/** Replaces WebUntis lessons, exams, homework and absences with a fresh sync. */
export function mergeWebuntisData(state, data = {}) {
  const now = nowIso();

  const prevLessons = new Map(
    (state.schoolLessons || [])
      .filter((lesson) => lesson.externalId)
      .map((lesson) => [lesson.externalId, lesson]),
  );
  const schoolLessons = (Array.isArray(data.lessons) ? data.lessons : [])
    .filter((lesson) => lesson && lesson.externalId && lesson.date)
    .map((lesson) => {
      const prev = prevLessons.get(lesson.externalId);
      return {
        id: prev?.id || stableId('lesson-wu', lesson.externalId),
        externalId: lesson.externalId,
        date: lesson.date,
        start: lesson.start,
        end: lesson.end || '',
        subject: lesson.subject || 'Unterricht',
        room: lesson.room || '',
        cancelled: Boolean(lesson.cancelled),
        note: lesson.note || '',
        createdAt: prev?.createdAt || now,
        updatedAt: now,
        source: 'webuntis',
      };
    });

  const prevEvents = new Map(
    (state.events || [])
      .filter((event) => event.source === 'webuntis' && event.externalId)
      .map((event) => [event.externalId, event]),
  );
  const exams = (Array.isArray(data.exams) ? data.exams : [])
    .filter((exam) => exam && exam.externalId && exam.date)
    .map((exam) => {
      const prev = prevEvents.get(exam.externalId);
      return {
        id: prev?.id || stableId('event-wu', exam.externalId),
        title: exam.title || 'Arbeit',
        date: exam.date,
        start: exam.start || '08:00',
        end: exam.end || '',
        allDay: false,
        note: exam.note || '',
        calendarId: null,
        calendarName: 'WebUntis',
        createdAt: prev?.createdAt || now,
        updatedAt: now,
        source: 'webuntis',
        externalId: exam.externalId,
      };
    });

  const prevTasks = new Map(
    (state.tasks || [])
      .filter((task) => task.source === 'webuntis' && task.externalId)
      .map((task) => [task.externalId, task]),
  );
  const homework = (Array.isArray(data.homework) ? data.homework : [])
    .filter((task) => task && task.externalId && task.dueDate)
    .map((task) => {
      const prev = prevTasks.get(task.externalId);
      // Keep a checkmark the user set in Tagesklar; new homework uses the WebUntis state.
      const done = prev ? Boolean(prev.done) : Boolean(task.done);
      return {
        id: prev?.id || stableId('task-wu', task.externalId),
        title: task.title || 'Hausaufgabe',
        subject: task.subject || '',
        projectId: null,
        dueDate: task.dueDate,
        priority: 'normal',
        repeat: 'none',
        done,
        completedAt: done ? prev?.completedAt || now : null,
        createdAt: prev?.createdAt || now,
        updatedAt: now,
        source: 'webuntis',
        externalId: task.externalId,
      };
    });

  const prevAbsences = new Map(
    (state.absences || [])
      .filter((absence) => absence.externalId)
      .map((absence) => [absence.externalId, absence]),
  );
  const absences = (Array.isArray(data.absences) ? data.absences : [])
    .filter((absence) => absence && absence.externalId && absence.date)
    .map((absence) => {
      const prev = prevAbsences.get(absence.externalId);
      return {
        id: prev?.id || stableId('absence-wu', absence.externalId),
        externalId: absence.externalId,
        date: absence.date,
        endDate: absence.endDate || absence.date,
        start: absence.start || '',
        end: absence.end || '',
        excused: typeof absence.excused === 'boolean' ? absence.excused : null,
        reason: absence.reason || '',
        text: absence.text || '',
        source: 'webuntis',
      };
    });

  return {
    ...state,
    schoolLessons,
    absences,
    events: [...(state.events || []).filter((event) => event.source !== 'webuntis'), ...exams],
    tasks: [...(state.tasks || []).filter((task) => task.source !== 'webuntis'), ...homework],
  };
}

/** Removes all entries that came from one connected source. */
export function removeImportedSource(state, kind) {
  if (kind === 'calendar') {
    return {
      ...state,
      events: (state.events || []).filter((event) => event.source !== 'calendar'),
    };
  }
  if (kind === 'webuntis') {
    return {
      ...state,
      events: (state.events || []).filter((event) => event.source !== 'webuntis'),
      tasks: (state.tasks || []).filter((task) => task.source !== 'webuntis'),
      schoolLessons: [],
      absences: [],
    };
  }
  return state;
}
