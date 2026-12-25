import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const fixture = (name) => path.join(root, 'docs', 'testdateien', 'round27', name);
const readFixture = (name) => readFileSync(fixture(name), 'utf8');
const readSource = (file) => readFileSync(path.join(root, file), 'utf8');
const TODAY = '2027-01-04';
const BERLIN = 'Europe/Berlin';

async function loadPdfPages(name) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(readFileSync(fixture(name)));
  const doc = await pdfjs.getDocument({
    data,
    useWorkerFetch: false,
    isEvalSupported: false,
    useWasm: false,
    disableRange: true,
    disableStream: true,
    disableAutoFetch: true,
    verbosity: 0,
  }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const text = await page.getTextContent();
    const items = text.items
      .filter((item) => typeof item.str === 'string' && item.str.trim())
      .map((item) => ({
        text: item.str,
        x: item.transform[4],
        y: item.transform[5],
        width: item.width,
        height: item.height,
      }));
    pages.push({ width: viewport.width, height: viewport.height, items });
  }
  await doc?.destroy?.();
  return pages;
}

test('Runde 27: WebUntis-Klausur-ICS liefert Fach, Raum, Datum und keine Doppelungen', async () => {
  const { parseIcsCalendar, planIcsImport, mergeIcsPlan, ICS_SOURCE } = await import(
    '../../app/src/icsImport.js'
  );
  const parsed = parseIcsCalendar(readFixture('webuntis-klausuren-test.ics'), {
    today: TODAY,
    timeZone: BERLIN,
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.calendarName, 'TESTDATEI WebUntis Klausuren');
  assert.equal(parsed.occurrences.length, 4);
  assert.equal(parsed.skipped, 0);
  assert.equal(parsed.truncated, 0);

  const math = parsed.occurrences.find((entry) => entry.title === 'Klausur Mathematik');
  assert.equal(math.date, '2027-01-18');
  assert.equal(math.start, '08:00');
  assert.equal(math.end, '10:00');
  assert.equal(math.location, 'Raum 204');

  const plan = planIcsImport(parsed, { today: TODAY, state: {}, now: '2027-01-04T08:00:00.000Z' });
  assert.equal(plan.ok, true);
  assert.equal(plan.totalNew, 4);
  assert.equal(plan.totalDuplicates, 0);
  assert.equal(plan.totalUpdates, 0);
  assert.equal(plan.counts.exams.new, 4);
  assert.equal(plan.counts.subjectsNew, 4);
  assert.deepEqual(
    plan.items.exams.map((item) => [item.title, item.date, item.subjectName, item.room]),
    [
      ['Klausur Mathematik', '2027-01-18', 'Mathematik', '204'],
      ['Klausur Biologie', '2027-01-21', 'Biologie', 'B105'],
      ['Klausur Englisch', '2027-01-27', 'Englisch', '009'],
      ['Test Geschichte', '2027-02-04', 'Geschichte', '210'],
    ],
  );
  const mathItem = plan.items.exams[0];
  assert.equal(mathItem.type, 'klassenarbeit');
  assert.match(mathItem.note, /Raum 204/);
  assert.match(mathItem.meta, /Raum 204/);
  assert.equal(plan.items.exams[3].type, 'test');

  const merged = mergeIcsPlan({}, plan, {}, '2027-01-04T08:01:00.000Z');
  assert.deepEqual(merged.summary, { events: 0, exams: 4, timetable: 0, subjects: 4, skippedDuplicates: 0 });
  assert.equal(merged.changes.learning.exams.length, 4);
  assert.equal(merged.changes.learning.exams[0].source, ICS_SOURCE);
  assert.equal(merged.changes.learning.exams[0].room, '204');
  assert.equal(merged.changes.learning.exams[0].sourceLabel, 'aus Kalender importiert');
  assert.equal(merged.changes.learning.exams[0].externalId, math.externalId);
  assert.equal(merged.changes.learning.subjects.length, 4);

  const state = {
    events: merged.changes.events,
    timetable: merged.changes.timetable,
    learning: merged.changes.learning,
  };
  const again = planIcsImport(parsed, { today: TODAY, state });
  assert.equal(again.totalNew, 0);
  assert.equal(again.totalDuplicates, 4);
  assert.equal(again.totalUpdates, 0);
  const second = mergeIcsPlan(state, again, {}, '2027-01-04T08:02:00.000Z');
  assert.deepEqual(second.summary, { events: 0, exams: 0, timetable: 0, subjects: 0, skippedDuplicates: 4 });
  assert.equal(second.changes.learning.exams.length, 4);
  assert.equal('updated' in second.summary, false);
});

test('Runde 27: IServ-Stundenplan-ICS wird zu Wochenstunden mit Fach, Raum und Zeit', async () => {
  const { parseIcsCalendar, planIcsImport, mergeIcsPlan, ICS_SOURCE } = await import(
    '../../app/src/icsImport.js'
  );
  const parsed = parseIcsCalendar(readFixture('iserv-stundenplan-test.ics'), {
    today: TODAY,
    timeZone: BERLIN,
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.calendarName, 'TESTDATEI IServ Stundenplan');
  assert.ok(parsed.occurrences.length > 30, 'Die Wochenserien werden im Zeitfenster entfaltet.');

  const plan = planIcsImport(parsed, { today: TODAY, state: {} });
  assert.equal(plan.totalNew, 5);
  assert.equal(plan.counts.exams.new, 0);
  assert.equal(plan.counts.events.new, 0);
  assert.deepEqual(
    plan.items.timetable.map((item) => [item.day, item.start, item.end, item.subject, item.room]),
    [
      ['mon', '07:45', '08:30', 'Mathematik', '204'],
      ['mon', '08:35', '09:20', 'Deutsch', '112'],
      ['wed', '07:45', '08:30', 'Englisch', '009'],
      ['thu', '07:45', '08:30', 'Biologie', 'B105'],
      ['fri', '10:25', '11:10', 'Sport', 'Sporthalle'],
    ],
  );
  assert.ok(plan.items.timetable.every((item) => item.duplicate === false && item.source === ICS_SOURCE));

  const merged = mergeIcsPlan({}, plan, {}, '2027-01-04T08:00:00.000Z');
  assert.equal(merged.summary.timetable, 5);
  assert.equal(merged.summary.skippedDuplicates, 0);
  const timetable = merged.changes.timetable;
  assert.equal(timetable.mon.length, 2);
  assert.equal(timetable.wed.length, 1);
  assert.equal(timetable.thu.length, 1);
  assert.equal(timetable.fri.length, 1);
  assert.equal(timetable.mon[0].subject, 'Mathematik');
  assert.equal(timetable.mon[0].room, '204');
  assert.equal(timetable.mon[0].source, ICS_SOURCE);
  assert.equal(timetable.mon[0].sourceLabel, 'aus Kalender importiert');

  const state = { timetable, learning: merged.changes.learning, events: merged.changes.events };
  const again = planIcsImport(parsed, { today: TODAY, state });
  assert.equal(again.totalNew, 0);
  assert.equal(again.totalDuplicates, 5);
  const second = mergeIcsPlan(state, again, {}, '2027-01-04T08:05:00.000Z');
  assert.equal(second.summary.skippedDuplicates, 5);
  assert.equal(second.changes.timetable.mon.length, 2);
});

test('Runde 27: Handy-Kalender mit New-York-Zeitzone, UTC, Windows-TZ, EXDATE, Override und Ganztag', async () => {
  const { parseIcsCalendar, planIcsImport } = await import('../../app/src/icsImport.js');
  const parsed = parseIcsCalendar(readFixture('handy-kalender-test.ics'), {
    today: TODAY,
    timeZone: BERLIN,
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.occurrences.length, 11);
  const byTitle = (title) => parsed.occurrences.filter((entry) => entry.title === title);

  const dentist = byTitle('Zahnarzt')[0];
  assert.equal(dentist.date, '2027-01-12');
  assert.equal(dentist.start, '21:00', '15:00 in New York ist im Januar 21:00 in Berlin.');
  assert.equal(dentist.end, '22:00');

  const physik = byTitle('Sprechstunde Physik')[0];
  assert.equal(physik.date, '2027-01-13');
  assert.equal(physik.start, '17:00', '16:00 UTC ist 17:00 in Berlin.');
  assert.equal(physik.end, '17:45');

  const advice = byTitle('Beratungstermin')[0];
  assert.equal(advice.start, '14:00', 'Windows-TZID W. Europe Standard Time wird erkannt.');

  const football = byTitle('Fußballtraining');
  assert.deepEqual(
    football.map((entry) => entry.date),
    ['2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27'],
  );
  assert.ok(football.every((entry) => entry.start === '17:00' && entry.end === '18:30'));

  const trip = byTitle('Klassenfahrt Biologie')[0];
  assert.equal(trip.allDay, true);
  assert.equal(trip.date, '2027-02-08');
  assert.equal(trip.endDate, '2027-02-09');

  const parents = parsed.occurrences.filter((entry) => entry.title.startsWith('Elternabend'));
  assert.deepEqual(
    parents.map((entry) => [entry.title, entry.date, entry.start]),
    [
      ['Elternabend', '2027-01-12', '18:00'],
      ['Elternabend verschoben', '2027-01-26', '19:30'],
      ['Elternabend', '2027-02-02', '18:00'],
    ],
    'EXDATE entfernt den 19. Januar; RECURRENCE-ID verschiebt den 26. Januar.',
  );

  const plan = planIcsImport(parsed, { today: TODAY, state: {} });
  assert.equal(plan.counts.events.new, 11);
  assert.equal(plan.counts.exams.new, 0);
  assert.equal(plan.counts.timetable.new, 0);
  const physikEvent = plan.items.events.find((item) => item.title === 'Sprechstunde Physik');
  assert.equal(physikEvent.subjectName, 'Physik');
  const tripEvent = plan.items.events.find((item) => item.title === 'Klassenfahrt Biologie');
  assert.equal(tripEvent.subjectName, 'Biologie');
  assert.equal(tripEvent.allDay, true);
  assert.equal(tripEvent.endDate, '2027-02-09');
});

test('Runde 27: Einzelauswahl und Zusammenführen; geänderte ICS-Einträge werden aktualisiert statt doppelt angelegt', async () => {
  const { parseIcsCalendar, planIcsImport, mergeIcsPlan } = await import(
    '../../app/src/icsImport.js'
  );
  const handyText = readFixture('handy-kalender-test.ics');
  const handy = parseIcsCalendar(handyText, { today: TODAY, timeZone: BERLIN });
  const handyPlan = planIcsImport(handy, { today: TODAY, state: {} });
  const dentistUid = handyPlan.items.events.find((item) => item.title === 'Zahnarzt').uid;
  const footballUid = handyPlan.items.events.find((item) => item.title === 'Fußballtraining').uid;
  const subset = mergeIcsPlan({}, handyPlan, { uids: [dentistUid, footballUid] }, '2027-01-04T08:00:00.000Z');
  assert.equal(subset.summary.events, 2);
  assert.equal(subset.summary.unselected, 9);
  assert.equal(subset.changes.events.length, 2);
  assert.deepEqual(subset.changes.events.map((entry) => entry.title).sort(), ['Fußballtraining', 'Zahnarzt']);

  const partialState = { events: subset.changes.events, timetable: {}, learning: { subjects: [], exams: [] } };
  const restPlan = planIcsImport(handy, { today: TODAY, state: partialState });
  assert.equal(restPlan.totalNew, 9, 'Bereits übernommene Termine sind bekannt, der Rest wird ergänzt.');
  assert.equal(restPlan.totalDuplicates, 2);
  const merged = mergeIcsPlan(partialState, restPlan, {}, '2027-01-04T08:05:00.000Z');
  assert.deepEqual(merged.summary, {
    events: 9,
    exams: 0,
    timetable: 0,
    subjects: 0,
    skippedDuplicates: 2,
  });
  assert.equal(merged.changes.events.length, 11);
  assert.ok(merged.changes.events.some((entry) => entry.id === subset.changes.events[0].id));

  // Geänderter Termin (gleiche UID): wird aktualisiert, nicht doppelt angelegt.
  const changedHandy = parseIcsCalendar(handyText.replace('SUMMARY:Zahnarzt', 'SUMMARY:Zahnarzt Kontrolle'), {
    today: TODAY,
    timeZone: BERLIN,
  });
  const handyState = { events: merged.changes.events, timetable: {}, learning: { subjects: [], exams: [] } };
  const changedPlan = planIcsImport(changedHandy, { today: TODAY, state: handyState });
  assert.equal(changedPlan.totalNew, 0);
  assert.equal(changedPlan.totalUpdates, 1);
  const updateItem = changedPlan.items.events.find((item) => item.willUpdate);
  assert.equal(updateItem.title, 'Zahnarzt Kontrolle');
  assert.equal(updateItem.duplicate, true);
  const updated = mergeIcsPlan(handyState, changedPlan, {}, '2027-01-04T08:10:00.000Z');
  assert.equal(updated.summary.updated, 1);
  assert.equal(updated.summary.skippedDuplicates, 10);
  assert.equal(updated.changes.events.length, 11);
  const dentist = updated.changes.events.find((entry) => entry.externalId.startsWith('handy-zahnarzt@testdatei'));
  assert.equal(dentist.title, 'Zahnarzt Kontrolle');
  assert.equal(dentist.id, subset.changes.events.find((entry) => entry.title === 'Zahnarzt').id);
  assert.equal(dentist.updatedAt, '2027-01-04T08:10:00.000Z');

  // Geänderter Klausurraum: gleiche Klausur, neuer Raum.
  const examText = readFixture('webuntis-klausuren-test.ics');
  const examPlan = planIcsImport(
    parseIcsCalendar(examText, { today: TODAY, timeZone: BERLIN }),
    { today: TODAY, state: {} },
  );
  const examMerge = mergeIcsPlan({}, examPlan, {}, '2027-01-04T08:00:00.000Z');
  const examState = {
    events: [],
    timetable: {},
    learning: examMerge.changes.learning,
  };
  const changedExams = planIcsImport(
    parseIcsCalendar(examText.replace('LOCATION:Raum 204', 'LOCATION:Raum 205'), {
      today: TODAY,
      timeZone: BERLIN,
    }),
    { today: TODAY, state: examState },
  );
  assert.equal(changedExams.totalNew, 0);
  assert.equal(changedExams.totalUpdates, 1);
  assert.equal(changedExams.totalDuplicates, 4);
  const changedExamItem = changedExams.items.exams.find((item) => item.willUpdate);
  assert.equal(changedExamItem.room, '205');
  const changedExamMerge = mergeIcsPlan(examState, changedExams, {}, '2027-01-04T08:10:00.000Z');
  assert.equal(changedExamMerge.summary.updated, 1);
  assert.equal(changedExamMerge.summary.skippedDuplicates, 3);
  assert.equal(changedExamMerge.changes.learning.exams.length, 4);
  const mathExam = changedExamMerge.changes.learning.exams.find((entry) => entry.title === 'Klausur Mathematik');
  assert.equal(mathExam.room, '205');
  assert.equal(mathExam.id, examMerge.changes.learning.exams.find((entry) => entry.title === 'Klausur Mathematik').id);

  // Geänderter Raum einer IServ-Wochenstunde: aktualisiert statt verdoppelt.
  const iservText = readFixture('iserv-stundenplan-test.ics');
  const iservPlan = planIcsImport(parseIcsCalendar(iservText, { today: TODAY, timeZone: BERLIN }), {
    today: TODAY,
    state: {},
  });
  const iservMerge = mergeIcsPlan({}, iservPlan, {}, '2027-01-04T08:00:00.000Z');
  const iservState = { timetable: iservMerge.changes.timetable, learning: { subjects: [], exams: [] }, events: [] };
  const changedIserv = planIcsImport(
    parseIcsCalendar(iservText.replace('LOCATION:Raum 204', 'LOCATION:Raum 205'), {
      today: TODAY,
      timeZone: BERLIN,
    }),
    { today: TODAY, state: iservState },
  );
  assert.equal(changedIserv.totalUpdates, 1);
  const changedIservMerge = mergeIcsPlan(iservState, changedIserv, {}, '2027-01-04T08:10:00.000Z');
  assert.equal(changedIservMerge.summary.updated, 1);
  assert.equal(changedIservMerge.changes.timetable.mon.length, 2);
  assert.equal(changedIservMerge.changes.timetable.mon.find((lesson) => lesson.start === '07:45').room, '205');
  assert.equal(
    changedIservMerge.changes.timetable.mon.find((lesson) => lesson.start === '07:45').id,
    iservMerge.changes.timetable.mon[0].id,
  );
});

test('Runde 27: ICS bleibt robust bei zu großen, fremden, kaputten und riesigen Dateien', async () => {
  const { parseIcsCalendar } = await import('../../app/src/icsImport.js');
  const huge = parseIcsCalendar('X'.repeat(2_500_001), { today: TODAY });
  assert.equal(huge.ok, false);
  assert.equal(huge.code, 'too-large');
  assert.match(huge.message, /zu groß für den Import auf dem Gerät/);
  assert.doesNotMatch(huge.message, /undefined|Error|stack/i);

  const foreign = parseIcsCalendar('%PDF-1.4\nkein Kalender', { today: TODAY });
  assert.equal(foreign.ok, false);
  assert.equal(foreign.code, 'not-calendar');
  assert.match(foreign.message, /keine gültige ICS-Kalenderdatei/);

  const broken = parseIcsCalendar(
    'BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:x\nDTSTART:20270105T080000\nSUMMARY:Gut\nEND:VEVENT\nEND:VCALENDAR',
    { today: TODAY, timeZone: BERLIN },
  );
  assert.equal(broken.ok, true, 'Einzelne kaputte Zeilen dürfen den Rest nicht verhindern.');

  const events = [];
  for (let index = 0; index < 2100; index += 1) {
    events.push(
      `BEGIN:VEVENT\r\nUID:mass-${index}\r\nDTSTART;TZID=Europe/Berlin:20270105T${String(8 + (index % 8)).padStart(2, '0')}0000\r\nDTEND;TZID=Europe/Berlin:20270105T${String(9 + (index % 8)).padStart(2, '0')}0000\r\nSUMMARY:Termin ${index}\r\nEND:VEVENT`,
    );
  }
  const massIcs = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events.join('\r\n')}\r\nEND:VCALENDAR`;
  assert.ok(massIcs.length < 2_500_000);
  const mass = parseIcsCalendar(massIcs, { today: TODAY, timeZone: BERLIN });
  assert.equal(mass.ok, true);
  assert.equal(mass.occurrences.length, 2000, 'Riesige Kalender werden begrenzt statt den Browser zu blockieren.');
  assert.equal(mass.truncated, 100);
  assert.ok(Array.isArray(mass.occurrences) && mass.occurrences.length > 0, 'Der Import bleibt nutzbar.');
});

test('Runde 27: WebUntis-Test-PDF wird gelesen; unklare Zellen werden gefragt statt geraten', async () => {
  const { parseWebUntisTimetable, planPdfTimetable, WEBUNTIS_PDF_SOURCE } = await import(
    '../../app/src/pdfTimetable.js'
  );
  assert.ok(existsSync(fixture('webuntis-stundenplan-test.pdf')));
  assert.ok(statSync(fixture('webuntis-stundenplan-test.pdf')).size > 5000);
  const pages = await loadPdfPages('webuntis-stundenplan-test.pdf');
  const parsed = parseWebUntisTimetable(pages);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.testFile, true, 'Die Testdatei ist im PDF klar als TESTDATEI gekennzeichnet.');
  assert.match(parsed.title, /Stundenplan Klasse 10b/);
  assert.equal(parsed.rows.length, 25);
  const perDay = parsed.rows.reduce((map, row) => {
    map[row.day] = (map[row.day] || 0) + 1;
    return map;
  }, {});
  assert.deepEqual(perDay, { mon: 5, tue: 5, wed: 5, thu: 5, fri: 5 });

  const find = (day, start) => parsed.rows.find((row) => row.day === day && row.start === start);
  assert.deepEqual(
    [find('mon', '07:45').subject, find('mon', '07:45').room, find('mon', '07:45').start, find('mon', '07:45').end],
    ['Mathematik', '204', '07:45', '08:30'],
  );
  assert.equal(find('wed', '09:25').room, '204');
  assert.equal(find('fri', '11:15').subject, 'Klassenlehrerstunde');
  assert.equal(find('fri', '11:15').room, '112');
  assert.equal(find('fri', '10:25').room, 'Sporthalle');

  const openRows = parsed.rows.filter((row) => row.uncertain.length > 0);
  assert.equal(openRows.length, 2);
  const openSubject = find('tue', '10:25');
  assert.deepEqual(openSubject.uncertain, ['subject']);
  assert.equal(openSubject.subject, '', '„Vertretung“ wird nicht als Fach geraten.');
  assert.equal(openSubject.rawSubject, 'Vertretung');
  assert.equal(openSubject.room, 'Aula');
  const openRoom = find('mon', '11:15');
  assert.deepEqual(openRoom.uncertain, ['room']);
  assert.equal(openRoom.subject, 'Sport');
  assert.equal(openRoom.room, '', '„Raum folgt“ wird nicht als Raum geraten.');
  assert.equal(openRoom.rawRoom, 'folgt');
  assert.equal(parsed.warnings, 2);

  const plan = planPdfTimetable(parsed, { today: TODAY, state: {} });
  assert.equal(plan.ok, true);
  assert.equal(plan.questionsRemaining, 2);
  assert.equal(plan.selectableCount, 23);
  assert.equal(plan.totalNew, 23);
  assert.equal(plan.counts.timetable.new, 23);
  assert.equal(plan.source, WEBUNTIS_PDF_SOURCE);
  assert.equal(plan.sourceLabel, 'aus WebUntis-Stundenplan importiert');
  assert.equal(plan.testFile, true);
  const openItems = plan.items.timetable.filter((item) => item.needsAnswer);
  assert.equal(openItems.length, 2);
  assert.deepEqual(
    openItems.map((item) => item.missing).sort(),
    [['room'], ['subject']],
  );
});

test('Runde 27: Fremde und kaputte PDFs sowie unsinnige Eingaben stürzen nicht ab', async () => {
  const { parseWebUntisTimetable } = await import('../../app/src/pdfTimetable.js');
  const foreignPages = await loadPdfPages('fremd-test.pdf');
  const foreign = parseWebUntisTimetable(foreignPages);
  assert.equal(foreign.ok, false);
  assert.equal(foreign.code, 'not-timetable');
  assert.match(foreign.message, /sieht nicht wie ein WebUntis-Stundenplan aus/);
  assert.equal(foreign.rows, undefined);

  for (const bad of [null, undefined, [], {}, [null], [{ items: null }], [{ items: [{ text: 'Hallo', x: 'kaputt', y: NaN }] }]]) {
    const result = parseWebUntisTimetable(bad);
    assert.equal(result.ok, false);
    assert.equal(typeof result.message, 'string');
    assert.ok(result.message.length > 10);
    assert.doesNotMatch(result.message, /TypeError|undefined|stack/i);
  }
  const onlyText = parseWebUntisTimetable([
    { width: 842, height: 595, items: [{ text: 'Nur ein Satz', x: 40, y: 500, width: 80 }] },
  ]);
  assert.equal(onlyText.ok, false);
  assert.equal(onlyText.code, 'not-timetable');
  const noText = parseWebUntisTimetable([{ width: 842, height: 595, items: [] }]);
  assert.equal(noText.ok, false);
  assert.equal(noText.code, 'no-text');
});

test('Runde 27: PDF-Übernahme führt zusammen, erkennt Doppelte und aktualisiert geänderte Räume', async () => {
  const { parseWebUntisTimetable, planPdfTimetable, WEBUNTIS_PDF_SOURCE } = await import(
    '../../app/src/pdfTimetable.js'
  );
  const { mergeIcsPlan } = await import('../../app/src/icsImport.js');
  const pages = await loadPdfPages('webuntis-stundenplan-test.pdf');
  const parsed = parseWebUntisTimetable(pages);
  const corrected = parsed.rows.map((row) => {
    if (row.rawSubject === 'Vertretung') {
      return { ...row, subject: 'Geschichte', uncertain: row.uncertain.filter((field) => field !== 'subject') };
    }
    if (row.rawRoom === 'folgt') {
      return { ...row, room: '', uncertain: row.uncertain.filter((field) => field !== 'room') };
    }
    return row;
  });
  const answered = { ...parsed, rows: corrected };
  const plan = planPdfTimetable(answered, { today: TODAY, state: {} });
  assert.equal(plan.questionsRemaining, 0);
  assert.equal(plan.totalNew, 25);
  assert.equal(plan.selectableCount, 25);

  const merged = mergeIcsPlan({}, plan, {}, '2027-01-04T08:00:00.000Z');
  assert.deepEqual(merged.summary, { events: 0, exams: 0, timetable: 25, subjects: 0, skippedDuplicates: 0 });
  const timetable = merged.changes.timetable;
  assert.deepEqual(Object.keys(timetable).sort(), ['fri', 'mon', 'thu', 'tue', 'wed']);
  assert.ok(Object.values(timetable).every((lessons) => lessons.length === 5));
  const history = timetable.tue.find((lesson) => lesson.start === '10:25');
  assert.equal(history.subject, 'Geschichte');
  assert.equal(history.room, 'Aula');
  assert.equal(history.source, WEBUNTIS_PDF_SOURCE);
  assert.equal(history.sourceLabel, 'aus WebUntis-Stundenplan importiert');
  const sport = timetable.mon.find((lesson) => lesson.start === '11:15');
  assert.equal(sport.subject, 'Sport');
  assert.equal(sport.room, '');
  assert.equal(sport.source, WEBUNTIS_PDF_SOURCE);

  const state = { timetable, learning: { subjects: [], exams: [], ...merged.changes.learning }, events: [] };
  const stateForMerge = {
    timetable: state.timetable,
    learning: { ...state.learning, subjects: [], exams: [] },
    events: [],
  };
  const again = planPdfTimetable(answered, { today: TODAY, state: stateForMerge });
  assert.equal(again.totalNew, 0);
  assert.equal(again.totalUpdates, 0);
  assert.equal(again.totalDuplicates, 25);
  const second = mergeIcsPlan(stateForMerge, again, {}, '2027-01-04T08:05:00.000Z');
  assert.deepEqual(second.summary, { events: 0, exams: 0, timetable: 0, subjects: 0, skippedDuplicates: 25 });
  assert.equal(second.changes.timetable.mon.length, 5);

  // Auswahl nur eines Teils: nicht angehakte Stunden werden nicht übernommen.
  const subsetUids = plan.items.timetable.filter((item) => !item.needsAnswer).slice(0, 3).map((item) => item.uid);
  const subset = mergeIcsPlan({}, plan, { uids: subsetUids }, '2027-01-04T08:02:00.000Z');
  assert.equal(subset.summary.timetable, 3);
  assert.equal(subset.summary.unselected, 22);
  assert.equal(Object.values(subset.changes.timetable).reduce((sum, lessons) => sum + lessons.length, 0), 3);

  // Raum nachträglich ergänzt: bestehende Stunde wird aktualisiert, nicht doppelt angelegt.
  const withRoom = {
    ...answered,
    rows: corrected.map((row) =>
      row.rawSubject === 'Sport' && row.start === '11:15'
        ? { ...row, room: 'Sporthalle', uncertain: [] }
        : row,
    ),
  };
  const updatedPlan = planPdfTimetable(withRoom, { today: TODAY, state: stateForMerge });
  assert.equal(updatedPlan.totalNew, 0);
  assert.equal(updatedPlan.totalUpdates, 1);
  assert.equal(updatedPlan.totalDuplicates, 25);
  const updateItem = updatedPlan.items.timetable.find((item) => item.willUpdate);
  assert.equal(updateItem.subject, 'Sport');
  assert.equal(updateItem.room, 'Sporthalle');
  const updated = mergeIcsPlan(stateForMerge, updatedPlan, {}, '2027-01-04T08:10:00.000Z');
  assert.equal(updated.summary.updated, 1);
  assert.equal(updated.summary.skippedDuplicates, 24);
  assert.equal(updated.changes.timetable.mon.length, 5);
  const sportLesson = updated.changes.timetable.mon.find((lesson) => lesson.start === '11:15');
  assert.equal(sportLesson.room, 'Sporthalle');
  assert.equal(sportLesson.id, sport.id);
  assert.equal(sportLesson.updatedAt, '2027-01-04T08:10:00.000Z');
});

test('Runde 27: Prüfungsraum bleibt erhalten, erscheint im Tagesblick und im Kalenderimport', async () => {
  const { PUBLIC_VIEW_PATCHES } = await import('../../app/publicViewPatch.js');
  const patched = (name) => {
    const entry = PUBLIC_VIEW_PATCHES.find((item) => item.name === name);
    assert.ok(entry, `Patch ${name} fehlt`);
    return entry.patch(readSource(entry.file));
  };
  const learning = patched('learning.js');
  assert.ok(learning.includes('room: cleanLine(item.room, 40) || \'\''));
  assert.ok(learning.includes("source: item.source === 'ics-import' ? 'ics-import' : 'local'"));
  const learnExams = patched('LearnExams.jsx');
  assert.ok(learnExams.includes('data-exam-room'));
  assert.ok(learnExams.includes('{exam.room ?'));
  assert.ok(learnExams.includes('data-exam-origin="ics"'), 'Der bisherige Herkunfts-Hinweis bleibt erhalten.');
  const timetable = patched('Timetable.jsx');
  assert.ok(timetable.includes('data-timetable-origin="ics"'));
  assert.ok(timetable.includes('data-timetable-origin="pdf"'));
  assert.ok(timetable.includes("lesson.source === 'webuntis-pdf'"));
  assert.ok(timetable.includes('aus WebUntis-PDF importiert'));

  const todayPage = readSource('app/src/TodayPage.jsx');
  assert.match(todayPage, /data-today-exam-room/);
  assert.match(todayPage, /nextExam\.room/);
  assert.match(todayPage, /data-today-exam-countdown/);
  assert.match(todayPage, /Noch \$\{nextExamDays\} Tage bis zur Prüfung/);

  const { buildDayGlance } = await import('../../app/src/dayGlance.js');
  const state = {
    events: [],
    timetable: {},
    tasks: [],
    learning: {
      subjects: [{ id: 'subject-ics-mathematik', name: 'Mathematik', color: 'blue' }],
      exams: [
        {
          id: 'ics-exam-1',
          title: 'Klausur Mathematik',
          subjectId: 'subject-ics-mathematik',
          date: '2027-01-11',
          type: 'klassenarbeit',
          note: 'Raum 204',
          room: '204',
          source: 'ics-import',
          externalId: 'wu-klausur@testdatei:2027-01-11:08:00:0',
        },
      ],
    },
  };
  const morning = buildDayGlance(state, '2027-01-11', new Date(2027, 0, 11, 7, 30));
  assert.equal(morning.period, 'morning');
  assert.equal(morning.examsToday, 1);
  assert.match(morning.text, /1 Prüfung/);
  assert.match(morning.tip, /Wichtigste/);
});

test('Runde 27: Import-UI bleibt lokal, bietet Einzel-Häkchen, PDF-Fragen und klare Meldungen', async () => {
  const panel = readSource('app/src/IcsImportPanel.jsx');
  for (const marker of [
    'data-ics-import',
    'data-ics-file',
    'data-ics-preview',
    'data-ics-apply',
    'data-ics-result',
    'data-ics-error',
    'data-ics-item-check',
    'data-pdf-file',
    'data-pdf-preview',
    'data-pdf-testfile',
    'data-pdf-row',
    'data-pdf-question',
    'data-pdf-field',
    'data-pdf-apply',
    'data-pdf-no-room',
    'data-pdf-toggle-all',
  ]) {
    assert.ok(panel.includes(marker), `${marker} fehlt im Import-Panel.`);
  }
  assert.match(panel, /accept="\.ics,text\/calendar"/);
  assert.match(panel, /accept="\.pdf,application\/pdf"/);
  assert.match(panel, /webcal:/);
  assert.match(panel, /AbortController/);
  assert.match(panel, /Kein Server und keine WebUntis-Zugangsdaten/);
  assert.match(panel, /Doppelte Einträge werden erkannt/);
  assert.match(panel, /Unklare Stellen fragt die App ab, statt zu\s+raten/);
  assert.match(panel, /Zusammenführen statt Überschreiben/);
  assert.match(panel, /doppelt übersprungen/);
  assert.match(panel, /nicht ausgewählt/);
  assert.equal((panel.match(/\bfetch\(/g) || []).length, 1, 'Nur der ausdrückliche ICS-Link-Abruf nutzt fetch.');
  assert.match(panel, /fetch\(parsedUrl\.href/);
  assert.doesNotMatch(panel, /XMLHttpRequest|WebSocket|name=["']password|type=["']password/i);
  assert.equal(panel.includes('webuntis.com'), false);

  const reader = readSource('app/src/pdfTextReader.js');
  assert.equal(reader.includes('fetch('), false, 'Der PDF-Leser liest nur die ausgewählte Datei.');
  assert.equal(reader.includes('XMLHttpRequest'), false);
  assert.equal(reader.includes('WebSocket'), false);
  assert.match(reader, /pdfjs-dist/);
  assert.match(reader, /MAX_TIMETABLE_PDF_BYTES = 8_000_000/);
  assert.match(reader, /höchstens 8 MB/);
  assert.match(reader, /höchstens \$\{MAX_TIMETABLE_PDF_PAGES\} Seiten/);
  assert.match(reader, /Das PDF konnte nicht geöffnet werden/);
  assert.doesNotMatch(reader, /console\.(log|warn|error)/);

  const pdfParser = readSource('app/src/pdfTimetable.js');
  assert.equal(pdfParser.includes('fetch('), false);
  assert.equal(pdfParser.includes('XMLHttpRequest'), false);
  assert.equal(pdfParser.includes('localStorage'), false);
  assert.equal(pdfParser.includes('webuntis.com'), false);
  assert.ok(pdfParser.includes("export const WEBUNTIS_PDF_SOURCE = 'webuntis-pdf';"));
  assert.ok(pdfParser.includes('SUBJECT_PLACEHOLDER_RE'));
  assert.ok(pdfParser.includes('ROOM_PLACEHOLDER_RE'));

  const css = readSource('app/src/publicPolish.css');
  for (const selector of ['.dc-pdf-row', '.dc-pdf-question', '.dc-pdf-testfile', '.dc-ics-item-check', '.learn-exam__room']) {
    assert.ok(css.includes(selector), `${selector} fehlt im R27-CSS.`);
  }
  assert.ok(statSync(fixture('fremd-test.pdf')).size > 500);
  for (const file of [
    'webuntis-klausuren-test.ics',
    'iserv-stundenplan-test.ics',
    'handy-kalender-test.ics',
  ]) {
    assert.match(readFixture(file), /TESTDATEI/i, `${file} ist klar als Testdatei gekennzeichnet.`);
  }
});


test('Runde 27: verschobene ICS-Einträge mit gleicher UID werden aktualisiert, nicht dupliziert', async () => {
  const { parseIcsCalendar, planIcsImport, mergeIcsPlan } = await import(
    '../../app/src/icsImport.js'
  );
  const parse = (text) => parseIcsCalendar(text, { today: TODAY, timeZone: BERLIN });

  // 1) Termin verschoben: gleiche UID, neuer Tag und neue Uhrzeit.
  const handyText = readFixture('handy-kalender-test.ics');
  const handyPlan = planIcsImport(parse(handyText), { today: TODAY, state: {} });
  const handyMerge = mergeIcsPlan({}, handyPlan, {}, '2027-01-04T08:00:00.000Z');
  const handyState = { events: handyMerge.changes.events, timetable: {}, learning: { subjects: [], exams: [] } };
  const movedHandyText = handyText
    .replace(/20270112T150000/g, '20270113T150000')
    .replace(/20270112T160000/g, '20270113T160000');
  const movedHandyPlan = planIcsImport(parse(movedHandyText), { today: TODAY, state: handyState });
  assert.equal(movedHandyPlan.totalNew, 0, 'Ein verschobener Termin ist kein neuer Termin.');
  assert.equal(movedHandyPlan.totalUpdates, 1);
  const movedEvent = movedHandyPlan.items.events.find((item) => item.willUpdate);
  assert.equal(movedEvent.title, 'Zahnarzt');
  assert.equal(movedEvent.date, '2027-01-13');
  assert.equal(movedEvent.start, '21:00');
  assert.equal(movedEvent.duplicate, true);
  const movedHandyMerge = mergeIcsPlan(handyState, movedHandyPlan, {}, '2027-01-04T08:10:00.000Z');
  assert.equal(movedHandyMerge.summary.updated, 1);
  assert.equal(movedHandyMerge.changes.events.length, 11, 'Der alte Termin bleibt nicht zusätzlich stehen.');
  const movedDentist = movedHandyMerge.changes.events.find((entry) => entry.title === 'Zahnarzt');
  assert.equal(movedDentist.date, '2027-01-13');
  assert.equal(movedDentist.id, handyMerge.changes.events.find((entry) => entry.title === 'Zahnarzt').id);
  assert.equal(movedHandyMerge.changes.events.filter((entry) => entry.title === 'Zahnarzt').length, 1);

  // 2) Klausur verschoben und Fach gewechselt: neues Fach wird angelegt, keine tote subjectId.
  const examText = readFixture('webuntis-klausuren-test.ics');
  const examPlan = planIcsImport(parse(examText), { today: TODAY, state: {} });
  const examMerge = mergeIcsPlan({}, examPlan, {}, '2027-01-04T08:00:00.000Z');
  const examState = { events: [], timetable: {}, learning: examMerge.changes.learning };
  const movedExamText = examText
    .replace(/20270118T080000/g, '20270119T080000')
    .replace(/20270118T100000/g, '20270119T100000')
    .replace('SUMMARY:Klausur Mathematik', 'SUMMARY:Klausur Chemie');
  const movedExamPlan = planIcsImport(parse(movedExamText), { today: TODAY, state: examState });
  assert.equal(movedExamPlan.totalNew, 0);
  assert.equal(movedExamPlan.totalUpdates, 1);
  const movedExam = movedExamPlan.items.exams.find((item) => item.willUpdate);
  assert.equal(movedExam.date, '2027-01-19');
  assert.equal(movedExam.subjectName, 'Chemie');
  assert.equal(movedExam.newSubject, true);
  assert.ok(movedExamPlan.newSubjects.some((subject) => subject.name === 'Chemie'), 'Das neue Fach wird zur Anlage geplant.');
  const movedExamMerge = mergeIcsPlan(examState, movedExamPlan, {}, '2027-01-04T08:10:00.000Z');
  assert.equal(movedExamMerge.summary.updated, 1);
  assert.equal(movedExamMerge.summary.subjects, 1);
  assert.equal(movedExamMerge.changes.learning.exams.length, 4);
  const chemieExam = movedExamMerge.changes.learning.exams.find((entry) => entry.title === 'Klausur Chemie');
  assert.equal(chemieExam.id, examMerge.changes.learning.exams.find((entry) => entry.title === 'Klausur Mathematik').id);
  assert.equal(chemieExam.date, '2027-01-19');
  assert.equal(chemieExam.subjectId, 'subject-ics-chemie');
  const subjectIds = new Set(movedExamMerge.changes.learning.subjects.map((subject) => subject.id));
  assert.ok(subjectIds.has(chemieExam.subjectId), 'Die subjectId der aktualisierten Klausur zeigt auf ein vorhandenes Fach.');
  assert.ok(movedExamMerge.changes.learning.subjects.some((subject) => subject.name === 'Chemie'));

  // 3) Wochenstunde verschoben: gleiche UID, neue Zeit am selben Tag.
  const iservText = readFixture('iserv-stundenplan-test.ics');
  const iservPlan = planIcsImport(parse(iservText), { today: TODAY, state: {} });
  const iservMerge = mergeIcsPlan({}, iservPlan, {}, '2027-01-04T08:00:00.000Z');
  const iservState = { timetable: iservMerge.changes.timetable, learning: { subjects: [], exams: [] }, events: [] };
  const movedIservText = iservText
    .replace(/20270104T074500/g, '20270104T081500')
    .replace(/20270104T083000/g, '20270104T090000');
  const movedIservPlan = planIcsImport(parse(movedIservText), { today: TODAY, state: iservState });
  assert.equal(movedIservPlan.totalNew, 0);
  assert.equal(movedIservPlan.totalUpdates, 1);
  const movedLessonItem = movedIservPlan.items.timetable.find((item) => item.willUpdate);
  assert.equal(movedLessonItem.subject, 'Mathematik');
  assert.equal(movedLessonItem.start, '08:15');
  assert.equal(movedLessonItem.end, '09:00');
  const movedIservMerge = mergeIcsPlan(iservState, movedIservPlan, {}, '2027-01-04T08:10:00.000Z');
  assert.equal(movedIservMerge.summary.updated, 1);
  assert.equal(movedIservMerge.changes.timetable.mon.length, 2, 'Die verschobene Stunde wird ersetzt, nicht doppelt angelegt.');
  assert.equal(movedIservMerge.changes.timetable.mon.filter((lesson) => lesson.subject === 'Mathematik').length, 1);
  const movedLesson = movedIservMerge.changes.timetable.mon.find((lesson) => lesson.subject === 'Mathematik');
  assert.equal(movedLesson.id, iservMerge.changes.timetable.mon.find((lesson) => lesson.start === '07:45').id);
  assert.equal(movedLesson.start, '08:15');
  assert.equal(movedLesson.end, '09:00');
});

test('Runde 27: nicht zuordenbare PDF-Zellen werden gezählt und ehrlich gemeldet; Samstag ist wählbar', async () => {
  const { parseWebUntisTimetable, planPdfTimetable, PDF_DAY_OPTIONS } = await import(
    '../../app/src/pdfTimetable.js'
  );
  const pages = await loadPdfPages('webuntis-stundenplan-test.pdf');
  const parsed = parseWebUntisTimetable(pages);
  assert.equal(parsed.skipped, 0, 'Die saubere Testdatei hat keine übersprungenen Zellen.');
  assert.ok(PDF_DAY_OPTIONS.some((option) => option.value === 'sat' && option.label === 'Samstag'));
  assert.ok(PDF_DAY_OPTIONS.some((option) => option.value === 'sun' && option.label === 'Sonntag'));

  const withStray = pages.map((page, index) =>
    index === 0
      ? {
          ...page,
          items: [
            ...page.items,
            { text: 'Unklarer Zusatz', x: page.width - 7, y: 485, width: 40, height: 8 },
          ],
        }
      : page,
  );
  const dirty = parseWebUntisTimetable(withStray);
  assert.equal(dirty.ok, true);
  assert.equal(dirty.rows.length, 25);
  assert.equal(dirty.skipped, 1, 'Text im Raster, der keiner Spalte/Zeile zuzuordnen ist, wird nicht still verworfen.');
  const plan = planPdfTimetable(dirty, { today: TODAY, state: {} });
  assert.equal(plan.skipped, 1);
  assert.equal(plan.totalNew, 23);
});
