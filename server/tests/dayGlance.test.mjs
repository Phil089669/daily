import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const url = (file) => pathToFileURL(path.join(root, file)).href;
const source = (file) => readFileSync(path.join(root, file), 'utf8');

globalThis.__TAGESKLAR_VARIANT__ = 'public';
const glance = await import(url('app/src/dayGlance.js'));

const TODAY = '2026-12-23';
const at = (hour, minute = 0) => new Date(2026, 11, 23, hour, minute, 0, 0);

function makeState() {
  return {
    timetable: {},
    schoolLessons: [],
    events: [],
    tasks: [
      {
        id: 't-overdue',
        title: 'Geheime alte Aufgabe',
        dueDate: '2026-12-22',
        done: false,
      },
      {
        id: 't-plan',
        title: 'Lernen: Geheimes Thema',
        dueDate: TODAY,
        done: false,
        planId: 'p1',
        planEntryId: 'e1',
        source: 'study-plan',
        subjectId: 's-math',
        topic: 'Geheimes Thema',
      },
      {
        id: 't-done',
        title: 'Schon erledigt',
        dueDate: TODAY,
        done: true,
      },
    ],
    learning: {
      subjects: [{ id: 's-math', name: 'Mathematik' }],
      exams: [
        {
          id: 'exam-today',
          title: 'Geheime Klausur',
          subjectId: 's-math',
          date: TODAY,
          type: 'klassenarbeit',
        },
      ],
      trainerTopics: [],
      plans: [],
    },
  };
}

test('Morgen- und Abendblick: nur morgens und abends, ruhige Zahlen, ein Tipp, keine Titel', () => {
  assert.equal(glance.glancePeriod(at(4, 59)), '');
  assert.equal(glance.glancePeriod(at(5, 0)), 'morning');
  assert.equal(glance.glancePeriod(at(10, 59)), 'morning');
  assert.equal(glance.glancePeriod(at(11, 0)), '');
  assert.equal(glance.glancePeriod(at(17, 59)), '');
  assert.equal(glance.glancePeriod(at(18, 0)), 'evening');
  assert.equal(glance.glancePeriod(at(23, 59)), 'evening');
  assert.equal(glance.glancePeriod(at(0, 0)), '');

  const state = makeState();
  assert.equal(glance.buildDayGlance(state, TODAY, at(12, 0)), null);
  assert.equal(glance.buildDayGlance(state, TODAY, at(16, 0)), null);

  const morning = glance.buildDayGlance(state, TODAY, at(7, 30));
  assert.equal(morning.period, 'morning');
  assert.equal(morning.title, 'Morgenblick');
  assert.equal(morning.examsToday, 1);
  assert.equal(morning.openTasks, 1);
  assert.equal(morning.overdue, 1);
  assert.equal(morning.planToday, 1);
  assert.match(morning.text, /^Heute dran: 1 Prüfung, 1 offene Aufgabe \(1 überfällig\), 1 Lerneinheit\.$/);
  assert.match(morning.tip, /^Tipp: /);
  assert.equal(/\n/.test(morning.tip), false);

  const evening = glance.buildDayGlance(state, TODAY, at(19, 15));
  assert.equal(evening.period, 'evening');
  assert.equal(evening.title, 'Abendblick');
  assert.equal(evening.leftTasks, 1);
  assert.equal(evening.leftPlan, 1);
  assert.match(evening.text, /^Liegen geblieben: 1 offene Aufgabe \(1 überfällig\) und 1 Lerneinheit\.$/);
  assert.match(evening.tip, /^Tipp: /);

  const quietMorning = glance.buildDayGlance({ ...state, tasks: [], learning: { ...state.learning, exams: [] } }, TODAY, at(8, 0));
  assert.equal(quietMorning.text, 'Heute steht nichts an.');
  const quietEvening = glance.buildDayGlance({ ...state, tasks: [], learning: { ...state.learning, exams: [] } }, TODAY, at(20, 0));
  assert.equal(quietEvening.text, 'Für heute ist alles erledigt.');

  // Only counts and one tip, never the entry titles from the week overview.
  for (const value of [morning.text, morning.tip, evening.text, evening.tip]) {
    assert.doesNotMatch(
      value,
      /Geheime Klausur|Geheime alte Aufgabe|Geheimes Thema|Lernen: Geheimes Thema/,
    );
  }

  const withoutLearning = glance.buildDayGlance(state, TODAY, at(7, 30), { showLearning: false });
  assert.equal(withoutLearning.examsToday, 0);
  assert.equal(withoutLearning.planToday, 0);
  const withoutTasks = glance.buildDayGlance(state, TODAY, at(7, 30), { showTasks: false });
  assert.equal(withoutTasks.openTasks, 0);
  // The learning plan stays visible in the week overview even when the
  // separate tasks module is off, so its units still count for the glance.
  assert.equal(withoutTasks.planToday, 1);

  // Timetable and WebUntis lessons count only when the timetable module is on;
  // normal calendar events always count.
  const withTimetable = {
    ...state,
    timetable: { wed: [{ id: 'l1', subject: 'Mathematik', start: '08:00', end: '09:00' }] },
    schoolLessons: [{ id: 'wl1', date: TODAY, subject: 'Deutsch', start: '10:00', end: '11:00' }],
    events: [{ id: 'ev1', title: 'Termin', date: TODAY, start: '16:00', end: '17:00' }],
  };
  const shown = glance.buildDayGlance(withTimetable, TODAY, at(7, 30));
  assert.equal(shown.events, 3);
  assert.match(shown.text, /3 Termine/);
  const hiddenTimetable = glance.buildDayGlance(withTimetable, TODAY, at(7, 30), {
    showTimetable: false,
  });
  assert.equal(hiddenTimetable.events, 1);
  assert.match(hiddenTimetable.text, /1 Termin\./);
});

test('Morgen- und Abendblick: Ausblenden gilt nur für den Zeitraum und den Tag, ohne Benachrichtigung', () => {
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
  assert.equal(glance.isGlanceDismissed(storage, TODAY, 'morning'), false);
  assert.equal(glance.dismissGlance(storage, TODAY, 'morning'), true);
  assert.equal(glance.isGlanceDismissed(storage, TODAY, 'morning'), true);
  assert.equal(glance.isGlanceDismissed(storage, TODAY, 'evening'), false);
  assert.equal(glance.isGlanceDismissed(storage, '2026-12-24', 'morning'), false);
  assert.equal(glance.dismissGlance(storage, TODAY, 'evening'), true);
  assert.equal(glance.isGlanceDismissed(storage, TODAY, 'evening'), true);

  store.set(glance.GLANCE_DISMISS_KEY, 'kaputt');
  assert.equal(glance.isGlanceDismissed(storage, TODAY, 'morning'), false);
  assert.equal(glance.dismissGlance(null, TODAY, 'morning'), false);
  assert.equal(glance.isGlanceDismissed(null, TODAY, 'morning'), false);

  const component = source('app/src/DayGlance.jsx');
  assert.match(component, /data-day-glance/);
  assert.match(component, /data-day-glance-period/);
  assert.match(component, /isGlanceDismissed/);
  assert.match(component, /dismissGlance/);
  assert.doesNotMatch(component, /new Notification|Notification\.requestPermission|serviceWorker\.ready/);
  assert.doesNotMatch(source('app/src/dayGlance.js'), /new Notification|Notification\.requestPermission/);
});
