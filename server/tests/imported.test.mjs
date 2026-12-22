import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeCalendarEvents,
  mergeWebuntisData,
  removeImportedSource,
} from '../../src/lib/imported.js';
import { buildDayEvents } from '../../src/lib/dayEvents.js';

function baseState() {
  return {
    schemaVersion: 1,
    meta: { sampleData: false },
    sync: { revision: 0 },
    events: [
      {
        id: 'local-1',
        title: 'Eigener Termin',
        date: '2026-12-22',
        start: '18:00',
        end: '19:00',
        source: 'local',
        externalId: null,
      },
    ],
    tasks: [
      {
        id: 'local-task',
        title: 'Lokale Aufgabe',
        subject: '',
        dueDate: '2026-12-22',
        priority: 'normal',
        repeat: 'none',
        done: false,
        source: 'local',
        externalId: null,
      },
    ],
    timetable: { mon: [], tue: [], wed: [], thu: [], fri: [] },
    schoolLessons: [],
    absences: [],
    projects: [],
    priorities: {},
  };
}

test('calendar merge replaces previous imports, keeps ids and drops removed entries', () => {
  const payload = {
    calendarName: 'Schule',
    events: [
      {
        externalId: 'ics:a:2026-12-22',
        title: 'Elternabend',
        date: '2026-12-22',
        start: '16:30',
        end: '18:00',
        allDay: false,
        note: 'Aula',
      },
      {
        externalId: 'ics:b:2026-12-23',
        title: 'Studienfahrt',
        date: '2026-12-23',
        start: '00:00',
        end: '',
        allDay: true,
        note: '',
      },
      // Duplicate externalId in the same feed must not create two entries.
      {
        externalId: 'ics:a:2026-12-22',
        title: 'Elternabend doppelt',
        date: '2026-12-22',
        start: '16:30',
        end: '18:00',
      },
    ],
  };

  let state = mergeCalendarEvents(baseState(), payload);
  const calendarEvents = state.events.filter((event) => event.source === 'calendar');
  assert.equal(calendarEvents.length, 2);
  assert.equal(state.events.filter((event) => event.source === 'local').length, 1);
  const evening = calendarEvents.find((event) => event.externalId === 'ics:a:2026-12-22');
  assert.equal(evening.title, 'Elternabend');
  assert.equal(evening.calendarName, 'Schule');
  assert.equal(evening.calendarId, 'calendar-main');
  assert.match(evening.id, /^event-cal-/);

  // A second sync with the same data must not duplicate anything and keeps ids.
  const idsBefore = calendarEvents.map((event) => event.id).sort();
  state = mergeCalendarEvents(state, payload);
  const again = state.events.filter((event) => event.source === 'calendar');
  assert.equal(again.length, 2);
  assert.deepEqual(again.map((event) => event.id).sort(), idsBefore);

  // Changed title updates; a removed feed entry disappears.
  state = mergeCalendarEvents(state, {
    calendarName: 'Schule',
    events: [
      {
        externalId: 'ics:a:2026-12-22',
        title: 'Elternabend (neu)',
        date: '2026-12-22',
        start: '17:00',
        end: '18:30',
        allDay: false,
        note: '',
      },
    ],
  });
  const updated = state.events.filter((event) => event.source === 'calendar');
  assert.equal(updated.length, 1);
  assert.equal(updated[0].id, evening.id);
  assert.equal(updated[0].title, 'Elternabend (neu)');
  assert.equal(updated[0].start, '17:00');
  assert.equal(state.events.some((event) => event.externalId === 'ics:b:2026-12-23'), false);
});

test('multi-day all-day events cover every day and never trigger reminders', async () => {
  const { findDueReminders } = await import('../../src/lib/reminders.js');
  const state = mergeCalendarEvents(baseState(), {
    calendarName: 'Schule',
    events: [
      {
        externalId: 'ics:ferien:2026-12-23',
        title: 'Ferien',
        date: '2026-12-23',
        endDate: '2026-12-25',
        start: '00:00',
        end: '',
        allDay: true,
      },
    ],
  });
  const imported = state.events.find((event) => event.source === 'calendar');
  assert.equal(imported.endDate, '2026-12-25');

  const day = (key) => buildDayEvents({}, state.events, key, '2026-12-21', 12 * 60, []);
  assert.equal(day('2026-12-21').length, 0);
  assert.equal(day('2026-12-22').some((item) => item.title === 'Ferien'), false);
  assert.equal(day('2026-12-23').length, 1);
  assert.equal(day('2026-12-25').length, 1);
  assert.equal(day('2026-12-25')[0].title, 'Ferien');
  assert.equal(day('2026-12-25')[0].allDay, true);
  assert.equal(day('2026-12-26').length, 0);

  const midnight = new Date(2026, 11, 23, 0, 0);
  assert.deepEqual(findDueReminders(state.events, midnight, 15, new Set()), []);
  const timed = [{ id: 't1', title: 'Abend', date: '2026-12-23', start: '00:05' }];
  assert.equal(findDueReminders(timed, midnight, 15, new Set()).length, 1);
});

test('WebUntis merge adds lessons, exams, homework and absences without duplicates', () => {
  const data = {
    lessons: [
      {
        externalId: 'webuntis:lesson:9001:2026-12-22:08:00',
        date: '2026-12-22',
        start: '08:00',
        end: '08:45',
        subject: 'Mathematik',
        room: 'B204',
        cancelled: false,
        note: '',
      },
      {
        externalId: 'webuntis:lesson:9002:2026-12-22:09:00',
        date: '2026-12-22',
        start: '09:00',
        end: '09:45',
        subject: 'Deutsch',
        room: 'A112',
        cancelled: true,
        note: 'Entfall',
      },
    ],
    exams: [
      {
        externalId: 'webuntis:exam:7001',
        title: 'Arbeit: Mathematik – 2. Klassenarbeit',
        date: '2026-12-23',
        start: '08:00',
        end: '09:45',
        note: 'Klassenarbeit · B204',
      },
    ],
    homework: [
      {
        externalId: 'webuntis:hw:501',
        title: 'Arbeitsblatt 5 lösen',
        subject: 'Mathematik',
        dueDate: '2026-12-23',
        done: false,
        note: '',
      },
      {
        externalId: 'webuntis:hw:502',
        title: 'Vokabeln wiederholen',
        subject: 'Deutsch',
        dueDate: '2026-12-24',
        done: true,
        note: '',
      },
    ],
    absences: [
      {
        externalId: 'webuntis:absence:77',
        date: '2026-12-18',
        endDate: '2026-12-18',
        start: '08:00',
        end: '09:35',
        excused: true,
        reason: 'Krank',
        text: '',
      },
    ],
  };

  let state = mergeWebuntisData(baseState(), data);
  assert.equal(state.schoolLessons.length, 2);
  assert.ok(state.schoolLessons.every((lesson) => lesson.source === 'webuntis'));
  assert.equal(state.absences.length, 1);
  assert.equal(state.absences[0].excused, true);

  const exam = state.events.find((event) => event.source === 'webuntis');
  assert.ok(exam);
  assert.equal(exam.id.startsWith('event-wu-'), true);
  assert.equal(exam.calendarName, 'WebUntis');
  assert.equal(state.events.filter((event) => event.source === 'local').length, 1);

  const hw = state.tasks.filter((task) => task.source === 'webuntis');
  assert.equal(hw.length, 2);
  assert.equal(state.tasks.filter((task) => task.source === 'local').length, 1);
  const mathTask = hw.find((task) => task.externalId === 'webuntis:hw:501');
  assert.equal(mathTask.subject, 'Mathematik');
  assert.equal(mathTask.dueDate, '2026-12-23');
  assert.equal(mathTask.done, false);
  const vocabTask = hw.find((task) => task.externalId === 'webuntis:hw:502');
  assert.equal(vocabTask.done, true);

  // The user checks off a homework task in Tagesklar: a new sync keeps that state.
  state = {
    ...state,
    tasks: state.tasks.map((task) =>
      task.externalId === 'webuntis:hw:501'
        ? { ...task, done: true, completedAt: '2026-12-22T10:00:00.000Z' }
        : task,
    ),
  };
  const lessonIds = state.schoolLessons.map((lesson) => lesson.id).sort();
  state = mergeWebuntisData(state, data);
  assert.equal(state.schoolLessons.length, 2);
  assert.deepEqual(state.schoolLessons.map((lesson) => lesson.id).sort(), lessonIds);
  assert.equal(state.tasks.filter((task) => task.source === 'webuntis').length, 2);
  assert.equal(state.events.filter((event) => event.source === 'webuntis').length, 1);
  const keptDone = state.tasks.find((task) => task.externalId === 'webuntis:hw:501');
  assert.equal(keptDone.done, true);
  assert.equal(keptDone.completedAt, '2026-12-22T10:00:00.000Z');

  // Empty result (e.g. holidays): imported entries are removed, local ones stay.
  state = mergeWebuntisData(state, { lessons: [], exams: [], homework: [], absences: [] });
  assert.equal(state.schoolLessons.length, 0);
  assert.equal(state.absences.length, 0);
  assert.equal(state.tasks.filter((task) => task.source === 'webuntis').length, 0);
  assert.equal(state.events.filter((event) => event.source === 'webuntis').length, 0);
  assert.equal(state.tasks.filter((task) => task.source === 'local').length, 1);
  assert.equal(state.events.filter((event) => event.source === 'local').length, 1);
});

test('removing a source only removes its own imported entries', () => {
  let state = baseState();
  state = mergeCalendarEvents(state, {
    calendarName: 'Familie',
    events: [
      {
        externalId: 'ics:x:2026-12-22',
        title: 'Kalendertermin',
        date: '2026-12-22',
        start: '10:00',
        end: '11:00',
      },
    ],
  });
  state = mergeWebuntisData(state, {
    lessons: [
      {
        externalId: 'webuntis:lesson:1',
        date: '2026-12-22',
        start: '08:00',
        end: '08:45',
        subject: 'Physik',
        room: 'P101',
      },
    ],
    exams: [
      {
        externalId: 'webuntis:exam:70',
        title: 'Arbeit: Physik',
        date: '2026-12-25',
        start: '08:00',
        end: '09:45',
      },
    ],
    homework: [
      {
        externalId: 'webuntis:hw:9',
        title: 'Aufgabe',
        subject: 'Physik',
        dueDate: '2026-12-23',
        done: false,
      },
    ],
    absences: [],
  });

  const withoutCalendar = removeImportedSource(state, 'calendar');
  assert.equal(withoutCalendar.events.some((event) => event.source === 'calendar'), false);
  assert.equal(withoutCalendar.events.some((event) => event.source === 'webuntis'), true);
  assert.equal(withoutCalendar.schoolLessons.length, 1);

  const withoutWebuntis = removeImportedSource(state, 'webuntis');
  assert.equal(withoutWebuntis.schoolLessons.length, 0);
  assert.equal(withoutWebuntis.tasks.some((task) => task.source === 'webuntis'), false);
  assert.equal(withoutWebuntis.events.some((event) => event.source === 'webuntis'), false);
  assert.equal(withoutWebuntis.events.some((event) => event.source === 'calendar'), true);
  assert.equal(withoutWebuntis.tasks.some((task) => task.source === 'local'), true);
});

test('day agenda merges weekly, imported and calendar entries with clear sources', () => {
  const timetable = {
    tue: [{ id: 'tue-1', subject: 'Mathematik', room: 'B204', start: '08:00', end: '08:45' }],
  };
  const schoolLessons = [
    {
      id: 'lesson-wu-1',
      date: '2026-12-22',
      start: '09:00',
      end: '09:45',
      subject: 'Physik',
      room: 'P101',
      cancelled: false,
      source: 'webuntis',
    },
    {
      id: 'lesson-wu-2',
      date: '2026-12-22',
      start: '10:00',
      end: '10:45',
      subject: 'Sport',
      room: '',
      cancelled: true,
      source: 'webuntis',
    },
  ];
  const events = [
    {
      id: 'cal-1',
      title: 'Studienfahrt',
      date: '2026-12-22',
      start: '00:00',
      end: '',
      allDay: true,
      source: 'calendar',
      calendarName: 'Schule',
    },
    {
      id: 'wu-exam',
      title: 'Arbeit: Physik',
      date: '2026-12-22',
      start: '11:00',
      end: '12:00',
      source: 'webuntis',
    },
    {
      id: 'local-1',
      title: 'Fußball',
      date: '2026-12-22',
      start: '18:00',
      end: '19:00',
      source: 'local',
    },
    { id: 'other-day', title: 'Morgen', date: '2026-12-23', start: '09:00', source: 'local' },
  ];

  const agenda = buildDayEvents(timetable, events, '2026-12-22', '2026-12-22', 7 * 60, schoolLessons);
  assert.deepEqual(
    agenda.map((item) => item.title),
    ['Studienfahrt', 'Mathematik', 'Physik', 'Sport', 'Arbeit: Physik', 'Fußball'],
  );
  assert.equal(agenda[0].allDay, true);
  assert.equal(agenda[0].sourceLabel, 'Kalender · Schule');
  assert.equal(agenda[0].editable, false);
  assert.equal(agenda[1].sourceLabel, 'Stundenplan');
  assert.equal(agenda[2].sourceLabel, 'WebUntis');
  assert.equal(agenda[2].editable, false);
  assert.equal(agenda[3].cancelled, true);
  // Mathematik at 08:00 is the next item; a cancelled lesson is never "next".
  assert.equal(agenda[1].isNext, true);
  assert.equal(agenda[2].isNext, false);
  assert.equal(agenda[3].isNext, false);
  assert.equal(agenda[4].sourceLabel, 'WebUntis');
  assert.equal(agenda[4].isNext, false);
  assert.equal(agenda[5].editable, true);
  assert.equal(agenda[5].sourceLabel, 'Eigener Termin');

  // If the first upcoming lesson is cancelled, the next real item is "next".
  const onlyCancelled = buildDayEvents(
    {},
    [{ id: 'exam-2', title: 'Arbeit: Physik', date: '2026-12-22', start: '11:00', end: '12:00', source: 'webuntis' }],
    '2026-12-22',
    '2026-12-22',
    7 * 60,
    [schoolLessons[1]],
  );
  assert.equal(onlyCancelled.length, 2);
  assert.equal(onlyCancelled[0].cancelled, true);
  assert.equal(onlyCancelled[0].isNext, false);
  assert.equal(onlyCancelled[1].title, 'Arbeit: Physik');
  assert.equal(onlyCancelled[1].isNext, true);
});
