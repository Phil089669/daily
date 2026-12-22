/**
 * WebUntis client for the local Tagesklar server.
 * Uses the public WebUntis JSON-RPC API (authenticate, getTimetable, logout,
 * plus exams as fallback) and the session-cookie REST endpoints for homework
 * and absences. Everything runs on this PC; credentials never reach the browser.
 */

const pad2 = (value) => String(value).padStart(2, '0');
const DAY_MS = 86400000;
const REQUEST_TIMEOUT_MS = 15000;

export class WebUntisError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'WebUntisError';
    this.code = code;
    this.status = status;
  }
}

function localDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function keyToDate(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function addDaysKey(key, amount) {
  const date = keyToDate(key);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}

/** YYYY-MM-DD -> YYYYMMDD */
function untisDate(key) {
  return String(key).replace(/-/g, '');
}

/** 20261221 or "20261221" -> "2026-12-21" */
function dateKeyFromUntis(value) {
  const raw = String(value ?? '').trim();
  const match = raw.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!match) return '';
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** 800 or "800" -> "08:00" */
function timeFromUntis(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (/^\d{1,2}:\d{2}$/.test(raw)) {
    const [hours, minutes] = raw.split(':');
    return `${pad2(hours)}:${minutes}`;
  }
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const padded = digits.padStart(4, '0').slice(-4);
  return `${padded.slice(0, 2)}:${padded.slice(2, 4)}`;
}

export function normalizeServerBase(input) {
  let value = String(input || '').trim();
  if (!value) {
    throw new WebUntisError('validation', 'Bitte gib den WebUntis-Server an.');
  }
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new WebUntisError('validation', 'Die Server-Adresse sieht nicht gültig aus.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new WebUntisError('validation', 'Die Server-Adresse muss mit https:// beginnen.');
  }
  if (url.username || url.password) {
    throw new WebUntisError(
      'validation',
      'Bitte gib den Server ohne Benutzername und Passwort in der Adresse an.',
    );
  }
  // Accept a pasted login address too (…/WebUntis/?school=…): keep only the
  // origin and an optional path prefix in front of /WebUntis.
  const segments = url.pathname.split('/').filter(Boolean);
  const webIndex = segments.findIndex((segment) => segment.toLowerCase() === 'webuntis');
  const kept = webIndex >= 0 ? segments.slice(0, webIndex) : segments;
  return `${url.origin}${kept.length ? `/${kept.join('/')}` : ''}`;
}

function rpcUrl(base, school) {
  return `${base}/WebUntis/jsonrpc.do?school=${encodeURIComponent(school)}`;
}

function restUrl(base, pathAndQuery) {
  return `${base}/WebUntis${pathAndQuery}`;
}

async function httpFetch(url, options = {}) {
  try {
    return await fetch(url, {
      ...options,
      redirect: 'follow',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      throw new WebUntisError(
        'timeout',
        'Die Schule antwortet nicht. Bitte versuche es später noch einmal.',
        504,
      );
    }
    throw new WebUntisError(
      'network',
      'Die Schule ist nicht erreichbar. Prüfe die Internetverbindung und den Server.',
      502,
    );
  }
}

function extractSessionCookie(headers) {
  const list =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get('set-cookie') || ''];
  for (const entry of list) {
    const match = String(entry).match(/JSESSIONID=([^;,\s]+)/i);
    if (match) return match[1];
  }
  return '';
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function mapLoginError(error) {
  const code = error?.code;
  const message = String(error?.message || '');
  if (code === -8500) {
    return new WebUntisError(
      'school_not_found',
      'Die Schule wurde auf diesem Server nicht gefunden. Prüfe Schulnamen und Server.',
      404,
    );
  }
  if (code === -8504 || code === -8520 || code === 4010) {
    return new WebUntisError(
      'bad_credentials',
      'Benutzername oder Passwort ist falsch. Bitte prüfe deine Eingaben.',
      401,
    );
  }
  if (code === -8998) {
    return new WebUntisError(
      'blocked',
      'Dieses WebUntis-Konto ist gerade gesperrt. Bitte warte etwas oder wende dich an die Schule.',
      403,
    );
  }
  if (/school/i.test(message) && /(not found|unknown|invalid|exist|wrong)/i.test(message)) {
    return new WebUntisError(
      'school_not_found',
      'Die Schule wurde auf diesem Server nicht gefunden. Prüfe Schulname und Server.',
      404,
    );
  }
  return new WebUntisError(
    'rpc',
    'WebUntis hat die Anmeldung abgelehnt. Prüfe deine Eingaben und versuche es noch einmal.',
    400,
  );
}

async function rpc(session, method, params = {}) {
  const response = await httpFetch(session.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `JSESSIONID=${session.cookie}`,
    },
    body: JSON.stringify({
      id: `tagesklar-${session.nextId++}`,
      method,
      params,
      jsonrpc: '2.0',
    }),
  });

  if (response.status === 404) {
    throw new WebUntisError(
      'school_not_found',
      'Server oder Schule wurde nicht gefunden. Prüfe Server-Adresse und Schulnamen.',
      404,
    );
  }
  if (response.status >= 500) {
    throw new WebUntisError(
      'upstream',
      'WebUntis hat gerade ein Problem. Bitte versuche es später noch einmal.',
      502,
    );
  }

  const text = await response.text();
  const data = parseJson(text);
  if (!data || typeof data !== 'object') {
    throw new WebUntisError(
      'bad_response',
      'WebUntis hat eine unerwartete Antwort geliefert. Prüfe Server und Schulnamen.',
      502,
    );
  }
  if (data.error) {
    throw new WebUntisError(data.error.code ?? 'rpc', data.error.message || 'WebUntis-Fehler');
  }
  return data.result;
}

/** Restricts a session-bound REST call to the same cookie session. */
async function restGet(session, pathAndQuery) {
  const response = await httpFetch(restUrl(session.base, pathAndQuery), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Cookie: `JSESSIONID=${session.cookie}`,
    },
  });
  if (response.status === 401 || response.status === 403) {
    throw new WebUntisError('forbidden', 'Kein Zugriff auf diese Daten.', 403);
  }
  if (!response.ok) {
    throw new WebUntisError('rest_failed', `WebUntis antwortete mit Status ${response.status}.`, 502);
  }
  const data = parseJson(await response.text());
  if (!data || typeof data !== 'object') {
    throw new WebUntisError('bad_response', 'WebUntis hat eine unerwartete Antwort geliefert.', 502);
  }
  return data;
}

export async function login({ server, school, username, password }) {
  const cleanSchool = String(school || '').trim();
  const cleanUser = String(username || '').trim();
  if (!cleanSchool) throw new WebUntisError('validation', 'Bitte gib den Schulnamen ein.');
  if (!cleanUser) throw new WebUntisError('validation', 'Bitte gib den Benutzernamen ein.');
  if (!password) throw new WebUntisError('validation', 'Bitte gib das Passwort ein.');

  const base = normalizeServerBase(server);
  const url = rpcUrl(base, cleanSchool);

  const response = await httpFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'tagesklar-login',
      method: 'authenticate',
      params: { user: cleanUser, password: String(password), client: 'Tagesklar' },
      jsonrpc: '2.0',
    }),
  });

  if (response.status === 404) {
    throw new WebUntisError(
      'school_not_found',
      'Server oder Schule wurde nicht gefunden. Prüfe Server-Adresse und Schulnamen.',
      404,
    );
  }
  if (response.status >= 500) {
    throw new WebUntisError(
      'upstream',
      'WebUntis hat gerade ein Problem. Bitte versuche es später noch einmal.',
      502,
    );
  }

  const text = await response.text();
  const data = parseJson(text);
  if (!data || typeof data !== 'object') {
    throw new WebUntisError(
      'bad_response',
      'WebUntis hat eine unerwartete Antwort geliefert. Prüfe Server und Schulnamen.',
      502,
    );
  }
  if (data.error) throw mapLoginError(data.error);

  const result = data.result || {};
  // Some WebUntis versions put the login error code into result.code.
  if (!result.sessionId && result.code !== undefined) throw mapLoginError(result);
  const sessionId = result.sessionId || '';
  const cookie = extractSessionCookie(response.headers) || sessionId;
  if (!sessionId || !cookie) {
    throw new WebUntisError(
      'bad_response',
      'WebUntis hat keine Sitzung geliefert. Prüfe Server und Schulnamen.',
      502,
    );
  }

  return {
    base,
    url,
    school: cleanSchool,
    cookie,
    personId: result.personId,
    personType: result.personType,
    klasseId: result.klasseId ?? null,
    nextId: 1,
  };
}

export async function logout(session) {
  if (!session) return;
  try {
    await rpc(session, 'logout', {});
  } catch {
    // Ending the session is best effort.
  }
}

export async function testConnection(credentials) {
  const session = await login(credentials);
  try {
    return {
      personType: session.personType ?? null,
      personId: session.personId ?? null,
      school: session.school,
      server: session.base.replace(/^https?:\/\//i, ''),
    };
  } finally {
    await logout(session);
  }
}

// ---------- Normalizers ----------

function namesFromElements(list, prefer = 'longname') {
  if (!Array.isArray(list)) return [];
  const names = [];
  for (const item of list) {
    if (typeof item === 'string') {
      names.push(item);
      continue;
    }
    if (typeof item === 'number') continue;
    if (!item || typeof item !== 'object') continue;
    const name =
      prefer === 'name'
        ? item.name || item.longname || item.longName
        : item.longname || item.longName || item.name;
    if (name) names.push(String(name));
  }
  return [...new Set(names.filter(Boolean))];
}

function elementName(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return '';
  if (typeof value === 'object') {
    return String(value.longName || value.longname || value.long_name || value.name || '').trim();
  }
  return '';
}

export function normalizeLesson(period) {
  if (!period || typeof period !== 'object') return null;
  const date = dateKeyFromUntis(period.date);
  const start = timeFromUntis(period.startTime);
  const end = timeFromUntis(period.endTime);
  if (!date || !start || !period.id) return null;

  const subjectNames = namesFromElements(period.su, 'longname');
  const rooms = namesFromElements(period.ro, 'name');
  const subject = subjectNames[0] || String(period.lstext || '').trim() || 'Unterricht';
  const notes = [];
  const subj2 = subjectNames.slice(1).join(', ');
  if (subj2) notes.push(subj2);
  if (period.sg) notes.push(String(period.sg));
  const extraText = [period.substText, period.info, period.lstext]
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  // Avoid repeating the subject as note text.
  const cleanedExtra = [...new Set(extraText)].filter((text) => text !== subject);
  if (cleanedExtra.length) notes.push(cleanedExtra.join(' · '));
  if (period.lstype && period.lstype !== 'ls') {
    const labels = { oh: 'Sprechstunde', bs: 'Pausenaufsicht', sb: 'Bereitschaft', ex: 'Prüfung' };
    if (labels[period.lstype]) notes.push(labels[period.lstype]);
  }

  return {
    externalId: `webuntis:lesson:${period.id}:${date}:${start}`,
    date,
    start,
    end,
    subject,
    room: rooms.join(', '),
    cancelled: period.code === 'cancelled',
    irregular: period.code === 'irregular',
    note: notes.join(' · ').slice(0, 240),
  };
}

export function normalizeExam(raw, context = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const date = dateKeyFromUntis(raw.examDate ?? raw.date);
  if (!date) return null;
  const id = raw.id ?? `${date}-${raw.startTime ?? ''}-${raw.name ?? ''}`;

  let subject = elementName(raw.subject);
  if (!subject && typeof raw.subject === 'number' && context.subjectNames) {
    subject = context.subjectNames.get(raw.subject) || '';
  }
  const typeName =
    typeof raw.examType === 'string'
      ? raw.examType
      : raw.examType?.name || raw.examType?.longName || raw.examType?.longname || '';
  const rawName = String(raw.name || '').trim();
  const nameIsType =
    rawName && typeName && rawName.toLowerCase() === String(typeName).toLowerCase();

  let title;
  if (subject && rawName && !nameIsType && rawName.toLowerCase() !== subject.toLowerCase()) {
    title = `Arbeit: ${subject} – ${rawName}`;
  } else {
    title = `Arbeit: ${subject || rawName || typeName || 'Arbeit'}`;
  }

  const rooms = namesFromElements(raw.rooms, 'name');
  const noteParts = [];
  if (typeName && !title.includes(typeName)) noteParts.push(typeName);
  if (rooms.length) noteParts.push(rooms.join(', '));
  if (raw.text) noteParts.push(String(raw.text).trim());

  return {
    externalId: `webuntis:exam:${id}`,
    title: title.slice(0, 140),
    date,
    start: timeFromUntis(raw.startTime) || '08:00',
    end: timeFromUntis(raw.endTime),
    note: noteParts.join(' · ').slice(0, 240),
  };
}

export function normalizeHomework(raw, lessonsById = new Map()) {
  if (!raw || typeof raw !== 'object' || raw.id === undefined || raw.id === null) return null;
  const title = String(raw.text || raw.remark || '').trim();
  const dueDate = dateKeyFromUntis(raw.dueDate ?? raw.date);
  if (!dueDate) return null;
  const lesson = lessonsById.get(raw.lessonId);
  const subject = lesson ? String(lesson.subject || lesson.longName || lesson.name || '').trim() : '';
  const remark = String(raw.remark || '').trim();
  return {
    externalId: `webuntis:hw:${raw.id}`,
    title: (title || 'Hausaufgabe').slice(0, 140),
    subject: subject.slice(0, 60),
    dueDate,
    done: Boolean(raw.completed),
    note: remark && remark !== title ? remark.slice(0, 200) : '',
  };
}

export function normalizeAbsence(raw) {
  if (!raw || typeof raw !== 'object' || raw.id === undefined || raw.id === null) return null;
  const date = dateKeyFromUntis(raw.startDate ?? raw.date);
  if (!date) return null;
  const endDate = dateKeyFromUntis(raw.endDate) || date;
  let excused = null;
  if (typeof raw.isExcused === 'boolean') excused = raw.isExcused;
  else if (typeof raw.excused === 'boolean') excused = raw.excused;
  const statusText = String(raw.excuseStatus || '').trim();
  if (excused === null && statusText) {
    if (/entschuldigt|excused/i.test(statusText) && !/nicht entschuldigt|unexcused/i.test(statusText)) {
      excused = true;
    } else if (/nicht entschuldigt|unexcused|offen/i.test(statusText)) {
      excused = false;
    }
  }
  return {
    externalId: `webuntis:absence:${raw.id}`,
    date,
    endDate,
    start: timeFromUntis(raw.startTime),
    end: timeFromUntis(raw.endTime),
    excused,
    reason: String(raw.reason || raw.absenceReason || '').trim().slice(0, 80),
    text: String(raw.text || '').trim().slice(0, 160),
  };
}

// ---------- Fetchers ----------

async function fetchTimetable(session, startKey, endKey) {
  const result = await rpc(session, 'getTimetable', {
    options: {
      element: { id: session.personId, type: session.personType, keyType: 'id' },
      startDate: Number(untisDate(startKey)),
      endDate: Number(untisDate(endKey)),
      showLsText: true,
      showSubstText: true,
      showInfo: true,
      showStudentgroup: true,
      klasseFields: ['id', 'name', 'longname'],
      roomFields: ['id', 'name', 'longname'],
      subjectFields: ['id', 'name', 'longname'],
      teacherFields: ['id', 'name', 'longname'],
    },
  });
  return Array.isArray(result) ? result : [];
}

async function fetchExamsLegacy(session, startKey, endKey) {
  const data = await restGet(
    session,
    `/api/exams?startDate=${untisDate(startKey)}&endDate=${untisDate(endKey)}&klasseId=-1`,
  );
  const list = data?.data?.exams ?? data?.exams;
  return Array.isArray(list) ? list : [];
}

async function fetchExamsRpc(session, startKey, endKey) {
  const types = await rpc(session, 'getExamTypes', {});
  if (!Array.isArray(types) || types.length === 0) return [];
  let subjectNames = new Map();
  try {
    const subjects = await rpc(session, 'getSubjects', {});
    if (Array.isArray(subjects)) {
      subjectNames = new Map(
        subjects.map((subject) => [
          subject.id,
          String(subject.longName || subject.longname || subject.name || ''),
        ]),
      );
    }
  } catch {
    // Subject names are optional.
  }
  const typeNames = new Map(
    types.map((type) => [type.id, String(type.longName || type.longname || type.name || '')]),
  );
  const exams = [];
  for (const type of types) {
    const list = await rpc(session, 'getExams', {
      examTypeId: type.id,
      startDate: Number(untisDate(startKey)),
      endDate: Number(untisDate(endKey)),
    });
    if (!Array.isArray(list)) continue;
    for (const exam of list) {
      const rawType = exam.examType ?? type.id;
      exams.push({
        ...exam,
        examType:
          typeof rawType === 'number' ? typeNames.get(rawType) || '' : rawType || '',
        _subjectNames: subjectNames,
      });
    }
  }
  return exams;
}

async function fetchHomeworkLegacy(session, startKey, endKey) {
  const data = await restGet(
    session,
    `/api/homeworks/lessons?startDate=${untisDate(startKey)}&endDate=${untisDate(endKey)}`,
  );
  const payload = data?.data ?? data ?? {};
  const homeworks = Array.isArray(payload.homeworks) ? payload.homeworks : [];
  const lessons = Array.isArray(payload.lessons) ? payload.lessons : [];
  const lessonsById = new Map();
  for (const lesson of lessons) {
    if (!lesson || lesson.id === undefined) continue;
    lessonsById.set(lesson.id, lesson);
  }
  return { homeworks, lessonsById };
}

async function fetchAbsencesLegacy(session, startKey, endKey) {
  if (session.personType !== 5) return null; // Only students have their own absences here.
  const data = await restGet(
    session,
    `/api/classreg/absences/students?startDate=${untisDate(startKey)}&endDate=${untisDate(
      endKey,
    )}&studentId=${encodeURIComponent(session.personId)}&excuseStatusId=-1`,
  );
  const payload = data?.data ?? data ?? {};
  const absences = Array.isArray(payload.absences) ? payload.absences : [];
  return absences;
}

/**
 * Fetches the next two weeks of timetable plus exams, homework and absences.
 * Missing permissions for one category mark it as unavailable instead of
 * failing the whole sync ("wenn die Schule sie liefert").
 */
export async function syncWebuntis(credentials, { todayKey }) {
  const session = await login(credentials);
  const unavailable = {};
  const result = {
    lessons: [],
    exams: [],
    homework: [],
    absences: [],
    unavailable,
    windows: {},
    fetchedAt: new Date().toISOString(),
  };

  try {
    const timetableStart = todayKey;
    const timetableEnd = addDaysKey(todayKey, 13);
    const examsStart = todayKey;
    const examsEnd = addDaysKey(todayKey, 14);
    const homeworkStart = addDaysKey(todayKey, -14);
    const homeworkEnd = addDaysKey(todayKey, 14);
    const absencesStart = addDaysKey(todayKey, -14);
    const absencesEnd = addDaysKey(todayKey, 14);
    result.windows = {
      timetableStart,
      timetableEnd,
      examsStart,
      examsEnd,
      homeworkStart,
      homeworkEnd,
      absencesStart,
      absencesEnd,
    };

    // Timetable (mandatory for a successful sync).
    const periods = await fetchTimetable(session, timetableStart, timetableEnd);
    result.lessons = periods
      .map(normalizeLesson)
      .filter(Boolean)
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

    // Exams: legacy REST first (works for student accounts), JSON-RPC fallback.
    try {
      const legacyExams = await fetchExamsLegacy(session, examsStart, examsEnd);
      result.exams = legacyExams
        .map((exam) => normalizeExam(exam))
        .filter(Boolean)
        .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
    } catch {
      try {
        const rpcExams = await fetchExamsRpc(session, examsStart, examsEnd);
        result.exams = rpcExams
          .map((exam) =>
            normalizeExam(exam, { subjectNames: exam._subjectNames || undefined }),
          )
          .filter(Boolean)
          .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
      } catch {
        unavailable.exams = true;
      }
    }

    // Homework: legacy REST endpoint on the same session.
    try {
      const { homeworks, lessonsById } = await fetchHomeworkLegacy(
        session,
        homeworkStart,
        homeworkEnd,
      );
      result.homework = homeworks
        .map((item) => normalizeHomework(item, lessonsById))
        .filter(Boolean)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, 'de'));
    } catch {
      unavailable.homework = true;
    }

    // Absences: only for student accounts; otherwise reported as unavailable.
    try {
      const absences = await fetchAbsencesLegacy(session, absencesStart, absencesEnd);
      if (absences === null) {
        unavailable.absences = true;
      } else {
        result.absences = absences
          .map(normalizeAbsence)
          .filter(Boolean)
          .sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start));
      }
    } catch {
      unavailable.absences = true;
    }

    return result;
  } finally {
    await logout(session);
  }
}
