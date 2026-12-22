import test from 'node:test';
import assert from 'node:assert/strict';
import { parseIcsEvents, unfoldIcs } from '../lib/ics.mjs';

const WINDOW = { startKey: '2026-12-21', endKey: '2027-03-01' };
const lines = (...rows) => rows.join('\r\n');

test('unfoldIcs joins folded lines', () => {
  assert.equal(unfoldIcs('A:1\r\n 2\r\nB:3'), 'A:12\nB:3');
});

test('parses timed, all-day and duration events with folding and escaping', () => {
  const ics = lines(
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Test//Test//DE',
    'BEGIN:VEVENT',
    'UID:ev-1',
    'DTSTAMP:20261201T100000Z',
    'DTSTART;TZID=Europe/Berlin:20261222T153000',
    'DTEND;TZID=Europe/Berlin:20261222T170000',
    'SUMMARY;LANGUAGE=de:Elternsprech',
    ' tag\\, Abend',
    'LOCATION:Aula\\, Schule',
    'DESCRIPTION:Zeile 1\\nZeile',
    ' 2',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:day-1',
    'DTSTART;VALUE=DATE:20261224',
    'DTEND;VALUE=DATE:20261225',
    'SUMMARY:Stille Nacht',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:dur-1',
    'DTSTART:20261223T080000',
    'DURATION:PT1H30M',
    'SUMMARY:Fortbildung',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:old-1',
    'DTSTART:20250101T080000',
    'DTEND:20250101T090000',
    'SUMMARY:Alt',
    'END:VEVENT',
    'END:VCALENDAR',
  );

  const events = parseIcsEvents(ics, WINDOW);
  assert.equal(events.length, 3);

  const talk = events.find((event) => event.externalId === 'ics:ev-1:2026-12-22');
  assert.ok(talk);
  assert.equal(talk.title, 'Elternsprechtag, Abend');
  assert.equal(talk.date, '2026-12-22');
  assert.equal(talk.start, '15:30');
  assert.equal(talk.end, '17:00');
  assert.equal(talk.allDay, false);
  // Folding joins directly (no extra space is inserted by the reader).
  assert.equal(talk.note, 'Aula, Schule · Zeile 1 Zeile2');
  assert.equal(talk.calendarId, 'calendar-main');

  const holiday = events.find((event) => event.externalId === 'ics:day-1:2026-12-24');
  assert.ok(holiday);
  assert.equal(holiday.allDay, true);
  assert.equal(holiday.start, '00:00');
  assert.equal(holiday.end, '');
  assert.equal(holiday.endDate, undefined);
  assert.equal(holiday.title, 'Stille Nacht');

  const training = events.find((event) => event.externalId === 'ics:dur-1:2026-12-23');
  assert.ok(training);
  assert.equal(training.start, '08:00');
  assert.equal(training.end, '09:30');
});

test('expands weekly recurrence with BYDAY, COUNT, EXDATE and a moved occurrence', () => {
  const ics = lines(
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:weekly-1',
    'DTSTART;TZID=Europe/Berlin:20261221T140000',
    'DTEND;TZID=Europe/Berlin:20261221T150000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4',
    'EXDATE;TZID=Europe/Berlin:20261223T140000',
    'SUMMARY:AG',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:weekly-1',
    'RECURRENCE-ID;TZID=Europe/Berlin:20261230T140000',
    'DTSTART;TZID=Europe/Berlin:20261230T160000',
    'DTEND;TZID=Europe/Berlin:20261230T170000',
    'SUMMARY:AG verschoben',
    'END:VEVENT',
    'END:VCALENDAR',
  );

  const events = parseIcsEvents(ics, { startKey: '2026-12-21', endKey: '2027-01-10' });
  const ids = events.map((event) => `${event.externalId}|${event.date}|${event.start}|${event.title}`);
  assert.deepEqual(ids, [
    'ics:weekly-1:2026-12-21|2026-12-21|14:00|AG',
    'ics:weekly-1:2026-12-28|2026-12-28|14:00|AG',
    'ics:weekly-1:2026-12-30|2026-12-30|16:00|AG verschoben',
  ]);
});

test('handles daily interval with UNTIL and clamps the window', () => {
  const ics = lines(
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:daily-1',
    'DTSTART;VALUE=DATE:20261220',
    'DTEND;VALUE=DATE:20261221',
    'RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20261226',
    'SUMMARY:Morgenrunde',
    'END:VEVENT',
    'END:VCALENDAR',
  );
  const events = parseIcsEvents(ics, { startKey: '2026-12-21', endKey: '2027-01-31' });
  assert.deepEqual(
    events.map((event) => event.date),
    ['2026-12-22', '2026-12-24', '2026-12-26'],
  );
  assert.ok(events.every((event) => event.allDay && event.title === 'Morgenrunde'));
});

test('handles monthly BYMONTHDAY and long-running weekly rules', () => {
  const monthly = lines(
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:monthly-1',
    'DTSTART;VALUE=DATE:20261115',
    'DTEND;VALUE=DATE:20261116',
    'RRULE:FREQ=MONTHLY;BYMONTHDAY=15',
    'SUMMARY:Stammtisch',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:weekly-long',
    'DTSTART;TZID=Europe/Berlin:20200106T183000',
    'DTEND;TZID=Europe/Berlin:20200106T193000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO',
    'SUMMARY:Training',
    'END:VEVENT',
    'END:VCALENDAR',
  );
  const events = parseIcsEvents(monthly, { startKey: '2026-12-21', endKey: '2027-01-31' });
  assert.deepEqual(
    events.filter((event) => event.title === 'Stammtisch').map((event) => event.date),
    ['2027-01-15'],
  );
  assert.deepEqual(
    events.filter((event) => event.title === 'Training').map((event) => event.date),
    ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'],
  );
});

test('UTC timestamps are converted to local time and windows filter events', () => {
  const ics = lines(
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:utc-1',
    'DTSTART:20261222T120000Z',
    'DTEND:20261222T130000Z',
    'SUMMARY:UTC-Termin',
    'END:VEVENT',
    'END:VCALENDAR',
  );
  const events = parseIcsEvents(ics, WINDOW);
  assert.equal(events.length, 1);
  const local = new Date(Date.UTC(2026, 11, 22, 12, 0));
  const expectedDate = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(
    local.getDate(),
  ).padStart(2, '0')}`;
  const expectedTime = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`;
  assert.equal(events[0].date, expectedDate);
  assert.equal(events[0].start, expectedTime);

  const outside = parseIcsEvents(ics, { startKey: '2026-12-23', endKey: '2026-12-31' });
  assert.equal(outside.length, 0);
});

test('keeps the duration of multi-day all-day events', () => {
  const ics = lines(
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'UID:ferien-1',
    'DTSTART;VALUE=DATE:20261222',
    'DTEND;VALUE=DATE:20261226',
    'SUMMARY:Ferien',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:tag-1',
    'DTSTART;VALUE=DATE:20261224',
    'DTEND;VALUE=DATE:20261227',
    'RRULE:FREQ=DAILY;COUNT=2',
    'SUMMARY:Turnier',
    'END:VEVENT',
    'END:VCALENDAR',
  );
  const events = parseIcsEvents(ics, WINDOW);
  const ferien = events.find((event) => event.externalId === 'ics:ferien-1:2026-12-22');
  assert.equal(ferien.allDay, true);
  assert.equal(ferien.date, '2026-12-22');
  assert.equal(ferien.endDate, '2026-12-25');
  assert.equal(ferien.end, '');

  const turnier = events.filter((event) => event.title === 'Turnier');
  assert.deepEqual(
    turnier.map((event) => [event.date, event.endDate]),
    [
      ['2026-12-24', '2026-12-26'],
      ['2026-12-25', '2026-12-27'],
    ],
  );
});

test('rejects text that is not a calendar and gives stable fallback ids', () => {
  assert.throws(() => parseIcsEvents('<html>kein Kalender</html>', WINDOW), /ICS_NOT_CALENDAR/);

  const ics = lines(
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'DTSTART:20261223T090000',
    'DTEND:20261223T100000',
    'SUMMARY:Ohne UID',
    'END:VEVENT',
    'END:VCALENDAR',
  );
  const first = parseIcsEvents(ics, WINDOW);
  const second = parseIcsEvents(ics, WINDOW);
  assert.equal(first.length, 1);
  assert.equal(first[0].externalId, second[0].externalId);
  assert.match(first[0].externalId, /^ics:fallback-/);
});
