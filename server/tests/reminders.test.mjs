import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REMINDERS,
  normalizeReminders,
  normalizeReminderTime,
} from '../../src/data/settings.js';
import {
  findDueReminderItems,
  findDueReminders,
  isQuietTime,
  isReminderStillRelevant,
  reminderKey,
  shiftOutOfQuiet,
} from '../../src/lib/reminders.js';
import { buildDayEvents } from '../../src/lib/dayEvents.js';
import {
  appointmentDisplayDate,
  appointmentSourceLabel,
  nextAppointment,
  selectNowAgenda,
  summarizeLearningToday,
  tradingGlance,
} from '../../src/lib/today.js';

const at = (day, hour, minute) => new Date(2026, 11, day, hour, minute, 0, 0);
const event = (overrides = {}) => ({
  id: 'ev-1',
  title: 'Zahnarzt',
  date: '2026-12-22',
  start: '10:00',
  end: '10:30',
  allDay: false,
  source: 'local',
  ...overrides,
});
const task = (overrides = {}) => ({
  id: 'task-1',
  title: 'Mathe üben',
  dueDate: '2026-12-22',
  done: false,
  priority: 'normal',
  subject: 'Mathe',
  ...overrides,
});
const learningWithExam = () => ({
  subjects: [{ id: 's1', name: 'Mathe' }],
  exams: [
    {
      id: 'e1',
      title: 'Arbeit: Mathe',
      subjectId: 's1',
      date: '2026-12-24',
      type: 'klassenarbeit',
    },
  ],
});

test('reminder settings normalize defaults, invalid values and legacy shape', () => {
  assert.deepEqual(normalizeReminders(undefined), DEFAULT_REMINDERS);
  assert.deepEqual(normalizeReminders({}), DEFAULT_REMINDERS);
  assert.equal(DEFAULT_REMINDERS.eventLeadMinutes, 15);
  assert.equal(DEFAULT_REMINDERS.taskTime, '09:00');
  assert.equal(DEFAULT_REMINDERS.learnTime, '17:00');
  assert.equal(DEFAULT_REMINDERS.quietStart, '22:00');
  assert.equal(DEFAULT_REMINDERS.quietEnd, '07:00');

  const legacy = normalizeReminders({ enabled: false, leadMinutes: 30 });
  assert.equal(legacy.enabled, false);
  assert.equal(legacy.eventLeadMinutes, 30);
  assert.equal(legacy.tasksEnabled, true);
  assert.equal(legacy.learnEnabled, true);
  assert.equal(legacy.quietEnabled, true);

  const cleaned = normalizeReminders({
    enabled: 'ja',
    eventLeadMinutes: 12,
    taskTime: '25:99',
    learnTime: '7:5',
    quietStart: '21:30',
    quietEnd: '06:15',
    tasksEnabled: false,
  });
  assert.equal(cleaned.enabled, true);
  assert.equal(cleaned.eventLeadMinutes, 15);
  assert.equal(cleaned.taskTime, '09:00');
  assert.equal(cleaned.learnTime, '17:00');
  assert.equal(cleaned.quietStart, '21:30');
  assert.equal(cleaned.quietEnd, '06:15');
  assert.equal(cleaned.tasksEnabled, false);
  assert.equal(normalizeReminderTime('07:05'), '07:05');
  assert.equal(normalizeReminderTime(' 18:45 '), '18:45');
});

test('quiet hours work across midnight and open-ended day ranges', () => {
  const prefs = normalizeReminders({});
  assert.equal(isQuietTime(23 * 60, prefs), true);
  assert.equal(isQuietTime(0, prefs), true);
  assert.equal(isQuietTime(6 * 60 + 59, prefs), true);
  assert.equal(isQuietTime(7 * 60, prefs), false);
  assert.equal(isQuietTime(21 * 60 + 59, prefs), false);

  const afternoon = normalizeReminders({ quietStart: '13:00', quietEnd: '15:00' });
  assert.equal(isQuietTime(13 * 60, afternoon), true);
  assert.equal(isQuietTime(14 * 60 + 59, afternoon), true);
  assert.equal(isQuietTime(15 * 60, afternoon), false);

  const same = normalizeReminders({ quietStart: '22:00', quietEnd: '22:00' });
  assert.equal(isQuietTime(22 * 60, same), false);

  const disabled = normalizeReminders({ quietEnabled: false });
  assert.equal(isQuietTime(23 * 60, disabled), false);
});

test('shiftOutOfQuiet moves timestamps to the end of quiet hours', () => {
  const prefs = normalizeReminders({});
  assert.equal(shiftOutOfQuiet(at(22, 23, 30).getTime(), prefs), at(23, 7, 0).getTime());
  assert.equal(shiftOutOfQuiet(at(22, 2, 0).getTime(), prefs), at(22, 7, 0).getTime());
  assert.equal(shiftOutOfQuiet(at(22, 12, 0).getTime(), prefs), at(22, 12, 0).getTime());

  const afternoon = normalizeReminders({ quietStart: '13:00', quietEnd: '15:00' });
  assert.equal(shiftOutOfQuiet(at(22, 14, 0).getTime(), afternoon), at(22, 15, 0).getTime());
  assert.equal(shiftOutOfQuiet(at(22, 16, 0).getTime(), afternoon), at(22, 16, 0).getTime());
});

test('appointment reminders fire once within the lead window and respect quiet hours', () => {
  const shown = new Set();
  const events = [event()];
  const settings = normalizeReminders({ taskTime: '23:00', learnTime: '23:00' });

  assert.equal(findDueReminderItems({ events, now: at(22, 9, 44), settings, shown }).length, 0);
  const due = findDueReminderItems({ events, now: at(22, 9, 45), settings, shown });
  assert.equal(due.length, 1);
  assert.equal(due[0].kind, 'event');
  assert.equal(due[0].key, reminderKey(events[0]));
  assert.match(due[0].kicker, /15 Minuten/);
  assert.equal(due[0].title, 'Zahnarzt');

  // Already shown -> no duplicate; custom lead 30 minutes finds it earlier.
  const seen = new Set([reminderKey(events[0])]);
  assert.equal(findDueReminderItems({ events, now: at(22, 9, 45), settings, shown: seen }).length, 0);
  const wider = normalizeReminders({ eventLeadMinutes: 30 });
  assert.equal(findDueReminderItems({ events, now: at(22, 9, 31), settings: wider, shown }).length, 1);
  // After the start it is no longer a reminder.
  assert.equal(findDueReminderItems({ events, now: at(22, 10, 1), settings: wider }).length, 0);
  // All-day entries never fire as timed reminders.
  const allDay = [event({ allDay: true, start: '00:00', end: '' })];
  assert.equal(findDueReminderItems({ events: allDay, now: at(22, 9, 50), settings: wider }).length, 0);

  // Event at 07:10: quiet until 07:00, then 10 minutes before start -> fires.
  const morning = [event({ start: '07:10', end: '07:40' })];
  assert.equal(findDueReminderItems({ events: morning, now: at(22, 6, 58), settings }).length, 0);
  assert.equal(findDueReminderItems({ events: morning, now: at(22, 7, 0), settings }).length, 1);
  // Event that started at 06:55 is already running when quiet hours end -> no reminder.
  const running = [event({ start: '06:55', end: '07:25' })];
  assert.equal(findDueReminderItems({ events: running, now: at(22, 7, 0), settings }).length, 0);
});

test('task reminders arrive on the due day and group open tasks into one hint', () => {
  const settings = normalizeReminders({});
  const events = [];
  const now = at(22, 9, 0);
  assert.equal(findDueReminderItems({ events, tasks: [task()], now: at(22, 8, 59), settings }).length, 0);

  const tasks = [
    task({ id: 't1', title: 'Mathe üben' }),
    task({ id: 't2', title: 'Deutsch lesen' }),
    task({ id: 't3', title: 'Fertig', done: true }),
    task({ id: 't4', title: 'Morgen', dueDate: '2026-12-23' }),
  ];
  const due = findDueReminderItems({ events, tasks, now, settings });
  assert.equal(due.length, 1);
  assert.equal(due[0].kind, 'task');
  assert.equal(due[0].key, 'task|2026-12-22');
  assert.equal(due[0].title, '2 Aufgaben heute fällig');
  assert.match(due[0].meta, /Mathe üben/);
  assert.match(due[0].meta, /Deutsch lesen/);
  assert.deepEqual(due[0].ref.taskIds, ['t1', 't2']);

  // Delivery window is 120 minutes; the next day is handled separately.
  assert.equal(findDueReminderItems({ events, tasks, now: at(22, 11, 0), settings }).length, 1);
  assert.equal(findDueReminderItems({ events, tasks, now: at(22, 11, 1), settings }).length, 0);
  assert.equal(findDueReminderItems({ events, tasks, now: at(22, 9, 0), settings, shown: new Set([due[0].key]) }).length, 0);
  // A later time on the same day must not repeat the reminder already shown.
  const laterSettings = normalizeReminders({ taskTime: '10:00' });
  assert.equal(
    findDueReminderItems({
      events,
      tasks,
      now: at(22, 10, 0),
      settings: laterSettings,
      shown: new Set([due[0].key]),
    }).length,
    0,
  );
  assert.equal(findDueReminderItems({ events, tasks: [task({ done: true })], now, settings }).length, 0);
  assert.equal(findDueReminderItems({ events, tasks, now, settings: normalizeReminders({ tasksEnabled: false }) }).length, 0);
  assert.equal(findDueReminderItems({ events, tasks, now, settings: normalizeReminders({ enabled: false }) }).length, 0);
});

test('task and learning times inside quiet hours wait until quiet hours end', () => {
  const settings = normalizeReminders({ taskTime: '23:30', learnTime: '23:45', quietStart: '22:00', quietEnd: '07:00' });
  const events = [];
  const tasks = [task({ dueDate: '2026-12-22' })];
  const learning = learningWithExam();

  // Within quiet hours nothing is delivered, even though the scheduled time passed.
  assert.equal(findDueReminderItems({ events, tasks, learning, now: at(23, 0, 0), settings }).length, 0);
  assert.equal(findDueReminderItems({ events, tasks, learning, now: at(23, 6, 59), settings }).length, 0);

  const due = findDueReminderItems({ events, tasks, learning, now: at(23, 7, 5), settings });
  const kinds = due.map((item) => item.kind).sort();
  assert.deepEqual(kinds, ['learn', 'task']);
  const taskItem = due.find((item) => item.kind === 'task');
  const learnItem = due.find((item) => item.kind === 'learn');
  assert.equal(taskItem.key, 'task|2026-12-22');
  assert.equal(learnItem.key, 'learn|2026-12-22');
  assert.match(taskItem.kicker, /Nach ruhiger Zeit/);
  assert.match(learnItem.kicker, /Nach ruhiger Zeit/);
  assert.equal(learnItem.title, 'Zeit fürs Lernen');
  assert.match(learnItem.meta, /Mathe/);

  // After the 120-minute delivery window the shifted reminder is dropped.
  assert.equal(findDueReminderItems({ events, tasks, now: at(23, 9, 1), settings }).some((item) => item.kind === 'task'), false);
  // A later time on the same day (not in quiet hours) fires normally.
  const evening = normalizeReminders({ taskTime: '18:00', quietStart: '22:00', quietEnd: '07:00' });
  const lateTask = [task({ dueDate: '2026-12-22' })];
  assert.equal(findDueReminderItems({ events, tasks: lateTask, now: at(22, 18, 0), settings: evening }).length, 1);
});

test('learning reminder fires at the chosen time only when learning content exists', () => {
  const settings = normalizeReminders({ learnTime: '17:00' });
  const events = [];
  const tasks = [];
  assert.equal(findDueReminderItems({ events, tasks, learning: { subjects: [] }, now: at(22, 17, 0), settings }).length, 0);

  const learning = learningWithExam();
  assert.equal(findDueReminderItems({ events, tasks, learning, now: at(22, 16, 59), settings }).length, 0);
  const due = findDueReminderItems({ events, tasks, learning, now: at(22, 17, 0), settings });
  assert.equal(due.length, 1);
  assert.equal(due[0].key, 'learn|2026-12-22');
  assert.equal(due[0].kind, 'learn');
  assert.match(due[0].kicker, /17:00 Uhr/);
  assert.match(due[0].meta, /Nächste Arbeit: Mathe · in 2 Tagen/);
  assert.equal(findDueReminderItems({ events, tasks, learning, now: at(22, 17, 0), settings, shown: new Set([due[0].key]) }).length, 0);
  assert.equal(findDueReminderItems({ events, tasks, learning, now: at(22, 17, 0), settings: normalizeReminders({ learnEnabled: false }) }).length, 0);
});

test('floating reminder relevance drops events that started or completed tasks', () => {
  const ev = event();
  const item = {
    key: reminderKey(ev),
    kind: 'event',
    ref: { id: ev.id, date: ev.date, start: ev.start },
  };
  assert.equal(isReminderStillRelevant(item, { events: [ev], tasks: [] }, at(22, 9, 50)), true);
  assert.equal(isReminderStillRelevant(item, { events: [ev], tasks: [] }, at(22, 10, 0)), false);
  assert.equal(isReminderStillRelevant(item, { events: [], tasks: [] }, at(22, 9, 50)), false);

  const taskItem = { kind: 'task', ref: { taskIds: ['t1', 't2'] } };
  assert.equal(isReminderStillRelevant(taskItem, { events: [], tasks: [task({ id: 't1' })] }), true);
  assert.equal(
    isReminderStillRelevant(taskItem, {
      events: [],
      tasks: [task({ id: 't1', done: true }), task({ id: 't2', done: true })],
    }),
    false,
  );
  assert.equal(isReminderStillRelevant({ kind: 'learn', ref: {} }, {}), true);
});

test('legacy findDueReminders keeps its signature and behaviour', () => {
  const events = [event()];
  const due = findDueReminders(events, at(22, 9, 50), 15, new Set());
  assert.equal(due.length, 1);
  assert.equal(due[0].id, 'ev-1');
  assert.equal(findDueReminders(events, at(22, 9, 50), 15, new Set([reminderKey(events[0])])).length, 0);
});

test('today learning summary covers due cards, plan tasks and next exam', () => {
  const empty = summarizeLearningToday({ learning: {} }, '2026-12-22');
  assert.equal(empty.hasContent, false);
  assert.equal(empty.hasWork, false);
  assert.equal(empty.headline, 'Noch kein Lernen geplant');

  const learning = learningWithExam();
  const withExam = summarizeLearningToday({ learning }, '2026-12-22');
  assert.equal(withExam.hasContent, true);
  assert.equal(withExam.hasWork, false);
  assert.equal(withExam.headline, 'Nächste Arbeit in 2 Tagen');
  assert.equal(withExam.examLabel, 'Mathe · in 2 Tagen');
  assert.equal(withExam.nextExamTitle, 'Mathe');
  assert.equal(withExam.countdown.days, 2);

  const withCard = summarizeLearningToday(
    {
      learning: {
        ...learning,
        cards: [
          {
            id: 'c1',
            front: 'Was ist x?',
            back: 'Unbekannte',
            box: 1,
            dueDate: '2026-12-22',
          },
          {
            id: 'c2',
            front: 'Später',
            back: 'Fällig',
            box: 1,
            dueDate: '2026-12-25',
          },
        ],
      },
    },
    '2026-12-22',
  );
  assert.equal(withCard.hasWork, true);
  assert.equal(withCard.dueCards, 1);
  assert.equal(withCard.headline, '1 Karte fällig');
  assert.deepEqual(withCard.details, ['1 Karte fällig']);

  const planTask = summarizeLearningToday(
    {
      learning: {
        ...learning,
        plans: [
          {
            id: 'p1',
            examId: 'e1',
            subjectId: 's1',
            createdAt: '2026-12-20T10:00:00.000Z',
            entries: [],
          },
        ],
      },
      tasks: [
        {
          id: 't-plan',
          title: 'Lernen: Ableitungen',
          dueDate: '2026-12-22',
          done: false,
          planId: 'p1',
          planEntryId: 'pe1',
        },
      ],
    },
    '2026-12-22',
  );
  assert.equal(planTask.planOpen, 1);
  assert.match(planTask.details.join(' '), /1 Lernplan-Aufgabe offen/);
});

test('nextAppointment skips past events today and handles all-day ranges', () => {
  const state = {
    events: [
      event({ id: 'past', title: 'Vorbei', start: '08:00', end: '08:30' }),
      event({ id: 'later', title: 'Später', start: '18:00', end: '19:00', source: 'calendar', calendarName: 'Schule' }),
      event({ id: 'tomorrow', title: 'Morgen', date: '2026-12-23', start: '09:00', end: '10:00', source: 'webuntis' }),
    ],
  };
  const next = nextAppointment(state, '2026-12-22', { today: '2026-12-22', nowMinutes: 10 * 60 });
  assert.equal(next.id, 'later');
  // An all-day banner must not hide a timed appointment on the same day.
  const withAllDay = {
    events: [
      event({ id: 'holiday-today', title: 'Ferien', start: '00:00', end: '', allDay: true }),
      ...state.events,
    ],
  };
  const timedBeforeAllDay = nextAppointment(withAllDay, '2026-12-22', {
    today: '2026-12-22',
    nowMinutes: 10 * 60,
  });
  assert.equal(timedBeforeAllDay.id, 'later');
  const onlyAllDay = nextAppointment(withAllDay, '2026-12-22', {
    today: '2026-12-22',
    nowMinutes: 20 * 60,
  });
  assert.equal(onlyAllDay.id, 'holiday-today');
  assert.equal(appointmentSourceLabel(next), 'Kalender · Schule');
  assert.equal(appointmentSourceLabel(state.events[2]), 'WebUntis');
  assert.equal(appointmentSourceLabel(event()), 'Eigener Termin');
  assert.equal(appointmentDisplayDate(next, '2026-12-22'), '2026-12-22');

  const late = nextAppointment(state, '2026-12-22', { today: '2026-12-22', nowMinutes: 19 * 60 });
  assert.equal(late.id, 'tomorrow');
  const noEvents = nextAppointment({ events: [] }, '2026-12-22', { today: '2026-12-22', nowMinutes: 600 });
  assert.equal(noEvents, null);

  const holiday = {
    events: [
      event({ id: 'holiday', title: 'Ferien', date: '2026-12-21', endDate: '2026-12-25', allDay: true, start: '00:00', end: '' }),
    ],
  };
  const during = nextAppointment(holiday, '2026-12-23', { today: '2026-12-23', nowMinutes: 600 });
  assert.equal(during.id, 'holiday');
  assert.equal(appointmentDisplayDate(during, '2026-12-23'), '2026-12-23');
});

test('tradingGlance is hidden without trades and summarizes closed and open trades', () => {
  assert.equal(tradingGlance({}, '2026-12-22'), null);
  assert.equal(
    tradingGlance({ trading: { trades: [{ id: 'invalid' }] } }, '2026-12-22'),
    null,
  );

  const state = {
    trading: {
      trades: [
        {
          id: 'tr1',
          market: 'future',
          direction: 'long',
          symbol: 'ES',
          entry: 100,
          exit: 110,
          size: 2,
          date: '2026-12-22',
        },
        {
          id: 'tr2',
          market: 'coin',
          direction: 'short',
          symbol: 'DOGE',
          entry: 0.5,
          size: 100,
          date: '2026-12-21',
        },
      ],
    },
  };
  const glance = tradingGlance(state, '2026-12-22');
  assert.ok(glance);
  assert.equal(glance.totalCount, 2);
  assert.equal(glance.closedCount, 1);
  assert.equal(glance.openCount, 1);
  assert.equal(glance.pnl, 20);
  assert.equal(glance.winRate, 100);
  assert.equal(glance.todayClosedCount, 1);
  assert.equal(glance.todayPnl, 20);
  const future = glance.markets.find((market) => market.id === 'future');
  const coin = glance.markets.find((market) => market.id === 'coin');
  assert.equal(future.pnl, 20);
  assert.equal(future.closedCount, 1);
  assert.equal(coin.openCount, 1);
  assert.equal(coin.closedCount, 0);
});

test('all-day entries stay current in the agenda but never hijack now or next', () => {
  const events = [
    event({ id: 'holiday', title: 'Ferien', start: '00:00', end: '', allDay: true }),
    event({ id: 'doctor', title: 'Arzt', start: '12:30', end: '13:00' }),
    event({ id: 'lesson', title: 'Mathe', date: '2026-12-22', start: '08:00', end: '08:45' }),
  ];
  const morning = buildDayEvents({}, events, '2026-12-22', '2026-12-22', 9 * 60, []);
  const allDay = morning.find((item) => item.id === 'holiday');
  assert.equal(allDay.status, 'live');
  assert.equal(allDay.isNext, false);
  assert.equal(morning.find((item) => item.id === 'lesson').status, 'past');

  const agenda = selectNowAgenda(morning, {
    selectedDate: '2026-12-22',
    today: '2026-12-22',
    nowMinutes: 9 * 60,
  });
  assert.equal(agenda.item.id, 'doctor');
  assert.equal(agenda.mode, 'next');
  assert.equal(agenda.minutesUntil, 210);

  const onlyHoliday = buildDayEvents(
    {},
    [events[0]],
    '2026-12-22',
    '2026-12-22',
    9 * 60,
    [],
  );
  const fallback = selectNowAgenda(onlyHoliday, {
    selectedDate: '2026-12-22',
    today: '2026-12-22',
    nowMinutes: 9 * 60,
  });
  assert.equal(fallback.item.id, 'holiday');
  assert.equal(fallback.mode, 'allDay');

  const empty = selectNowAgenda([], { selectedDate: '2026-12-22', today: '2026-12-22' });
  assert.equal(empty.item, null);
  assert.equal(empty.mode, 'none');
});

test('Siebter Durchgang: öffentliche System-Hinweise nutzen vorhandene Dayclear-Icons', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const patchSource = readFileSync('app/publicViewPatch.js', 'utf8');
  const shared = readFileSync('src/lib/reminders.js', 'utf8');
  assert.match(shared, /icon: 'icons\/tagesklar-icon-192\.png'/);
  assert.ok(patchSource.includes("icon: 'icons/dayclear-icon-192.png'"));
  assert.ok(patchSource.includes("badge: 'icons/dayclear-icon-192.png'"));
  assert.ok(existsSync('app/public/icons/dayclear-icon-192.png'));
  assert.equal(existsSync('public/icons/tagesklar-icon-192.png'), true);
  const built = existsSync('dist/app/icons/dayclear-icon-192.png');
  if (built) assert.equal(existsSync('dist/app/icons/tagesklar-icon-192.png'), false);
});
