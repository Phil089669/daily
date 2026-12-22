/**
 * Photo import helpers for the public Dayclear app.
 *
 * Pure logic (no React, no DOM) shared by the timetable photo flow, the exam
 * photo flow, the material text recognition and the Node tests:
 * - photo validation before the image is decoded or resized,
 * - normalization of Gemini's timetable and exam responses (never guess:
 *   unclear cells stay empty and are marked),
 * - validation of the editable preview rows and import into the timetable,
 * - honest German privacy and error texts.
 */
import { DAYS, DAY_KEYS } from './dates.js';
import { EXAM_TYPES } from './learning.js';
import { prepareImageForUpload, preparePdfForUpload } from './media.js';

export const PHOTO_MAX_BYTES = 25 * 1024 * 1024;
export const PHOTO_MIME_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';

export const PHOTO_PRIVACY_NOTE =
  'Das Foto geht zur Auswertung einmal an Google (Gemini). Bei uns wird es nicht auf einem Server gespeichert.';
export const PHOTO_PRIVACY_NOTE_LOCAL =
  'Das Foto wird auf diesem Gerät verkleinert und bleibt in diesem Browser. Für die Text-Erkennung geht es einmal an Google (Gemini). Bei uns wird es nicht auf einem Server gespeichert.';
export const PHOTO_BACKUP_NOTE =
  'Fotos werden nicht in die Sicherungsdatei geschrieben. Dort stehen nur deine Einträge und Einstellungen.';

export const NO_TIMETABLE_MESSAGE =
  'Auf dem Foto wurde kein Stundenplan erkannt. Bitte prüfe das Foto oder trage die Stunden von Hand ein.';
export const NO_EXAM_MESSAGE =
  'Auf dem Foto wurde kein Prüfungstermin erkannt. Bitte prüfe das Foto oder trage den Termin von Hand ein.';
export const INCOMPLETE_TIMETABLE_MESSAGE =
  'Bitte fülle zuerst alle markierten Pflichtfelder aus oder entferne unvollständige Zeilen.';
export const INCOMPLETE_EXAM_MESSAGE =
  'Bitte fülle zuerst alle markierten Pflichtfelder aus oder entferne unvollständige Termine.';

export const TIMETABLE_UNREADABLE_MARK = 'KEIN_STUNDENPLAN_ERKANNT';
export const EXAM_UNREADABLE_MARK = 'KEIN_TERMIN_ERKANNT';

const MAX_TIMETABLE_ROWS = 120;
const MAX_EXAM_ROWS = 8;
const TIMETABLE_FIELDS = ['day', 'start', 'end', 'subject', 'room', 'week'];
const EXAM_FIELDS = ['subject', 'date', 'type', 'title', 'note'];

const WEEKDAY_ALIASES = {
  mo: 'mon',
  mon: 'mon',
  montag: 'mon',
  monday: 'mon',
  di: 'tue',
  die: 'tue',
  tue: 'tue',
  dienstag: 'tue',
  tuesday: 'tue',
  mi: 'wed',
  mit: 'wed',
  wed: 'wed',
  mittwoch: 'wed',
  wednesday: 'wed',
  do: 'thu',
  don: 'thu',
  thu: 'thu',
  donnerstag: 'thu',
  thursday: 'thu',
  fr: 'fri',
  fre: 'fri',
  fri: 'fri',
  freitag: 'fri',
  friday: 'fri',
  sa: 'sat',
  samstag: 'sat',
  sonnabend: 'sat',
  sat: 'sat',
  saturday: 'sat',
  so: 'sun',
  son: 'sun',
  sonntag: 'sun',
  sun: 'sun',
  sunday: 'sun',
};

const UNKNOWN_WORDS =
  /\?|unklar|unleserlich|unlesbar|unreadable|unknown|vielleicht|maybe|nicht erkennbar|nicht lesbar/i;

const WEEK_EVERY = new Set([
  '',
  'jede',
  'jede woche',
  'jede woche (a+b)',
  'alle',
  'alle wochen',
  'every',
  'every week',
  'weekly',
  'wöchentlich',
  'woechentlich',
  'regelmäßig',
  'regelmaessig',
]);

const pad2 = (value) => String(value).padStart(2, '0');

function cleanLine(value, max = 80) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function hasUnknownWord(value) {
  return UNKNOWN_WORDS.test(String(value ?? ''));
}

function pick(raw, field) {
  if (!raw || typeof raw !== 'object') return '';
  const keys = {
    day: ['day', 'weekday', 'wochentag', 'tag'],
    start: ['start', 'von', 'from', 'begin', 'beginn'],
    end: ['end', 'bis', 'to', 'ende'],
    subject: ['subject', 'fach', 'fachname'],
    room: ['room', 'raum'],
    week: ['week', 'woche', 'weektype', 'wochentyp'],
    date: ['date', 'datum', 'termin'],
    type: ['type', 'typ', 'art'],
    title: ['title', 'titel', 'name'],
    note: ['note', 'notiz', 'hinweis'],
  };
  for (const key of keys[field] || [field]) {
    if (raw[key] !== undefined && raw[key] !== null) return raw[key];
  }
  return '';
}

/** Validates a picked file before it is decoded, so huge or foreign files fail calmly. */
export function validatePhotoFile(file) {
  if (!file || typeof file !== 'object') return { error: 'Bitte wähle zuerst ein Foto aus.' };
  const rawType = String(file.type || '')
    .trim()
    .toLowerCase();
  const type = rawType === 'image/jpg' ? 'image/jpeg' : rawType;
  const name = String(file.name || '');
  const ext = /\.([a-z0-9]{1,6})$/i.exec(name)?.[1]?.toLowerCase() || '';
  const extMime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : '';
  const mime = PHOTO_MIME_TYPES.includes(type) ? type : !type ? extMime : '';
  if (!mime) {
    return { error: 'Dieser Dateityp wird nicht unterstützt. Erlaubt sind Fotos als JPG, PNG oder WebP.' };
  }
  const size = Number(file.size);
  if (Number.isFinite(size) && size <= 0) {
    return { error: 'Die Datei ist leer. Bitte wähle ein anderes Foto.' };
  }
  if (Number.isFinite(size) && size > PHOTO_MAX_BYTES) {
    return { error: 'Das Bild ist zu groß (maximal 25 MB). Bitte wähle ein kleineres Foto oder einen Screenshot.' };
  }
  return { ok: true, mime, size: Number.isFinite(size) ? size : 0 };
}

/**
 * Public photo path: strict type/size check, then the same on-device resize
 * (max. 1600 px, JPEG) that materials already use.
 */
export async function preparePhotoForPublic(file) {
  const check = validatePhotoFile(file);
  if (check.error) throw new Error(check.error);
  let source = file;
  const rawType = String(file.type || '')
    .trim()
    .toLowerCase();
  if (!rawType || rawType === 'image/jpg') {
    const ext = check.mime === 'image/png' ? 'png' : check.mime === 'image/webp' ? 'webp' : 'jpg';
    try {
      source = new File([file], file.name || `foto.${ext}`, { type: check.mime });
    } catch {
      source = file;
    }
  }
  try {
    return await prepareImageForUpload(source);
  } catch (error) {
    throw new Error(
      error?.message || 'Das Bild konnte nicht gelesen werden. Bitte wähle ein Foto als JPG, PNG oder WebP.',
    );
  }
}

export { preparePdfForUpload };

/** 24-hour clock "HH:MM"; anything else is unclear, never rounded or guessed. */
export function normalizeClock(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return '';
  const text = cleanLine(value, 16);
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(text);
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return '';
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function normalizeWeekday(value) {
  const text = cleanLine(value, 40)
    .toLowerCase()
    .replace(/[.\s_-]+/g, '');
  if (!text) return '';
  if (Object.hasOwn(WEEKDAY_ALIASES, text)) return WEEKDAY_ALIASES[text];
  for (const [alias, key] of Object.entries(WEEKDAY_ALIASES)) {
    if (text.startsWith(alias) && text.length - alias.length <= 2) return key;
  }
  return '';
}

export function normalizeWeekValue(value) {
  const text = cleanLine(value, 24);
  if (hasUnknownWord(text)) return '';
  if (WEEK_EVERY.has(text.toLowerCase())) return 'every';
  return text;
}

function parseUnclear(raw) {
  const out = new Set();
  const add = (value) => {
    const text = String(value ?? '')
      .trim()
      .toLowerCase();
    if (!text) return;
    if (['time', 'zeit', 'uhrzeit', 'start/end', 'startzeit', 'endzeit'].includes(text)) {
      out.add('start');
      out.add('end');
      return;
    }
    if (['wochentag', 'tag'].includes(text)) {
      out.add('day');
      return;
    }
    if (['fach', 'fachname'].includes(text)) {
      out.add('subject');
      return;
    }
    if (['raum'].includes(text)) {
      out.add('room');
      return;
    }
    if (['woche', 'wochentyp'].includes(text)) {
      out.add('week');
      return;
    }
    if (['datum', 'termin'].includes(text)) {
      out.add('date');
      return;
    }
    if (['art', 'typ'].includes(text)) {
      out.add('type');
      return;
    }
    if (['titel', 'name'].includes(text)) {
      out.add('title');
      return;
    }
    if (['notiz', 'hinweis'].includes(text)) {
      out.add('note');
      return;
    }
    if (TIMETABLE_FIELDS.includes(text) || EXAM_FIELDS.includes(text)) out.add(text);
  };
  const source = raw ?? [];
  if (Array.isArray(source)) source.forEach(add);
  else if (typeof source === 'string') source.split(/[,;]+|\s+/).forEach(add);
  else if (typeof source === 'object') {
    for (const [key, value] of Object.entries(source)) if (value) add(key);
  }
  return out;
}

function orderedFields(flags, fields) {
  return fields.filter((field) => flags.has(field));
}

function timetableRawList(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== 'object') return null;
  for (const key of ['lessons', 'stunden', 'plan', 'timetable']) {
    if (Array.isArray(parsed[key])) return parsed[key];
  }
  if (Array.isArray(parsed.days)) {
    const out = [];
    for (const entry of parsed.days) {
      if (!entry || typeof entry !== 'object') continue;
      const day = pick(entry, 'day');
      const list = Array.isArray(entry.lessons)
        ? entry.lessons
        : Array.isArray(entry.stunden)
          ? entry.stunden
          : Array.isArray(entry.items)
            ? entry.items
            : [];
      for (const lesson of list) {
        if (lesson && typeof lesson === 'object') {
          out.push({ ...lesson, day: pick(lesson, 'day') || day });
        } else if (typeof lesson === 'string') {
          out.push({ day, subject: lesson });
        }
      }
    }
    return out;
  }
  return null;
}

/** Normalises Gemini's timetable answer. Unclear cells stay empty and marked. */
export function normalizeTimetablePhoto(parsed) {
  const rawList = timetableRawList(parsed);
  if (!rawList) return { error: NO_TIMETABLE_MESSAGE };
  const lessons = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object' || lessons.length >= MAX_TIMETABLE_ROWS) continue;
    const hadContent = TIMETABLE_FIELDS.some((field) => cleanLine(pick(raw, field), 60) !== '');
    if (!hadContent) continue;

    const flags = parseUnclear(raw.unclear ?? raw.unsicher ?? raw.marked);
    const rawDay = pick(raw, 'day');
    let day = normalizeWeekday(rawDay);
    if (!day || !DAY_KEYS.includes(day) || flags.has('day')) {
      // Samstag/Sonntag passen nicht in den Wochenplan der App.
      day = '';
      flags.add('day');
    }

    const rawStart = pick(raw, 'start');
    const rawEnd = pick(raw, 'end');
    let start = normalizeClock(rawStart);
    let end = normalizeClock(rawEnd);
    if (!start || hasUnknownWord(rawStart) || flags.has('start')) {
      start = '';
      flags.add('start');
    }
    if (!end || hasUnknownWord(rawEnd) || flags.has('end')) {
      end = '';
      flags.add('end');
    }
    if (start && end && end <= start) {
      end = '';
      flags.add('end');
    }

    const rawSubject = pick(raw, 'subject');
    let subject = cleanLine(rawSubject, 60);
    if (!subject || hasUnknownWord(rawSubject) || flags.has('subject')) {
      subject = '';
      flags.add('subject');
    }

    const rawRoom = pick(raw, 'room');
    let room = cleanLine(rawRoom, 30);
    if (flags.has('room') || (room && hasUnknownWord(rawRoom))) {
      room = '';
      flags.add('room');
    }

    const rawWeek = pick(raw, 'week');
    let week = normalizeWeekValue(rawWeek);
    if (!week || flags.has('week')) {
      week = '';
      flags.add('week');
    }

    lessons.push({
      id: `photo-lesson-${lessons.length + 1}`,
      day,
      start,
      end,
      subject,
      room,
      week,
      unclear: orderedFields(flags, TIMETABLE_FIELDS),
    });
  }
  const usable = lessons.some(
    (lesson) => lesson.day || lesson.start || lesson.end || lesson.subject || lesson.room,
  );
  if (!lessons.length || !usable) return { error: NO_TIMETABLE_MESSAGE };
  const notes = cleanLine(parsed && typeof parsed === 'object' ? parsed.notes ?? parsed.hinweis ?? '' : '', 300);
  return { value: { lessons, notes } };
}

/** Removes the "unclear" flag of one field after the user edits it. */
export function clearUnclearField(row, field) {
  if (!row || !Array.isArray(row.unclear) || !row.unclear.includes(field)) return row;
  return { ...row, unclear: row.unclear.filter((entry) => entry !== field) };
}

/** Field errors that must be fixed before a timetable row can be saved. */
export function timetableRowIssues(row) {
  const item = row && typeof row === 'object' ? row : {};
  const issues = [];
  if (!DAY_KEYS.includes(item.day)) issues.push({ field: 'day', message: 'Wochentag fehlt.' });
  const start = normalizeClock(item.start);
  if (!start) issues.push({ field: 'start', message: 'Startzeit fehlt oder ist ungültig.' });
  const end = normalizeClock(item.end);
  if (!end) issues.push({ field: 'end', message: 'Endzeit fehlt oder ist ungültig.' });
  if (start && end && end <= start) {
    issues.push({ field: 'end', message: 'Die Endzeit muss nach der Startzeit liegen.' });
  }
  if (!cleanLine(item.subject, 60)) issues.push({ field: 'subject', message: 'Fach fehlt.' });
  // An unclear/missing week must never silently become "every week".
  const weekText = cleanLine(item.week, 24);
  if (!weekText || !normalizeWeekValue(weekText)) issues.push({ field: 'week', message: 'Woche fehlt.' });
  return issues;
}

export function timetableRowErrorText(row) {
  return timetableRowIssues(row)
    .map((issue) => issue.message)
    .join(' ');
}

function defaultId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Saves confirmed timetable rows into the state shape. Regular rows go into
 * the weekly timetable, A/B or special weeks go into `timetableWeeks`.
 * "add" keeps existing entries and skips exact duplicates; "replace" swaps
 * the weekly timetable and earlier photo weeks. WebUntis lessons are separate
 * and never touched here.
 */
export function applyTimetableRows(
  state,
  rows,
  { mode = 'add', makeId = defaultId, now = new Date() } = {},
) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return { error: 'Es gibt keine Stunden zum Übernehmen.' };
  for (const row of list) {
    if (timetableRowIssues(row).length) return { error: INCOMPLETE_TIMETABLE_MESSAGE };
  }
  const stamp = (now instanceof Date ? now : new Date(now)).toISOString();
  const nextMode = mode === 'replace' ? 'replace' : 'add';
  const existingTimetable = state && typeof state.timetable === 'object' && state.timetable ? state.timetable : {};
  const existingWeeks = Array.isArray(state?.timetableWeeks) ? state.timetableWeeks : [];
  const dayKeys = [...new Set([...DAY_KEYS, ...Object.keys(existingTimetable)])];
  const timetable = {};
  for (const key of dayKeys) {
    timetable[key] = nextMode === 'replace' ? [] : Array.isArray(existingTimetable[key]) ? [...existingTimetable[key]] : [];
  }
  const timetableWeeks = nextMode === 'replace' ? [] : [...existingWeeks];

  const usedIds = new Set();
  for (const key of dayKeys) {
    for (const item of timetable[key]) if (item?.id) usedIds.add(item.id);
  }
  for (const item of timetableWeeks) if (item?.id) usedIds.add(item.id);

  const nextId = (prefix) => {
    let id = makeId(prefix);
    let guard = 0;
    while (usedIds.has(id) && guard < 30) {
      id = makeId(prefix);
      guard += 1;
    }
    usedIds.add(id);
    return id;
  };

  const seen = new Set();
  const regularKey = (day, subject, room, start, end) =>
    [day, start, end, subject.toLowerCase(), room.toLowerCase()].join('|');
  const weekKey = (week, day, subject, room, start, end) =>
    [week.toLowerCase(), day, start, end, subject.toLowerCase(), room.toLowerCase()].join('|');

  for (const key of Object.keys(timetable)) {
    for (const item of timetable[key]) {
      const start = normalizeClock(item?.start);
      const end = normalizeClock(item?.end);
      if (!start || !end) continue;
      seen.add(regularKey(key, cleanLine(item?.subject, 60), cleanLine(item?.room, 30), start, end));
    }
  }
  for (const item of timetableWeeks) {
    seen.add(
      weekKey(
        cleanLine(item?.week, 24),
        item?.day,
        cleanLine(item?.subject, 60),
        cleanLine(item?.room, 30),
        normalizeClock(item?.start),
        normalizeClock(item?.end),
      ),
    );
  }

  let regularCount = 0;
  let weekCount = 0;
  let skipped = 0;
  for (const row of list) {
    const day = row.day;
    const start = normalizeClock(row.start);
    const end = normalizeClock(row.end);
    const subject = cleanLine(row.subject, 60);
    const room = cleanLine(row.room, 30);
    const week = normalizeWeekValue(row.week);
    if (!week) return { error: INCOMPLETE_TIMETABLE_MESSAGE };
    const lesson = {
      subject,
      room,
      start,
      end,
      createdAt: stamp,
      updatedAt: stamp,
    };
    if (week === 'every') {
      const key = regularKey(day, subject, room, start, end);
      if (seen.has(key)) {
        skipped += 1;
        continue;
      }
      seen.add(key);
      if (!timetable[day]) timetable[day] = [];
      timetable[day].push({
        id: nextId('lesson'),
        ...lesson,
        source: 'local',
        externalId: null,
      });
      regularCount += 1;
    } else {
      const key = weekKey(week, day, subject, room, start, end);
      if (seen.has(key)) {
        skipped += 1;
        continue;
      }
      seen.add(key);
      timetableWeeks.push({
        id: nextId('tweek'),
        week,
        day,
        ...lesson,
        source: 'photo',
      });
      weekCount += 1;
    }
  }

  timetableWeeks.sort(
    (a, b) =>
      String(a.week || '').localeCompare(String(b.week || ''), 'de') ||
      DAY_KEYS.indexOf(a.day) - DAY_KEYS.indexOf(b.day) ||
      normalizeClock(a.start).localeCompare(normalizeClock(b.start)),
  );

  return {
    ok: true,
    timetable,
    timetableWeeks,
    regularCount,
    weekCount,
    skipped,
    total: regularCount + weekCount,
  };
}

/** Real calendar date in YYYY-MM-DD; accepts ISO and German D.M.YYYY. */
export function parseExamDate(value) {
  const text = cleanLine(value, 30);
  if (!text) return '';
  let iso = '';
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) {
    iso = `${match[1]}-${pad2(match[2])}-${pad2(match[3])}`;
  } else {
    match = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text);
    if (match) iso = `${match[3]}-${pad2(match[2])}-${pad2(match[1])}`;
  }
  if (!iso) return '';
  const [year, month, day] = iso.split('-').map(Number);
  if (year < 2000 || year > 2100) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return '';
  }
  return iso;
}

export function normalizeExamType(value) {
  const raw = cleanLine(value, 40);
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (EXAM_TYPES.some((entry) => entry.id === lower)) return lower;
  if (/abschluss|abitur|prüfung am ende/.test(lower)) return 'abschlusspruefung';
  if (/klassenarbeit|klausur|schularbeit|lernkontrolle|arbeit\b/.test(lower) && !/test/.test(lower)) {
    return 'klassenarbeit';
  }
  if (/test|kurz|stehgreif|quiz/.test(lower)) return 'test';
  if (/mündlich|muendlich|oral|sprech/.test(lower)) return 'muendlich';
  if (/präsentation|praesentation|referat|vortrag/.test(lower)) return 'praesentation';
  return '';
}

function examRawList(parsed) {
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== 'object') return null;
  for (const key of ['exams', 'termine', 'prüfungen', 'pruefungen']) {
    if (Array.isArray(parsed[key])) return parsed[key];
  }
  if (pick(parsed, 'subject') || pick(parsed, 'date')) return [parsed];
  return null;
}

/** Normalises Gemini's exam answer. Missing or unclear fields stay empty and marked. */
export function normalizeExamPhoto(parsed, { today = '' } = {}) {
  const rawList = examRawList(parsed);
  if (!rawList) return { error: NO_EXAM_MESSAGE };
  const exams = [];
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object' || exams.length >= MAX_EXAM_ROWS) continue;
    const hadContent = EXAM_FIELDS.some((field) => cleanLine(pick(raw, field), 60) !== '');
    if (!hadContent) continue;
    const flags = parseUnclear(raw.unclear ?? raw.unsicher ?? raw.marked);

    const rawSubject = pick(raw, 'subject');
    let subject = cleanLine(rawSubject, 60);
    if (!subject || hasUnknownWord(rawSubject) || flags.has('subject')) {
      subject = '';
      flags.add('subject');
    }

    const rawDate = pick(raw, 'date');
    let date = parseExamDate(rawDate);
    if (!date || hasUnknownWord(rawDate) || flags.has('date')) {
      date = '';
      flags.add('date');
    }
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(today) && date < today) flags.add('date');

    const rawType = pick(raw, 'type');
    let type = normalizeExamType(rawType);
    if (!type || hasUnknownWord(rawType) || flags.has('type')) {
      type = '';
      flags.add('type');
    }

    const rawTitle = pick(raw, 'title');
    let title = cleanLine(rawTitle, 100);
    if (hasUnknownWord(rawTitle) || flags.has('title')) {
      title = '';
      flags.add('title');
    }
    const rawNote = pick(raw, 'note');
    let note = cleanLine(rawNote, 300);
    if (hasUnknownWord(rawNote) || flags.has('note')) {
      note = '';
      flags.add('note');
    }

    exams.push({
      id: `photo-exam-${exams.length + 1}`,
      subject,
      date,
      type,
      title,
      note,
      unclear: orderedFields(flags, EXAM_FIELDS),
    });
  }
  if (!exams.length) return { error: NO_EXAM_MESSAGE };
  return { value: { exams } };
}

export function clearExamUnclearField(exam, field) {
  return clearUnclearField(exam, field);
}

/** Field errors that must be fixed before a detected exam can be applied. */
export function examRowIssues(row, { today = '' } = {}) {
  const item = row && typeof row === 'object' ? row : {};
  const issues = [];
  if (!cleanLine(item.subject, 60)) issues.push({ field: 'subject', message: 'Fach fehlt.' });
  const date = parseExamDate(item.date);
  if (!date) {
    issues.push({ field: 'date', message: 'Datum fehlt oder ist ungültig.' });
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(today) && date < today) {
    issues.push({ field: 'date', message: 'Das Datum muss heute oder später sein.' });
  }
  if (!EXAM_TYPES.some((entry) => entry.id === item.type)) {
    issues.push({ field: 'type', message: 'Art fehlt.' });
  }
  return issues;
}

export function examRowErrorText(row, options) {
  return examRowIssues(row, options)
    .map((issue) => issue.message)
    .join(' ');
}

/** Standard title when the photo did not show one, e.g. "Prüfung Mathematik". */
export function defaultExamTitle(exam) {
  const item = exam && typeof exam === 'object' ? exam : {};
  const title = cleanLine(item.title, 100);
  if (title) return title;
  const subject = cleanLine(item.subject, 60);
  if (!subject) return 'Prüfung';
  return item.type === 'abschlusspruefung' ? `Abschlussprüfung ${subject}` : `Prüfung ${subject}`;
}

export { DAYS };
