import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createAppServer } from '../app.mjs';
import { addDaysKey, normalizeServerBase } from '../lib/webuntis.mjs';
import { mergeCalendarEvents, mergeWebuntisData } from '../../src/lib/imported.js';

const pad2 = (value) => String(value).padStart(2, '0');
const localKey = (date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const untis = (key) => key.replace(/-/g, '');

const today = localKey(new Date());
const d1 = addDaysKey(today, 1);
const d2 = addDaysKey(today, 2);
const d3 = addDaysKey(today, 3);
const dayBeforeYesterday = addDaysKey(today, -2);
const lastWeek = addDaysKey(today, -5);

let tmpRoot;
let dataDir;
let distDir;
let mockServer;
let mockPort;
let mockState;
let mockBase;
let appServer;
let appPort;
let appBase;

function createMockState() {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tagesklar Test//DE',
    'BEGIN:VEVENT',
    'UID:test-1',
    `DTSTART;VALUE=DATE:${untis(d2)}`,
    `DTEND;VALUE=DATE:${untis(addDaysKey(d2, 1))}`,
    'SUMMARY:Studienfahrt',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:test-2',
    `DTSTART;TZID=Europe/Berlin:${untis(d1)}T163000`,
    `DTEND;TZID=Europe/Berlin:${untis(d1)}T180000`,
    'SUMMARY:Elternabend',
    'LOCATION:Aula',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return {
    limited: false,
    calendarStatus: 200,
    ics,
    requests: [],
  };
}

function mockSend(res, status, payload, headers = {}) {
  const isString = typeof payload === 'string';
  const body = isString ? payload : JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': isString ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    ...headers,
  });
  res.end(body);
}

async function handleMock(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  let json = null;
  try {
    json = raw ? JSON.parse(raw) : null;
  } catch {
    json = null;
  }
  mockState.requests.push({
    method: req.method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
    body: json,
    cookie: req.headers.cookie || '',
  });

  if (url.pathname === '/calendar.ics') {
    if (mockState.calendarStatus !== 200) {
      mockSend(res, mockState.calendarStatus, 'Fehler');
      return;
    }
    mockSend(res, 200, mockState.ics, { 'Content-Type': 'text/calendar; charset=utf-8' });
    return;
  }
  if (url.pathname === '/notcalendar') {
    mockSend(res, 200, '<html>Kein Kalender</html>', { 'Content-Type': 'text/html' });
    return;
  }
  if (url.pathname === '/calendar-private.ics') {
    mockSend(res, 403, 'Access denied');
    return;
  }

  if (url.pathname === '/WebUntis/jsonrpc.do' && req.method === 'POST') {
    const method = json?.method;
    const params = json?.params || {};
    const school = url.searchParams.get('school');
    const id = json?.id;
    const authed = (req.headers.cookie || '').includes('JSESSIONID=SESS-TEST');
    const rpcError = (code, message) =>
      mockSend(res, 200, { jsonrpc: '2.0', id, error: { code, message } });
    const rpcResult = (result) => mockSend(res, 200, { jsonrpc: '2.0', id, result });

    if (method === 'authenticate') {
      if (school !== 'testschule') {
        rpcError(-8500, 'school not found');
        return;
      }
      if (params.user === 'blocked') {
        rpcError(-8998, 'user blocked');
        return;
      }
      if (params.user === 'legacycode') {
        mockSend(res, 200, { jsonrpc: '2.0', id, result: { code: 4010 } });
        return;
      }
      if (params.user !== 'schueler' || params.password !== 'pw-geheim') {
        rpcError(-8504, 'bad credentials');
        return;
      }
      mockSend(
        res,
        200,
        {
          jsonrpc: '2.0',
          id,
          result: { sessionId: 'SESS-TEST', personType: 5, personId: 42, klasseId: 7 },
        },
        { 'Set-Cookie': 'JSESSIONID=SESS-TEST; Path=/; HttpOnly' },
      );
      return;
    }

    if (!authed) {
      rpcError(-8520, 'not authenticated');
      return;
    }
    if (method === 'logout') {
      rpcResult({});
      return;
    }
    if (method === 'getTimetable') {
      rpcResult([
        {
          id: 9001,
          date: Number(untis(d1)),
          startTime: 800,
          endTime: 845,
          code: 'cancelled',
          substText: 'Stunde entfällt',
          su: [{ id: 1, name: 'MA', longname: 'Mathematik' }],
          ro: [{ id: 2, name: 'B204', longname: 'B 204' }],
          kl: [{ id: 1, name: '10a' }],
          te: [{ id: 3, name: 'Mue' }],
        },
        {
          id: 9002,
          date: Number(untis(d1)),
          startTime: 855,
          endTime: 940,
          su: [{ id: 2, name: 'DE', longname: 'Deutsch' }],
          ro: [{ id: 4, name: 'A112' }],
        },
        {
          id: 9003,
          date: Number(untis(d2)),
          startTime: 1000,
          endTime: 1045,
          su: [{ id: 1, name: 'MA', longname: 'Mathematik' }],
          ro: [{ id: 2, name: 'B204' }],
        },
        {
          id: 9004,
          date: Number(untis(addDaysKey(today, 13))),
          startTime: 800,
          endTime: 845,
          su: [{ id: 3, name: 'EN', longname: 'Englisch' }],
          ro: [{ id: 5, name: 'A001' }],
        },
      ]);
      return;
    }
    if (method === 'getExamTypes') {
      if (mockState.limited) {
        rpcError(-8509, 'no right for getExamTypes()');
        return;
      }
      rpcResult([{ id: 1, name: 'KA', longName: 'Klassenarbeit' }]);
      return;
    }
    if (method === 'getExams' || method === 'getSubjects') {
      rpcError(-8509, `no right for ${method}()`);
      return;
    }
    rpcError(-8509, `no right for ${method}()`);
    return;
  }

  if (url.pathname === '/WebUntis/api/exams') {
    if (!(req.headers.cookie || '').includes('JSESSIONID=SESS-TEST')) {
      mockSend(res, 401, { error: 'not authenticated' });
      return;
    }
    if (mockState.limited) {
      mockSend(res, 403, { errorCode: 'FORBIDDEN', errorMessage: 'Access Denied' });
      return;
    }
    mockSend(res, 200, {
      data: {
        exams: [
          {
            id: 7001,
            examType: 'Klassenarbeit',
            name: '2. Klassenarbeit',
            subject: 'Mathematik',
            examDate: Number(untis(d3)),
            startTime: 800,
            endTime: 945,
            rooms: ['B204'],
            text: 'Stoff: Kapitel 1–3',
          },
        ],
      },
    });
    return;
  }

  if (url.pathname === '/WebUntis/api/homeworks/lessons') {
    if (!(req.headers.cookie || '').includes('JSESSIONID=SESS-TEST')) {
      mockSend(res, 401, { error: 'not authenticated' });
      return;
    }
    mockSend(res, 200, {
      data: {
        homeworks: [
          {
            id: 501,
            lessonId: 9001,
            date: Number(untis(today)),
            dueDate: Number(untis(d2)),
            text: 'Arbeitsblatt 5 lösen',
            remark: 'S. 45',
            completed: false,
          },
          {
            id: 502,
            lessonId: 9002,
            date: Number(untis(today)),
            dueDate: Number(untis(d3)),
            text: 'Vokabeln wiederholen',
            remark: '',
            completed: true,
          },
        ],
        lessons: [
          { id: 9001, subject: 'Mathematik', lessonType: 'ls' },
          { id: 9002, subject: 'Deutsch', lessonType: 'ls' },
        ],
        teachers: [],
      },
    });
    return;
  }

  if (url.pathname === '/WebUntis/api/classreg/absences/students') {
    if (!(req.headers.cookie || '').includes('JSESSIONID=SESS-TEST')) {
      mockSend(res, 401, { error: 'not authenticated' });
      return;
    }
    if (mockState.limited) {
      mockSend(res, 403, { errorCode: 'FORBIDDEN' });
      return;
    }
    mockSend(res, 200, {
      data: {
        absences: [
          {
            id: 77,
            startDate: Number(untis(dayBeforeYesterday)),
            endDate: Number(untis(dayBeforeYesterday)),
            startTime: 800,
            endTime: 935,
            isExcused: true,
            reason: 'Krank',
            text: '',
          },
          {
            id: 78,
            startDate: Number(untis(lastWeek)),
            endDate: Number(untis(lastWeek)),
            startTime: 800,
            endTime: 845,
            isExcused: false,
            reason: '',
            text: '',
          },
        ],
      },
    });
    return;
  }

  mockSend(res, 404, 'nicht gefunden');
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

async function api(pathname, { method = 'GET', body } = {}) {
  const response = await fetch(`${appBase}${pathname}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

before(async () => {
  tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tagesklar-test-'));
  dataDir = path.join(tmpRoot, 'data');
  distDir = path.join(tmpRoot, 'dist');
  await fs.mkdir(path.join(distDir, 'assets'), { recursive: true });
  await fs.writeFile(path.join(distDir, 'index.html'), '<!doctype html><title>Tagesklar Test</title>');
  await fs.writeFile(path.join(distDir, 'assets', 'app-abc123.js'), 'console.log("app");');
  await fs.writeFile(path.join(tmpRoot, 'secret.txt'), 'geheim');

  mockState = createMockState();
  mockServer = http.createServer((req, res) => {
    handleMock(req, res).catch(() => {
      if (!res.headersSent) mockSend(res, 500, { error: 'mock failure' });
    });
  });
  mockPort = await listen(mockServer);
  mockBase = `http://127.0.0.1:${mockPort}`;

  appServer = createAppServer({ dataDir, distDir });
  appPort = await listen(appServer);
  appBase = `http://127.0.0.1:${appPort}`;
});

after(async () => {
  try {
    appServer?.close();
    appServer?.closeAllConnections?.();
  } catch {
    // ignore
  }
  try {
    mockServer?.close();
    mockServer?.closeAllConnections?.();
  } catch {
    // ignore
  }
  if (tmpRoot) await fs.rm(tmpRoot, { recursive: true, force: true });
});

test('normalizes WebUntis server addresses, including pasted login addresses', () => {
  assert.equal(normalizeServerBase('wolke.webuntis.com'), 'https://wolke.webuntis.com');
  assert.equal(
    normalizeServerBase('https://wolke.webuntis.com/WebUntis/?school=abc#login'),
    'https://wolke.webuntis.com',
  );
  assert.equal(
    normalizeServerBase('https://schule.example/WebUntis/jsonrpc.do?school=x'),
    'https://schule.example',
  );
  assert.equal(
    normalizeServerBase('https://schule.example/untis/WebUntis/'),
    'https://schule.example/untis',
  );
  assert.equal(normalizeServerBase('http://127.0.0.1:8790/'), 'http://127.0.0.1:8790');
  assert.throws(() => normalizeServerBase(''), /WebUntis-Server/);
});

test('health and initial source state', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);

  const sources = await api('/api/sources');
  assert.equal(sources.status, 200);
  assert.equal(sources.data.ok, true);
  assert.equal(sources.data.calendar, null);
  assert.equal(sources.data.webuntis, null);
});

test('calendar: validation and clear German errors', async () => {
  const empty = await api('/api/sources/calendar/test', { method: 'POST', body: { url: '' } });
  assert.equal(empty.status, 400);
  assert.match(empty.data.error, /ICS-Adresse/);

  const invalid = await api('/api/sources/calendar/test', {
    method: 'POST',
    body: { url: 'ftp://example.org/kalender.ics' },
  });
  assert.equal(invalid.status, 400);
  assert.match(invalid.data.error, /https/);

  const missing = await api('/api/sources/calendar/test', {
    method: 'POST',
    body: { url: `${mockBase}/fehlt.ics` },
  });
  assert.equal(missing.status, 502);
  assert.match(missing.data.error, /nicht gefunden/);

  const forbidden = await api('/api/sources/calendar/test', {
    method: 'POST',
    body: { url: `${mockBase}/calendar-private.ics`, name: 'Test' },
  });
  assert.equal(forbidden.status, 502);
  assert.match(forbidden.data.error, /nicht öffentlich erreichbar/);

  const notCalendar = await api('/api/sources/calendar/test', {
    method: 'POST',
    body: { url: `${mockBase}/notcalendar` },
  });
  assert.equal(notCalendar.status, 422);
  assert.match(notCalendar.data.error, /keinen Kalender im ICS-Format/);

  const syncWithout = await api('/api/sync/calendar', { method: 'POST' });
  assert.equal(syncWithout.status, 400);
  assert.match(syncWithout.data.error, /Kein Kalender verbunden/);

  // Failed attempts must not leave a stored connection behind.
  const sources = await api('/api/sources');
  assert.equal(sources.data.calendar, null);
});

test('calendar: connect, mask secret link, sync and recover from errors', async () => {
  const secretUrl = `${mockBase}/calendar.ics?token=tok-abc-999`;
  const connect = await api('/api/sources/calendar/test', {
    method: 'POST',
    body: { url: secretUrl, name: 'Familie' },
  });
  assert.equal(connect.status, 200);
  assert.equal(connect.data.ok, true);
  assert.equal(connect.data.events.length, 2);
  assert.equal(connect.data.calendar.connected, true);
  assert.equal(connect.data.calendar.name, 'Familie');
  assert.equal(connect.data.calendar.lastCount, 2);
  assert.equal(connect.data.calendar.lastStatus, 'ok');
  assert.ok(connect.data.calendar.lastSyncAt);
  assert.match(connect.data.calendar.urlMasked, /^http:\/\/127\.0\.0\.1:\d+\//);
  assert.equal(connect.data.calendar.urlMasked.includes('tok-abc-999'), false);

  const ids = connect.data.events.map((event) => event.externalId);
  assert.deepEqual(ids, [`ics:test-2:${d1}`, `ics:test-1:${d2}`]);

  const listed = await api('/api/sources');
  assert.equal(JSON.stringify(listed.data).includes('tok-abc-999'), false);
  assert.equal(JSON.stringify(listed.data).includes('"url"'), false);
  assert.equal(listed.data.calendar.name, 'Familie');

  // Credentials file lives on this PC and keeps the full link.
  const stored = JSON.parse(await fs.readFile(path.join(dataDir, 'sources.json'), 'utf8'));
  assert.equal(stored.calendar.url, secretUrl);
  assert.equal(stored.calendar.name, 'Familie');

  // Frontend merge twice: no duplicates.
  const localEvent = {
    id: 'local-1',
    title: 'Eigen',
    date: d1,
    start: '18:00',
    end: '19:00',
    source: 'local',
    externalId: null,
  };
  const base = { events: [localEvent], tasks: [], schoolLessons: [], absences: [] };
  const once = mergeCalendarEvents(base, {
    events: connect.data.events,
    calendarName: connect.data.calendar.name,
  });
  const twice = mergeCalendarEvents(once, {
    events: connect.data.events,
    calendarName: connect.data.calendar.name,
  });
  assert.equal(once.events.length, 3);
  assert.equal(twice.events.length, 3);
  assert.deepEqual(
    twice.events.map((event) => event.id).sort(),
    once.events.map((event) => event.id).sort(),
  );
  const imported = twice.events.find((event) => event.externalId === `ics:test-1:${d2}`);
  assert.equal(imported.allDay, true);
  assert.equal(imported.source, 'calendar');
  assert.equal(imported.calendarName, 'Familie');

  // Manual refresh with the stored connection (empty url in form).
  const sync = await api('/api/sync/calendar', { method: 'POST' });
  assert.equal(sync.status, 200);
  assert.equal(sync.data.events.length, 2);

  // Feed temporarily gone: clear German error + stored status.
  mockState.calendarStatus = 404;
  const failed = await api('/api/sync/calendar', { method: 'POST' });
  assert.equal(failed.status, 502);
  assert.match(failed.data.error, /nicht gefunden/);
  assert.equal(failed.data.calendar.lastStatus, 'error');
  const afterFail = await api('/api/sources');
  assert.equal(afterFail.data.calendar.lastStatus, 'error');
  assert.match(afterFail.data.calendar.lastError, /nicht gefunden/);

  // A wrong new URL does not destroy the working connection.
  const wrongNew = await api('/api/sources/calendar/test', {
    method: 'POST',
    body: { url: `${mockBase}/fehlt.ics`, name: 'Kaputt' },
  });
  assert.equal(wrongNew.status, 502);
  const stillOld = await api('/api/sources');
  assert.equal(stillOld.data.calendar.name, 'Familie');
  assert.equal(stillOld.data.calendar.lastStatus, 'error');

  // Recovery with the stored link.
  mockState.calendarStatus = 200;
  const recover = await api('/api/sources/calendar/test', {
    method: 'POST',
    body: { url: '', name: 'Familie' },
  });
  assert.equal(recover.status, 200);
  assert.equal(recover.data.calendar.lastStatus, 'ok');
  assert.equal(recover.data.calendar.lastError, null);
});

test('WebUntis: field validation and login errors in German', async () => {
  const empty = await api('/api/sources/webuntis/test', { method: 'POST', body: {} });
  assert.equal(empty.status, 400);
  assert.match(empty.data.error, /Schule, Server, Benutzername/);

  const noPassword = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: 'testschule', server: mockBase, username: 'schueler', password: '' },
  });
  assert.equal(noPassword.status, 400);
  assert.match(noPassword.data.error, /Passwort/);

  const badServer = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: 'testschule', server: 'https://user:pw@example.org', username: 'schueler', password: 'x' },
  });
  assert.equal(badServer.status, 400);
  assert.match(badServer.data.error, /ohne Benutzername und Passwort/);

  const wrongPassword = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: 'testschule', server: mockBase, username: 'schueler', password: 'falsch' },
  });
  assert.equal(wrongPassword.status, 401);
  assert.match(wrongPassword.data.error, /Benutzername oder Passwort ist falsch/);

  const legacyShape = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: 'testschule', server: mockBase, username: 'legacycode', password: 'egal' },
  });
  assert.equal(legacyShape.status, 401);
  assert.match(legacyShape.data.error, /Benutzername oder Passwort ist falsch/);

  const wrongSchool = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: 'gibtsnicht', server: mockBase, username: 'schueler', password: 'pw-geheim' },
  });
  assert.equal(wrongSchool.status, 404);
  assert.match(wrongSchool.data.error, /Schule wurde auf diesem Server nicht gefunden/);

  const blocked = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: 'testschule', server: mockBase, username: 'blocked', password: 'egal' },
  });
  assert.equal(blocked.status, 403);
  assert.match(blocked.data.error, /gesperrt/);

  const none = await api('/api/sources');
  assert.equal(none.data.webuntis, null);
});

test('WebUntis: connect and sync timetable, exams, homework and absences', async () => {
  mockState.requests.length = 0;
  const connect = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: 'testschule', server: mockBase, username: 'schueler', password: 'pw-geheim' },
  });
  assert.equal(connect.status, 200);
  assert.equal(connect.data.webuntis.connected, true);
  assert.equal(connect.data.webuntis.school, 'testschule');
  assert.equal(connect.data.webuntis.username, 'schueler');
  assert.equal(connect.data.webuntis.server, mockBase);
  assert.equal('password' in connect.data.webuntis, false);
  const publicJson = JSON.stringify((await api('/api/sources')).data);
  assert.equal(publicJson.includes('pw-geheim'), false);

  const stored = JSON.parse(await fs.readFile(path.join(dataDir, 'sources.json'), 'utf8'));
  assert.equal(stored.webuntis.password, 'pw-geheim');

  mockState.requests.length = 0;
  const sync = await api('/api/sync/webuntis', { method: 'POST' });
  assert.equal(sync.status, 200);
  assert.equal(sync.data.ok, true);
  assert.equal(sync.data.lessons.length, 4);
  assert.equal(sync.data.exams.length, 1);
  assert.equal(sync.data.homework.length, 2);
  assert.equal(sync.data.absences.length, 2);
  assert.deepEqual(sync.data.unavailable, {});
  assert.equal(sync.data.webuntis.lastStatus, 'ok');
  assert.equal(sync.data.webuntis.lastSyncAt !== null, true);
  assert.deepEqual(sync.data.counts, {
    lessons: 4,
    exams: 1,
    homework: 2,
    absences: 2,
    unavailable: {},
  });

  const firstLesson = sync.data.lessons[0];
  assert.equal(firstLesson.date, d1);
  assert.equal(firstLesson.start, '08:00');
  assert.equal(firstLesson.end, '08:45');
  assert.equal(firstLesson.subject, 'Mathematik');
  assert.equal(firstLesson.room, 'B204');
  assert.equal(firstLesson.cancelled, true);
  assert.match(firstLesson.note, /Stunde entfällt/);
  assert.equal(firstLesson.externalId, `webuntis:lesson:9001:${d1}:08:00`);
  assert.equal(sync.data.lessons[1].start, '08:55');
  assert.equal(sync.data.lessons[1].subject, 'Deutsch');
  assert.equal(sync.data.lessons[3].date, addDaysKey(today, 13));

  const exam = sync.data.exams[0];
  assert.equal(exam.externalId, 'webuntis:exam:7001');
  assert.equal(exam.title, 'Arbeit: Mathematik – 2. Klassenarbeit');
  assert.equal(exam.date, d3);
  assert.equal(exam.start, '08:00');
  assert.equal(exam.end, '09:45');
  assert.match(exam.title, /Klassenarbeit/);
  assert.match(exam.note, /B204/);
  assert.match(exam.note, /Kapitel 1–3/);

  const hw1 = sync.data.homework.find((item) => item.externalId === 'webuntis:hw:501');
  assert.equal(hw1.title, 'Arbeitsblatt 5 lösen');
  assert.equal(hw1.subject, 'Mathematik');
  assert.equal(hw1.dueDate, d2);
  assert.equal(hw1.done, false);
  const hw2 = sync.data.homework.find((item) => item.externalId === 'webuntis:hw:502');
  assert.equal(hw2.subject, 'Deutsch');
  assert.equal(hw2.done, true);

  assert.equal(sync.data.absences[0].date, dayBeforeYesterday);
  assert.equal(sync.data.absences[0].excused, true);
  assert.equal(sync.data.absences[0].reason, 'Krank');
  assert.equal(sync.data.absences[1].excused, false);

  // Protocol details: right endpoint, dates and fields.
  const auth = mockState.requests.find((entry) => entry.body?.method === 'authenticate');
  assert.ok(auth);
  assert.equal(auth.query.school, 'testschule');
  assert.equal(auth.body.params.client, 'Tagesklar');
  const timetableCall = mockState.requests.find((entry) => entry.body?.method === 'getTimetable');
  assert.ok(timetableCall);
  assert.equal(timetableCall.body.params.options.element.id, 42);
  assert.equal(timetableCall.body.params.options.element.type, 5);
  assert.equal(timetableCall.body.params.options.startDate, Number(untis(today)));
  assert.equal(timetableCall.body.params.options.endDate, Number(untis(addDaysKey(today, 13))));
  assert.equal(timetableCall.body.params.options.showLsText, true);
  assert.match(timetableCall.cookie, /JSESSIONID=SESS-TEST/);
  assert.ok(mockState.requests.some((entry) => entry.body?.method === 'logout'));

  const examsCall = mockState.requests.find((entry) => entry.path === '/WebUntis/api/exams');
  assert.equal(examsCall.query.startDate, untis(today));
  assert.equal(examsCall.query.endDate, untis(addDaysKey(today, 14)));
  const hwCall = mockState.requests.find((entry) => entry.path === '/WebUntis/api/homeworks/lessons');
  assert.equal(hwCall.query.startDate, untis(addDaysKey(today, -14)));
  assert.equal(hwCall.query.endDate, untis(addDaysKey(today, 14)));
  const absCall = mockState.requests.find(
    (entry) => entry.path === '/WebUntis/api/classreg/absences/students',
  );
  assert.equal(absCall.query.studentId, '42');
  assert.equal(absCall.query.startDate, untis(addDaysKey(today, -14)));
  assert.equal(absCall.query.endDate, untis(addDaysKey(today, 14)));

  // Frontend merge: repeated sync adds nothing twice and keeps local data.
  const base = {
    events: [
      { id: 'local-1', title: 'Eigen', date: d1, start: '18:00', end: '19:00', source: 'local' },
    ],
    tasks: [
      {
        id: 'local-task',
        title: 'Lokal',
        subject: '',
        dueDate: d1,
        priority: 'normal',
        repeat: 'none',
        done: false,
        source: 'local',
      },
    ],
    schoolLessons: [],
    absences: [],
  };
  const once = mergeWebuntisData(base, sync.data);
  const twice = mergeWebuntisData(once, sync.data);
  assert.equal(once.schoolLessons.length, 4);
  assert.equal(twice.schoolLessons.length, 4);
  assert.equal(twice.tasks.length, 3);
  assert.equal(twice.events.length, 2);
  assert.equal(twice.absences.length, 2);
  assert.equal(twice.events.filter((event) => event.source === 'webuntis').length, 1);
  assert.equal(twice.tasks.filter((task) => task.source === 'webuntis').length, 2);
  assert.deepEqual(
    twice.schoolLessons.map((lesson) => lesson.id).sort(),
    once.schoolLessons.map((lesson) => lesson.id).sort(),
  );
});

test('WebUntis: missing permissions are reported as unavailable, sync still works', async () => {
  mockState.limited = true;
  const sync = await api('/api/sync/webuntis', { method: 'POST' });
  assert.equal(sync.status, 200);
  assert.equal(sync.data.ok, true);
  assert.equal(sync.data.lessons.length, 4);
  assert.equal(sync.data.exams.length, 0);
  assert.equal(sync.data.homework.length, 2);
  assert.equal(sync.data.absences.length, 0);
  assert.equal(sync.data.unavailable.exams, true);
  assert.equal(sync.data.unavailable.absences, true);
  assert.equal(sync.data.unavailable.homework, undefined);
  assert.equal(sync.data.webuntis.counts.unavailable.exams, true);
  assert.equal(sync.data.webuntis.lastStatus, 'ok');

  const listed = await api('/api/sources');
  assert.equal(listed.data.webuntis.unavailable.exams, true);
  mockState.limited = false;
});

test('network failure is reported and disconnect deletes credentials', async () => {
  // Stop the mock upstream: the school is now unreachable.
  await new Promise((resolve) => {
    mockServer.close(() => resolve());
    mockServer.closeAllConnections?.();
  });

  const failed = await api('/api/sync/webuntis', { method: 'POST' });
  assert.equal(failed.status, 502);
  assert.match(failed.data.error, /nicht erreichbar/);
  assert.equal(failed.data.webuntis.lastStatus, 'error');
  assert.match(failed.data.webuntis.lastError, /nicht erreichbar/);

  const failedCalendar = await api('/api/sync/calendar', { method: 'POST' });
  assert.equal(failedCalendar.status, 502);
  assert.match(failedCalendar.data.error, /nicht erreichbar/);

  const listed = await api('/api/sources');
  assert.equal(listed.data.webuntis.lastStatus, 'error');
  assert.equal(listed.data.calendar.lastStatus, 'error');

  // Testing the stored connection again reports the network error too.
  const retest = await api('/api/sources/webuntis/test', {
    method: 'POST',
    body: { school: '', server: '', username: '', password: '' },
  });
  assert.equal(retest.status, 502);
  assert.match(retest.data.error, /nicht erreichbar/);

  const disconnectWeb = await api('/api/sources/webuntis', { method: 'DELETE' });
  assert.equal(disconnectWeb.status, 200);
  assert.equal(disconnectWeb.data.webuntis, null);
  const disconnectCal = await api('/api/sources/calendar', { method: 'DELETE' });
  assert.equal(disconnectCal.status, 200);
  assert.equal(disconnectCal.data.calendar, null);

  const cleared = JSON.parse(await fs.readFile(path.join(dataDir, 'sources.json'), 'utf8'));
  assert.equal(cleared.webuntis, null);
  assert.equal(cleared.calendar, null);

  const syncWithout = await api('/api/sync/webuntis', { method: 'POST' });
  assert.equal(syncWithout.status, 400);
  assert.match(syncWithout.data.error, /Kein WebUntis-Konto verbunden/);
});

test('static files, SPA fallback, traversal protection and unknown API routes', async () => {
  const index = await fetch(`${appBase}/`);
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.match(await index.text(), /Tagesklar Test/);

  const fallback = await fetch(`${appBase}/irgendeine/route`);
  assert.equal(fallback.status, 200);
  assert.match(await fallback.text(), /Tagesklar Test/);

  const asset = await fetch(`${appBase}/assets/app-abc123.js`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /javascript/);
  assert.match(asset.headers.get('cache-control'), /immutable/);

  const missingAsset = await fetch(`${appBase}/assets/fehlt.js`);
  assert.equal(missingAsset.status, 404);

  const unknownApi = await api('/api/gibtsnicht');
  assert.equal(unknownApi.status, 404);
  assert.equal(unknownApi.data.ok, false);

  const traversalStatus = await new Promise((resolve, reject) => {
    const request = http.request(
      { host: '127.0.0.1', port: appPort, method: 'GET', path: '/..%2f..%2fsecret.txt' },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    request.on('error', reject);
    request.end();
  });
  assert.equal(traversalStatus, 400);

  // Broken percent-encoding must be a clear 400, not a crash.
  const malformedStatus = await new Promise((resolve, reject) => {
    const request = http.request(
      { host: '127.0.0.1', port: appPort, method: 'GET', path: '/%E0%A4%A' },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    request.on('error', reject);
    request.end();
  });
  assert.equal(malformedStatus, 400);
});
