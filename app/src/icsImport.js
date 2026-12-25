/**
 * Public-only ICS calendar import.
 *
 * Reads calendars exported by WebUntis or any calendar app, plans a preview
 * (events, exams, weekly timetable lessons) with duplicate detection and
 * merges the chosen parts into the local Dayclear state. No network, no
 * server, no WebUntis credentials: the file or link is read in the browser.
 */

export const ICS_SOURCE = 'ics-import';
export const ICS_SOURCE_LABEL = 'aus Kalender importiert';

const EXAM_RE =
  /\b(klausur|klassenarbeit|schularbeit|schulaufgabe|pruefung|prüfung|test|kurztest|examen|leistungskontrolle|lernkontrolle|kurzarbeit|abitur|matura|steop)\b/i;
const SUBJECT_WORK_RE =
  /(?:^|[\s\-–:])(?:mathe|mathematik|deutsch|englisch|physik|chemie|biologie|bio|geschichte|erdkunde|politik|wirtschaft|recht|religion|kunst|musik|sport|französisch|franzoesisch|spanisch|latein|informatik)[\wäöüß]*[\s\-–:]*arbeit\b/i;
const TIMETABLE_RE = /\b(stundenplan|unterricht|timetable|lesson|stunde|doppelstunde|fach|lehrer)\b/i;
const ROOM_RE = /\braum\s*[:\-]?\s*([A-Za-z0-9ÄÖÜäöüß.\-]{1,20})/i;

const SUBJECT_KEYWORDS = [
  ['Mathematik', /\b(mathematik|mathe)\b/i],
  ['Deutsch', /\bdeutsch\b/i],
  ['Englisch', /\benglisch\b/i],
  ['Physik', /\bphysik\b/i],
  ['Chemie', /\bchemie\b/i],
  ['Biologie', /\b(biologie|bio)\b/i],
  ['Geschichte', /\bgeschichte\b/i],
  ['Erdkunde', /\b(erdkunde|geografie|geographie)\b/i],
  ['Politik', /\b(politik|sozialkunde|gemeinschaftskunde)\b/i],
  ['Informatik', /\binformatik\b/i],
  ['Französisch', /\b(französisch|franzoesisch|franz)\b/i],
  ['Spanisch', /\bspanisch\b/i],
  ['Latein', /\blatein\b/i],
  ['Kunst', /\bkunst\b/i],
  ['Musik', /\bmusik\b/i],
  ['Sport', /\bsport\b/i],
  ['Religion', /\b(religion|ethik)\b/i],
  ['Wirtschaft', /\bwirtschaft\b/i],
  ['Recht', /\brecht\b/i],
];

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const BYDAY_INDEX = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const SUBJECT_COLORS = ['blue', 'violet', 'teal', 'amber', 'rose', 'sky'];
const MAX_ICS_CHARS = 2_500_000;
const MAX_ICS_EVENTS = 2000;
const MAX_ICS_OCCURRENCES = 6000;

// Windows TZIDs appear in Outlook/phone exports; map the common ones to IANA names.
const WINDOWS_TIMEZONES = {
  'W. Europe Standard Time': 'Europe/Berlin',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'Romance Standard Time': 'Europe/Paris',
  'GMT Standard Time': 'Europe/London',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles',
  'UTC': 'UTC',
};

// ---------- small date/time helpers (wall clock, no timezone surprises) ----------

function pad(value) {
  return String(value).padStart(2, '0');
}

function dateKey(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function addDays(key, days) {
  const [year, month, day] = String(key).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return dateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function weekdayIndex(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function dayDiff(fromKey, toKey) {
  const [y1, m1, d1] = String(fromKey).split('-').map(Number);
  const [y2, m2, d2] = String(toKey).split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

function parseClock(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ''));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatClock(minutes) {
  if (!Number.isFinite(minutes)) return '';
  const wrapped = ((minutes % 1440) + 1440) % 1440;
  return `${pad(Math.floor(wrapped / 60))}:${pad(wrapped % 60)}`;
}

function addMinutes(clock, minutes) {
  const base = parseClock(clock);
  if (base == null) return '';
  return formatClock(base + minutes);
}

function minutesBetween(start, end) {
  const a = parseClock(start);
  const b = parseClock(end);
  if (a == null || b == null || b <= a) return 0;
  return b - a;
}

// ---------- ICS parser ----------

function unfoldIcs(text) {
  return String(text || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n[ \t]/g, '')
    .replace(/\r[ \t]/g, '')
    .replace(/\n[ \t]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
}

function splitLine(line) {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') quoted = !quoted;
    if (char === ':' && !quoted) {
      const left = line.slice(0, index);
      const value = line.slice(index + 1);
      const parts = left.split(';');
      const name = String(parts[0] || '').trim().toUpperCase();
      const params = {};
      for (const raw of parts.slice(1)) {
        const eq = raw.indexOf('=');
        if (eq < 0) continue;
        params[raw.slice(0, eq).trim().toUpperCase()] = raw.slice(eq + 1).trim();
      }
      return { name, params, value };
    }
  }
  return null;
}

function unescapeText(value) {
  return String(value || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function cleanTzid(value) {
  let text = String(value || '').trim().replace(/^"|"$/g, '');
  if (!text) return '';
  const tzfile = /Tzfile\/(.+)$/i.exec(text);
  if (tzfile) text = tzfile[1];
  if (WINDOWS_TIMEZONES[text]) text = WINDOWS_TIMEZONES[text];
  if (/^(utc|gmt|etc\/gmt)$/i.test(text)) return 'UTC';
  return text;
}

function resolveTimeZone(value) {
  const cleaned = cleanTzid(value);
  if (!cleaned) return '';
  if (cleaned === 'UTC') return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: cleaned }).format(new Date(0));
    return cleaned;
  } catch {
    return '';
  }
}

function browserTimeZone(value) {
  const explicit = resolveTimeZone(value);
  if (explicit) return explicit;
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function zonedParts(date, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const map = {};
    for (const part of parts) {
      if (part.type !== 'literal') map[part.type] = Number(part.value);
    }
    return {
      year: map.year,
      month: map.month,
      day: map.day,
      hour: map.hour,
      minute: map.minute,
      second: map.second,
    };
  } catch {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      second: date.getUTCSeconds(),
    };
  }
}

function wallTimeToDate(year, month, day, hours, minutes, seconds, sourceZone) {
  const wanted = Date.UTC(year, month - 1, day, hours, minutes, seconds);
  if (!sourceZone || sourceZone === 'UTC') return new Date(wanted);
  let guess = wanted;
  for (let step = 0; step < 3; step += 1) {
    const parts = zonedParts(new Date(guess), sourceZone);
    const asIfUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const diff = wanted - asIfUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

function localWallFromInstant(date, targetZone) {
  const parts = zonedParts(date, targetZone);
  return {
    date: dateKey(parts.year, parts.month, parts.day),
    start: `${pad(parts.hour % 24)}:${pad(parts.minute)}`,
  };
}

/**
 * Parses an ICS date/time and converts it to the target wall clock. UTC
 * values (Z), explicit TZIDs and the calendar default timezone are honoured.
 * Floating values without a timezone stay as wall clock in the target zone.
 */
function parseIcsDate(value, params = {}, context = {}) {
  const raw = String(value || '').trim();
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i.exec(raw);
  if (!match) return null;
  const [, y, mo, d, h = '', mi = '', s = '', z] = match;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
  const sourceDate = dateKey(year, month, day);
  if (!h) {
    return {
      date: sourceDate,
      start: '',
      allDay: true,
      utc: false,
      sourceDate,
      sourceStart: '',
      sourceTimeZone: '',
    };
  }
  const sourceStart = `${pad(Number(h))}:${pad(Number(mi))}`;
  const hours = Number(h);
  const minutes = Number(mi);
  const seconds = Number(s || 0);
  if (hours > 23 || minutes > 59 || seconds > 60) return null;
  const targetZone = browserTimeZone(context.targetTimeZone);
  const explicitZone = resolveTimeZone(params.TZID);
  const defaultZone = resolveTimeZone(context.defaultTimeZone);
  const sourceZone = z ? 'UTC' : explicitZone || defaultZone || '';
  if (!sourceZone) {
    return {
      date: sourceDate,
      start: sourceStart,
      allDay: false,
      utc: Boolean(z),
      tzid: params.TZID || '',
      sourceDate,
      sourceStart,
      sourceTimeZone: '',
    };
  }
  const instant = wallTimeToDate(year, month, day, hours, minutes, Math.min(seconds, 59), sourceZone);
  const local = localWallFromInstant(instant, targetZone);
  return {
    date: local.date,
    start: local.start,
    allDay: false,
    utc: Boolean(z),
    tzid: params.TZID || '',
    sourceDate,
    sourceStart,
    sourceTimeZone: sourceZone,
  };
}

function normalizeParsedDate(parsed) {
  if (!parsed) return null;
  return {
    date: parsed.date,
    start: parsed.start,
    allDay: Boolean(parsed.allDay),
    sourceDate: parsed.sourceDate || parsed.date,
    sourceStart: parsed.sourceStart ?? parsed.start ?? '',
    sourceTimeZone: parsed.sourceTimeZone || '',
  };
}

function parseDurationMinutes(value) {
  const match = /^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(
    String(value || '').trim(),
  );
  if (!match || match[1]) return 0;
  const [, , weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0] = match;
  return (
    Number(weeks) * 7 * 1440 +
    Number(days) * 1440 +
    Number(hours) * 60 +
    Number(minutes) +
    Math.round(Number(seconds) / 60)
  );
}

function parseRRule(value, context = {}) {
  const rule = {};
  for (const part of String(value || '').split(';')) {
    const [rawKey, rawValue] = part.split('=');
    if (!rawKey || !rawValue) continue;
    const key = rawKey.trim().toUpperCase();
    const val = rawValue.trim();
    if (key === 'BYDAY') {
      rule.BYDAY = [];
      for (const entry of val.split(',')) {
        const match = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(entry.trim());
        if (!match) continue;
        const weekday = BYDAY_INDEX[match[2].toUpperCase()];
        const ordinal = match[1] ? Number(match[1]) : 0;
        if (weekday != null && Number.isInteger(ordinal)) rule.BYDAY.push({ weekday, ordinal });
      }
    } else if (key === 'COUNT' || key === 'INTERVAL') {
      rule[key] = Math.max(1, Math.trunc(Number(val) || 1));
    } else if (key === 'BYSETPOS' || key === 'BYMONTHDAY' || key === 'BYMONTH') {
      rule[key] = val
        .split(',')
        .map((entry) => Math.trunc(Number(entry)))
        .filter((entry) => Number.isFinite(entry) && entry !== 0);
    } else if (key === 'WKST') {
      rule.WKST = BYDAY_INDEX[val.toUpperCase()] ?? 1;
    } else if (key === 'UNTIL') {
      const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
      if (dateOnly) {
        rule.UNTIL = {
          date: dateKey(Number(dateOnly[1]), Number(dateOnly[2]), Number(dateOnly[3])),
          start: '',
        };
      } else {
        const until = normalizeParsedDate(parseIcsDate(val, {}, context));
        rule.UNTIL = until ? { date: until.date, start: until.allDay ? '' : until.start } : null;
      }
    } else {
      rule[key] = val.toUpperCase();
    }
  }
  return rule;
}

/**
 * Reads all VCALENDAR blocks of an ICS text. Each block keeps its own
 * X-WR-CALNAME and X-WR-TIMEZONE so several calendars in one file do not
 * inherit the timezone of the first calendar.
 */
function readCalendarBlocks(text) {
  const lines = unfoldIcs(text).split('\n');
  const blocks = [];
  let block = null;
  let event = null;
  let stack = [];
  const ensureBlock = () => {
    if (!block) {
      block = { names: [], timeZones: [], events: [] };
      blocks.push(block);
    }
    return block;
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      event = [];
      stack = [];
      continue;
    }
    if (upper === 'END:VEVENT') {
      if (event) ensureBlock().events.push(event);
      event = null;
      stack = [];
      continue;
    }
    if (event) {
      if (upper.startsWith('BEGIN:')) {
        // Nested components such as VALARM are ignored until their END.
        stack.push(`END:${upper.slice(6)}`);
        continue;
      }
      if (stack.length) {
        if (upper === stack[stack.length - 1]) stack.pop();
        continue;
      }
      const parsed = splitLine(trimmed);
      if (parsed) event.push(parsed);
      continue;
    }
    if (upper === 'BEGIN:VCALENDAR') {
      block = { names: [], timeZones: [], events: [] };
      blocks.push(block);
      stack = [];
      continue;
    }
    if (upper === 'END:VCALENDAR') {
      block = null;
      stack = [];
      continue;
    }
    if (upper.startsWith('BEGIN:')) {
      stack.push(`END:${upper.slice(6)}`);
      continue;
    }
    if (stack.length) {
      if (upper === stack[stack.length - 1]) stack.pop();
      continue;
    }
    if (!block) continue;
    const prop = splitLine(trimmed);
    if (!prop?.name) continue;
    if (prop.name === 'X-WR-CALNAME') {
      const name = unescapeText(prop.value);
      if (name && !block.names.includes(name)) block.names.push(name);
    } else if (prop.name === 'X-WR-TIMEZONE') {
      block.timeZones.push(prop.value.trim());
    }
  }
  if (event) ensureBlock().events.push(event);
  return blocks;
}

function eventFromProperties(props, context = {}) {
  const fields = {
    uid: '',
    summary: '',
    description: '',
    location: '',
    categories: [],
    status: '',
    rrule: null,
    exdates: [],
    rdates: [],
    recurrenceId: null,
    start: null,
    end: null,
    durationMinutes: 0,
  };
  const raw = { start: null, end: null, rrule: '', exdates: [], rdates: [], recurrenceId: null };
  for (const prop of props) {
    if (!prop.name) continue;
    const value = prop.value;
    const params = prop.params || {};
    switch (prop.name) {
      case 'UID':
        fields.uid = unescapeText(value);
        break;
      case 'SUMMARY':
        fields.summary = unescapeText(value);
        break;
      case 'DESCRIPTION':
        fields.description = unescapeText(value);
        break;
      case 'LOCATION':
        fields.location = unescapeText(value);
        break;
      case 'CATEGORIES':
        fields.categories.push(
          ...String(value || '')
            .split(',')
            .map((entry) => unescapeText(entry))
            .filter(Boolean),
        );
        break;
      case 'STATUS':
        fields.status = String(value || '').trim().toUpperCase();
        break;
      case 'RRULE':
        raw.rrule = String(value || '').trim();
        break;
      case 'EXDATE':
        raw.exdates.push({ value: String(value || ''), params });
        break;
      case 'RDATE':
        raw.rdates.push({ value: String(value || ''), params });
        break;
      case 'RECURRENCE-ID':
        raw.recurrenceId = { value: String(value || '').trim(), params };
        break;
      case 'DTSTART':
        raw.start = { value, params };
        break;
      case 'DTEND':
        raw.end = { value, params };
        break;
      case 'DURATION':
        fields.durationMinutes = parseDurationMinutes(value);
        break;
      default:
        break;
    }
  }
  const targetTimeZone = context.targetTimeZone;
  const calendarDefault = context.defaultTimeZone || '';
  if (raw.start) {
    fields.start = parseIcsDate(raw.start.value, raw.start.params, {
      targetTimeZone,
      defaultTimeZone: calendarDefault,
    });
  }
  const eventDefault = fields.start?.sourceTimeZone || calendarDefault;
  const dateContext = { targetTimeZone, defaultTimeZone: eventDefault };
  if (raw.end) fields.end = parseIcsDate(raw.end.value, raw.end.params, dateContext);
  if (raw.recurrenceId) {
    fields.recurrenceId = normalizeParsedDate(
      parseIcsDate(raw.recurrenceId.value, raw.recurrenceId.params, dateContext),
    );
  }
  for (const entry of raw.exdates) {
    for (const part of entry.value.split(',')) {
      const parsed = normalizeParsedDate(parseIcsDate(part.trim(), entry.params, dateContext));
      if (parsed) fields.exdates.push(parsed);
    }
  }
  for (const entry of raw.rdates) {
    for (const part of entry.value.split(',')) {
      const parsed = normalizeParsedDate(parseIcsDate(part.trim(), entry.params, dateContext));
      if (parsed) fields.rdates.push(parsed);
    }
  }
  if (raw.rrule) fields.rrule = parseRRule(raw.rrule, dateContext);
  return fields;
}

function fieldsDurationMinutes(fields) {
  const start = normalizeParsedDate(fields.start);
  if (!start?.date) return 0;
  if (start.allDay) {
    if (fields.durationMinutes > 0) return Math.max(1440, fields.durationMinutes);
    const end = normalizeParsedDate(fields.end);
    if (end?.date && end.date > start.date) return dayDiff(start.date, end.date) * 1440;
    return 1440;
  }
  if (fields.durationMinutes > 0) return fields.durationMinutes;
  const end = normalizeParsedDate(fields.end);
  const startClock = parseClock(start.start);
  const endClock = end ? parseClock(end.start) : null;
  if (!end || startClock == null || endClock == null) return 0;
  const minutes = dayDiff(start.date, end.date) * 1440 + endClock - startClock;
  return minutes > 0 ? minutes : 0;
}

function expandOccurrences(fields, { windowStart, windowEnd, targetTimeZone }) {
  const start = normalizeParsedDate(fields.start);
  if (!start || !start.date) return [];
  const isAllDay = Boolean(start.allDay);
  const durationMinutes = fieldsDurationMinutes(fields);
  const allDaySpanDays = isAllDay ? Math.max(1, Math.round(durationMinutes / 1440)) : 1;
  const exdates = Array.isArray(fields.exdates) ? fields.exdates : [];
  const baseTitle = fields.summary?.trim() || 'Termin';
  const baseUid = fields.uid || baseTitle;
  // Recurrences are generated on the source wall clock (TZID/UTC/floating) and
  // converted per occurrence, so a DST switch in the source zone stays correct.
  const sourceZone = isAllDay ? '' : start.sourceTimeZone || '';
  const seriesStartDate = isAllDay ? start.date : start.sourceDate || start.date;
  const baseClock = isAllDay ? '' : start.sourceStart || start.start;
  const targetZone = browserTimeZone(targetTimeZone);
  const endWindow = addDays(windowEnd, 3);
  const resolveCandidate = (date, clock) => {
    if (isAllDay) return { date, clock: '' };
    const sourceClock = clock || baseClock;
    if (!sourceZone) return { date, clock: sourceClock };
    const [year, month, day] = date.split('-').map(Number);
    const [hours, minutes] = String(sourceClock).split(':').map(Number);
    const instant = wallTimeToDate(year, month, day, hours || 0, minutes || 0, 0, sourceZone);
    const local = localWallFromInstant(instant, targetZone);
    return { date: local.date, clock: local.start };
  };
  const isExcluded = (date, clock) =>
    exdates.some((entry) => entry.date === date && (entry.allDay || !entry.start || entry.start === clock));
  const seen = new Set();
  const output = [];

  const makeOccurrence = (date, index, clock, recurring) => {
    if (!date || date < windowStart || date > windowEnd) return null;
    if (isExcluded(date, clock)) return null;
    const endClock =
      !isAllDay && durationMinutes > 0 ? addMinutes(clock || baseClock, durationMinutes) : '';
    const endDate = isAllDay && allDaySpanDays > 1 ? addDays(date, allDaySpanDays - 1) : '';
    return {
      uid: baseUid,
      externalId: `${baseUid}:${date}:${clock || 'all'}:${index}`,
      title: baseTitle,
      description: fields.description,
      location: fields.location,
      categories: fields.categories,
      date,
      start: isAllDay ? '' : clock || baseClock,
      end: endClock,
      endDate,
      allDay: isAllDay,
      recurring: Boolean(recurring),
      status: fields.status,
    };
  };
  const pushOccurrence = (occurrence) => {
    if (!occurrence) return;
    const key = `${occurrence.date}|${occurrence.start}`;
    if (seen.has(key)) return;
    seen.add(key);
    output.push(occurrence);
  };
  const addRdates = () => {
    for (const extra of fields.rdates || []) {
      if (!extra?.date) continue;
      const clock = extra.allDay || isAllDay ? '' : extra.start || baseClock;
      pushOccurrence(makeOccurrence(extra.date, output.length, clock, Boolean(fields.rrule)));
    }
  };
  const finish = () => {
    addRdates();
    output.sort(
      (a, b) => a.date.localeCompare(b.date) || String(a.start).localeCompare(String(b.start)),
    );
    return output;
  };

  const rule = fields.rrule;
  if (!rule) {
    const resolved = resolveCandidate(seriesStartDate, baseClock);
    pushOccurrence(makeOccurrence(resolved.date, 0, resolved.clock, false));
    return finish();
  }

  const frequency = String(rule.FREQ || '').toUpperCase();
  const interval = Math.max(1, Math.trunc(Number(rule.INTERVAL) || 1));
  const maxCount = rule.COUNT ? Math.max(1, Math.min(10000, Math.trunc(Number(rule.COUNT)))) : 0;
  const until = rule.UNTIL?.date ? rule.UNTIL : null;
  const atUntil = (date, clock) => {
    if (!until) return false;
    if (date > until.date) return true;
    if (date === until.date && until.start && !isAllDay) {
      return (clock || baseClock) > until.start;
    }
    return false;
  };
  let seriesCount = 0;
  const tryCandidate = (date, clock = baseClock) => {
    if (date < seriesStartDate) return false;
    const resolved = resolveCandidate(date, clock);
    if (atUntil(resolved.date, resolved.clock)) return true;
    seriesCount += 1;
    if (maxCount && seriesCount > maxCount) return true;
    pushOccurrence(makeOccurrence(resolved.date, seriesCount - 1, resolved.clock, true));
    return output.length >= 600;
  };

  if (frequency === 'WEEKLY') {
    const weekdays = rule.BYDAY?.length
      ? [...new Set(rule.BYDAY.map((entry) => entry.weekday))]
      : [weekdayIndex(seriesStartDate)];
    const wkst = Number.isInteger(rule.WKST) ? rule.WKST : 1;
    const sortedDays = [...weekdays].sort(
      (a, b) => ((a - wkst + 7) % 7) - ((b - wkst + 7) % 7),
    );
    let weekStart = addDays(seriesStartDate, -((weekdayIndex(seriesStartDate) - wkst + 7) % 7));
    for (let week = 0; week < 6000 && weekStart <= endWindow; week += 1) {
      for (const weekday of sortedDays) {
        const date = addDays(weekStart, (weekday - wkst + 7) % 7);
        if (date < seriesStartDate) continue;
        if (tryCandidate(date)) return finish();
      }
      weekStart = addDays(weekStart, 7 * interval);
    }
    return finish();
  }

  if (frequency === 'DAILY') {
    let date = seriesStartDate;
    for (let step = 0; step < 20000 && date <= endWindow; step += 1) {
      if (tryCandidate(date)) return finish();
      date = addDays(date, interval);
    }
    return finish();
  }

  if (frequency === 'MONTHLY' || frequency === 'YEARLY') {
    const startYear = Number(seriesStartDate.slice(0, 4));
    const startMonth = Number(seriesStartDate.slice(5, 7));
    const startDay = Number(seriesStartDate.slice(8, 10));
    const monthDays = (year, month, useSetPos = false) => {
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const days = new Set();
      if (rule.BYMONTHDAY?.length) {
        for (const rawDay of rule.BYMONTHDAY) {
          if (rawDay > 0 && rawDay <= lastDay) days.add(rawDay);
          if (rawDay < 0) {
            const day = lastDay + 1 + rawDay;
            if (day >= 1) days.add(day);
          }
        }
      } else if (rule.BYDAY?.length) {
        for (const entry of rule.BYDAY) {
          if (entry.ordinal > 0) {
            const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
            const day = 1 + ((entry.weekday - firstWeekday + 7) % 7) + (entry.ordinal - 1) * 7;
            if (day <= lastDay) days.add(day);
          } else if (entry.ordinal < 0) {
            const lastWeekday = new Date(Date.UTC(year, month - 1, lastDay)).getUTCDay();
            const day = lastDay - ((lastWeekday - entry.weekday + 7) % 7) + (entry.ordinal + 1) * 7;
            if (day >= 1) days.add(day);
          } else {
            for (let day = 1; day <= lastDay; day += 1) {
              if (new Date(Date.UTC(year, month - 1, day)).getUTCDay() === entry.weekday) {
                days.add(day);
              }
            }
          }
        }
      } else {
        days.add(Math.min(startDay, lastDay));
      }
      let sorted = [...days].sort((a, b) => a - b);
      if (useSetPos && rule.BYSETPOS?.length) {
        const picked = new Set();
        for (const position of rule.BYSETPOS) {
          const index = position > 0 ? position - 1 : sorted.length + position;
          if (index >= 0 && index < sorted.length) picked.add(sorted[index]);
        }
        sorted = sorted.filter((day) => picked.has(day));
      }
      return sorted.map((day) => dateKey(year, month, day));
    };

    if (frequency === 'MONTHLY') {
      let year = startYear;
      let month = startMonth;
      for (let step = 0; step < 1200; step += 1) {
        if (!rule.BYMONTH?.length || rule.BYMONTH.includes(month)) {
          for (const date of monthDays(year, month, true)) {
            if (date < seriesStartDate) continue;
            if (tryCandidate(date)) return finish();
          }
        }
        const index = year * 12 + (month - 1) + interval;
        year = Math.floor(index / 12);
        month = (index % 12) + 1;
        if (dateKey(year, month, 1) > endWindow) break;
      }
    } else {
      for (let step = 0; step < 200; step += 1) {
        const year = startYear + step * interval;
        if (dateKey(year, 1, 1) > endWindow) break;
        const months = rule.BYMONTH?.length
          ? [...new Set(rule.BYMONTH)].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b)
          : [startMonth];
        for (const month of months) {
          for (const date of monthDays(year, month)) {
            if (date < seriesStartDate) continue;
            if (tryCandidate(date)) return finish();
          }
        }
      }
    }
    return finish();
  }

  tryCandidate(seriesStartDate, baseClock);
  return finish();
}

function fail(code, message) {
  return { ok: false, code, message };
}

/**
 * Parse an ICS text into calendar occurrences. Never throws for bad input.
 */
export function parseIcsCalendar(text, { today = '', windowDays = 400, timeZone = '' } = {}) {
  const rawText = String(text || '');
  if (rawText.length > MAX_ICS_CHARS) {
    return fail(
      'too-large',
      'Die Kalenderdatei ist zu groß für den Import auf dem Gerät (höchstens 2,5 MB). Bitte exportiere einen kleineren Zeitraum.',
    );
  }
  const source = rawText.trim();
  if (!source) {
    return fail('empty', 'Die Datei ist leer. Bitte wähle eine ICS-Datei mit Terminen.');
  }
  if (!/BEGIN:VCALENDAR/i.test(source)) {
    return fail(
      'not-calendar',
      'Das ist keine gültige ICS-Kalenderdatei. Bitte exportiere den Kalender erneut.',
    );
  }
  if (!/BEGIN:VEVENT/i.test(source)) {
    return fail('empty-calendar', 'Der Kalender enthält keine Termine.');
  }
  const blocks = readCalendarBlocks(source);
  const rawEvents = [];
  for (const block of blocks) {
    const defaultTimeZone =
      block.timeZones.map((value) => resolveTimeZone(value)).find(Boolean) || '';
    for (const props of block.events) rawEvents.push({ props, defaultTimeZone });
  }
  if (!rawEvents.length) {
    return fail('empty-calendar', 'Der Kalender enthält keine Termine.');
  }
  let truncated = 0;
  if (rawEvents.length > MAX_ICS_EVENTS) {
    truncated = rawEvents.length - MAX_ICS_EVENTS;
    rawEvents.length = MAX_ICS_EVENTS;
  }
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(String(today)) ? today : new Date().toISOString().slice(0, 10);
  const windowStart = todayKey;
  const windowEnd = addDays(todayKey, windowDays);
  const targetTimeZone = browserTimeZone(timeZone);
  const calendarNames = [];
  for (const block of blocks) {
    for (const name of block.names) {
      if (name && !calendarNames.includes(name)) calendarNames.push(name);
    }
  }

  const parsedEvents = rawEvents.map(({ props, defaultTimeZone }) =>
    eventFromProperties(props, {
      targetTimeZone,
      defaultTimeZone,
    }),
  );
  const masters = [];
  const overridesByUid = new Map();
  const loneOverrides = [];
  for (const fields of parsedEvents) {
    if (fields.recurrenceId) {
      if (fields.uid) {
        const list = overridesByUid.get(fields.uid) || [];
        list.push(fields);
        overridesByUid.set(fields.uid, list);
      } else {
        loneOverrides.push(fields);
      }
    } else {
      masters.push(fields);
    }
  }

  let skipped = 0;
  const occurrences = [];
  const addOverride = (master, override) => {
    if (override.status === 'CANCELLED') return;
    if (!override.start) {
      skipped += 1;
      return;
    }
    const merged = {
      ...master,
      ...override,
      summary: override.summary || master.summary,
      description: override.description || master.description,
      location: override.location || master.location,
      categories: override.categories.length ? override.categories : master.categories,
      status: override.status || master.status,
      rrule: null,
      exdates: [],
      rdates: [],
      recurrenceId: null,
      end: override.end || null,
      durationMinutes: override.durationMinutes || fieldsDurationMinutes(master),
    };
    if (!override.end && !override.durationMinutes) merged.end = null;
    const expanded = expandOccurrences(merged, { windowStart, windowEnd, targetTimeZone });
    for (const occurrence of expanded) occurrences.push(occurrence);
  };

  for (const fields of masters) {
    if (!fields.start) {
      skipped += 1;
      continue;
    }
    if (fields.status === 'CANCELLED') {
      skipped += 1;
      continue;
    }
    let expanded = expandOccurrences(fields, { windowStart, windowEnd, targetTimeZone });
    const overrides = fields.uid ? overridesByUid.get(fields.uid) : null;
    if (overrides?.length) {
      const excludedKeys = new Set(
        overrides
          .filter((entry) => entry.recurrenceId)
          .map((entry) => `${entry.recurrenceId.date}|${entry.recurrenceId.start || ''}`),
      );
      expanded = expanded.filter((entry) => !excludedKeys.has(`${entry.date}|${entry.start || ''}`));
      overridesByUid.delete(fields.uid);
      for (const override of overrides) addOverride(fields, override);
    }
    for (const occurrence of expanded) occurrences.push(occurrence);
  }

  const leftovers = [
    ...loneOverrides,
    ...[...overridesByUid.values()].flat(),
  ];
  for (const fields of leftovers) {
    if (fields.status === 'CANCELLED') continue;
    if (!fields.start) {
      skipped += 1;
      continue;
    }
    const expanded = expandOccurrences(
      { ...fields, rrule: null, exdates: [], rdates: [] },
      { windowStart, windowEnd, targetTimeZone },
    );
    for (const occurrence of expanded) occurrences.push(occurrence);
  }

  if (!occurrences.length) {
    return fail(
      'no-usable',
      skipped
        ? 'Im Kalender stehen keine lesbaren Termine mit Datum. Bitte exportiere die Datei erneut.'
        : 'Im Kalender stehen keine Termine im übernehmbaren Zeitraum.',
    );
  }
  occurrences.sort(
    (a, b) => a.date.localeCompare(b.date) || String(a.start).localeCompare(String(b.start)),
  );
  if (occurrences.length > MAX_ICS_OCCURRENCES) {
    truncated += occurrences.length - MAX_ICS_OCCURRENCES;
    occurrences.length = MAX_ICS_OCCURRENCES;
  }
  const calendarName = calendarNames.join(' + ');
  return {
    ok: true,
    calendarName,
    calendarNames,
    occurrences,
    skipped,
    truncated,
    windowStart,
    windowEnd,
    timeZone: targetTimeZone,
  };
}

// ---------- classification and planning ----------

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashString(value) {
  let hash = 2166136261;
  const input = String(value || '');
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function slugify(value) {
  return (
    normalize(value)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'fach'
  );
}

function cleanTitle(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–:]+|[\s\-–:]+$/g, '')
    .slice(0, 110);
}

function inferExamType(text) {
  const value = normalize(text);
  if (/\b(muendlich|muendliche|abfrage|kolloquium)\b/.test(value)) return 'muendlich';
  if (/\b(praesentation|presentation|referat)\b/.test(value)) return 'praesentation';
  if (/\b(test|kurztest|quiz|lernkontrolle|kurzarbeit|steop)\b/.test(value)) return 'test';
  if (/\b(abitur|matura|abschlusspruefung|abschluss)\b/.test(value)) return 'abschlusspruefung';
  return 'klassenarbeit';
}

function isExamOccurrence(occ) {
  const text = `${occ.title} ${occ.description} ${occ.categories.join(' ')}`;
  return EXAM_RE.test(text) || SUBJECT_WORK_RE.test(text);
}

function matchSubject(haystack, subjects) {
  const hay = normalize(haystack);
  let best = null;
  for (const subject of subjects) {
    const name = normalize(subject?.name);
    if (!name || name.length < 2) continue;
    if (!hay.includes(name)) continue;
    if (!best || String(subject.name).length > String(best.name).length) best = subject;
  }
  return best;
}

function inferSubjectName(text, subjects) {
  const matched = matchSubject(text, subjects);
  if (matched) return matched.name;
  for (const [name, pattern] of SUBJECT_KEYWORDS) {
    if (pattern.test(text)) {
      const existing = subjects.find((subject) => normalize(subject.name) === normalize(name));
      return existing ? existing.name : name;
    }
  }
  return '';
}

function extractSubjectName(occ, subjects) {
  const matched = matchSubject(
    `${occ.title} ${occ.description} ${occ.location} ${occ.categories.join(' ')}`,
    subjects,
  );
  if (matched) return matched.name;
  const inferred = inferSubjectName(`${occ.title} ${occ.categories.join(' ')}`, subjects);
  if (inferred) return inferred;
  if (occ.categories.length) {
    const category = occ.categories.find((entry) => !TIMETABLE_RE.test(entry) && !EXAM_RE.test(entry));
    if (category) return cleanTitle(category).slice(0, 40);
  }
  const cleaned = cleanTitle(
    occ.title
      .replace(EXAM_RE, '')
      .replace(/\b(klausur|klassenarbeit|test|pruefung|prüfung|arbeit|ueber|über|zum|zur|in|fach)\b/gi, ' ')
      .replace(/[()[\]]/g, ' '),
  );
  return cleaned.slice(0, 40) || 'Allgemein';
}

function extractExamTitle(occ) {
  return cleanTitle(occ.title.replace(/\s+/g, ' ')) || 'Klassenarbeit';
}

function extractTimetableSubject(occ, subjects) {
  const matched = matchSubject(`${occ.title} ${occ.description} ${occ.categories.join(' ')}`, subjects);
  if (matched) return matched.name;
  const inferred = inferSubjectName(`${occ.title} ${occ.description}`, subjects);
  if (inferred) return inferred;
  const cleaned = cleanTitle(
    occ.title
      .replace(/\b(stundenplan|unterricht|stunde|doppelstunde|vertretung|entfall)\b/gi, ' ')
      .replace(/\s*[-–:|].*$/, ' ')
      .replace(/\(.*?\)/g, ' '),
  );
  return cleaned.slice(0, 40) || 'Unterricht';
}

function extractRoom(occ) {
  const hay = `${occ.location} ${occ.description}`;
  const match = ROOM_RE.exec(hay);
  if (match) return cleanTitle(match[1]).slice(0, 20);
  const location = cleanTitle(occ.location);
  if (location && location.length <= 20 && !/^\d{5}/.test(location)) return location;
  return '';
}

function isTimetableOccurrence(occ, subjects) {
  if (occ.allDay || !/^\d{2}:\d{2}$/.test(occ.start)) return false;
  // Rooms alone ("Raum A201") do not make an event a lesson; only explicit
  // timetable wording or a known subject does. Recurring clubs and meetings
  // with a room stay normal calendar events.
  const hay = `${occ.title} ${occ.description} ${occ.categories.join(' ')}`;
  const marker = TIMETABLE_RE.test(hay) || occ.categories.some((entry) => TIMETABLE_RE.test(entry));
  const subject = matchSubject(hay, subjects);
  const duration = minutesBetween(occ.start, occ.end);
  if (occ.recurring && (subject || marker)) return true;
  if (marker && duration > 0 && duration <= 240) return true;
  return false;
}

function uidFromExternalId(externalId) {
  const match = /^(.*):\d{4}-\d{2}-\d{2}:[^:]*:\d+$/.exec(String(externalId || ''));
  return match ? match[1] : '';
}

function matchesMovedOccurrence(entry, occ) {
  // A single (non-recurring) calendar entry keeps its UID when it is moved to
  // another day or time. Recurring series produce many occurrences with the
  // same UID, so only non-recurring entries are matched by UID alone.
  if (!entry || !occ || occ.recurring) return false;
  if (entry.recurring === true) return false;
  const sourceUid = entry.sourceUid || uidFromExternalId(entry.externalId);
  return Boolean(sourceUid && occ.uid && sourceUid === occ.uid);
}

function existingEventKey(entry) {
  return `${entry?.date || ''}|${entry?.start || ''}|${normalize(entry?.title)}`;
}

function existingExamKey(entry) {
  return `${entry?.date || ''}|${normalize(String(entry?.title || '').replace(/^Arbeit:\s*/i, ''))}`;
}

function existingTimetableKey(day, entry) {
  return `${day}|${entry?.start || ''}|${entry?.end || ''}|${normalize(entry?.subject)}|${normalize(entry?.room)}`;
}

function noteFromOccurrence(occ) {
  const parts = [];
  if (occ.location) parts.push(occ.location);
  if (occ.description) parts.push(occ.description);
  return parts.join(' · ').replace(/\s+/g, ' ').trim().slice(0, 400);
}

/**
 * Build a preview plan. Does not change any state.
 */
export function planIcsImport(calendar, { today = '', state = {}, now = '' } = {}) {
  if (!calendar?.ok || !Array.isArray(calendar.occurrences)) {
    return { ok: false, message: calendar?.message || 'Der Kalender konnte nicht gelesen werden.' };
  }
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(String(today)) ? today : new Date().toISOString().slice(0, 10);
  const timestamp = now || new Date().toISOString();
  const learning = state?.learning && typeof state.learning === 'object' ? state.learning : {};
  const subjects = Array.isArray(learning.subjects) ? learning.subjects : [];
  const existingEvents = Array.isArray(state?.events) ? state.events : [];
  const existingExams = Array.isArray(learning.exams) ? learning.exams : [];
  const timetable = state?.timetable && typeof state.timetable === 'object' ? state.timetable : {};
  const existingLessonRecords = [];
  for (const day of Object.keys(timetable)) {
    for (const lesson of Array.isArray(timetable[day]) ? timetable[day] : []) {
      if (lesson && typeof lesson === 'object') existingLessonRecords.push({ day, lesson });
    }
  }

  const eventKeys = new Set(existingEvents.map(existingEventKey));
  const existingEventExternal = new Set(
    existingEvents.map((entry) => entry?.externalId).filter(Boolean),
  );
  const examKeys = new Set(existingExams.map(existingExamKey));
  const timetableKeys = new Set();
  for (const day of Object.keys(timetable)) {
    const lessons = Array.isArray(timetable[day]) ? timetable[day] : [];
    for (const lesson of lessons) timetableKeys.add(existingTimetableKey(day, lesson));
  }

  const items = { events: [], exams: [], timetable: [] };
  const seenTimetableKeys = new Set();
  const subjectsById = new Map(subjects.map((subject) => [subject.id, subject]));
  const newSubjectMap = new Map();
  let skipped = Number(calendar.skipped || 0);

  const ensureSubject = (name) => {
    const wanted = cleanTitle(name) || 'Allgemein';
    const existing = subjects.find((subject) => normalize(subject.name) === normalize(wanted));
    if (existing) return { id: existing.id, name: existing.name, isNew: false };
    const baseId = `subject-ics-${slugify(wanted)}`;
    let id = baseId;
    let counter = 2;
    while (subjectsById.has(id) || newSubjectMap.has(id)) {
      id = `${baseId}-${counter}`;
      counter += 1;
    }
    const record = { id, name: wanted, isNew: true };
    newSubjectMap.set(id, record);
    return record;
  };

  for (const occ of calendar.occurrences) {
    if (!occ?.date || !occ.title) {
      skipped += 1;
      continue;
    }
    const hay = `${occ.title} ${occ.description} ${occ.categories.join(' ')}`;
    if (isExamOccurrence(occ)) {
      const title = extractExamTitle(occ);
      const key = `${occ.date}|${normalize(title)}`;
      const subjectName = inferSubjectName(hay, subjects) || extractSubjectName(occ, subjects);
      const subject = ensureSubject(subjectName);
      const type = inferExamType(hay);
      const note = noteFromOccurrence(occ).slice(0, 600);
      const room = extractRoom(occ);
      let duplicate = examKeys.has(key);
      let willUpdate = false;
      let existingId = '';
      const match = existingExams.find(
        (entry) =>
          entry &&
          entry.id &&
          entry.source === ICS_SOURCE &&
          ((occ.externalId && entry.externalId === occ.externalId) ||
            matchesMovedOccurrence(entry, occ) ||
            existingExamKey(entry) === key),
      );
      if (match) {
        const changed =
          (match.title || '') !== title ||
          (match.date || '') !== occ.date ||
          (match.type || 'klassenarbeit') !== type ||
          (match.note || '') !== note ||
          (match.room || '') !== room ||
          (match.subjectId || '') !== subject.id;
        if (changed) {
          duplicate = true;
          willUpdate = true;
          existingId = match.id;
        }
      }
      if (!duplicate) examKeys.add(key);
      items.exams.push({
        kind: 'exam',
        uid: `exam-${hashString(`${occ.externalId}|${title}`)}`,
        externalId: occ.externalId,
        sourceUid: occ.uid || '',
        recurring: Boolean(occ.recurring),
        title,
        date: occ.date,
        type,
        note,
        room,
        subjectId: subject.id,
        subjectName: subject.name,
        newSubject: subject.isNew,
        source: ICS_SOURCE,
        sourceLabel: ICS_SOURCE_LABEL,
        duplicate,
        willUpdate,
        existingId,
        duplicateOf: willUpdate ? 'wird aktualisiert' : duplicate ? 'Klausur schon vorhanden' : '',
        label: title,
        meta: `${occ.date} · ${subject.name}${room ? ` · Raum ${room}` : ''}`,
      });
      continue;
    }

    if (isTimetableOccurrence(occ, subjects)) {
      const end =
        occ.end && parseClock(occ.end) > parseClock(occ.start)
          ? occ.end
          : addMinutes(occ.start, 45);
      const subject = extractTimetableSubject(occ, subjects);
      const room = extractRoom(occ);
      const day = DAY_KEYS[weekdayIndex(occ.date)];
      const key = existingTimetableKey(day, { start: occ.start, end, subject, room });
      // Recurring weekly lessons produce many occurrences; one preview row per weekly slot.
      if (seenTimetableKeys.has(key)) continue;
      seenTimetableKeys.add(key);
      let duplicate = timetableKeys.has(key);
      let willUpdate = false;
      let existingId = '';
      const lessonSourceUid = (lesson) =>
        lesson.sourceUid || uidFromExternalId(lesson.externalId) || '';
      const matchesLessonUid = (record) =>
        record.lesson.source === ICS_SOURCE &&
        Boolean(occ.uid) &&
        lessonSourceUid(record.lesson) === occ.uid;
      let match = existingLessonRecords.find(
        (record) =>
          record.day === day &&
          record.lesson.source === ICS_SOURCE &&
          record.lesson.id &&
          occ.externalId &&
          record.lesson.externalId === occ.externalId,
      );
      // Moved lesson: same UID, new time or weekday. Match the single lesson
      // of that series; multi-day series still match within their weekday.
      if (!match) {
        const sameDay = existingLessonRecords.filter(
          (record) => record.day === day && matchesLessonUid(record),
        );
        const allDays = existingLessonRecords.filter(matchesLessonUid);
        if (sameDay.length === 1) match = sameDay[0];
        else if (!sameDay.length && allDays.length === 1) match = allDays[0];
      }
      if (match) {
        const changed =
          (match.day || day) !== day ||
          (match.lesson.start || '') !== occ.start ||
          (match.lesson.end || '') !== end ||
          normalize(match.lesson.subject) !== normalize(subject) ||
          normalize(match.lesson.room) !== normalize(room);
        if (changed) {
          duplicate = true;
          willUpdate = true;
          existingId = match.lesson.id;
        }
      }
      if (!duplicate) timetableKeys.add(key);
      items.timetable.push({
        kind: 'timetable',
        uid: `tt-${hashString(`${occ.externalId}|${day}|${occ.start}`)}`,
        externalId: occ.externalId,
        sourceUid: occ.uid || '',
        recurring: Boolean(occ.recurring),
        day,
        start: occ.start,
        end,
        subject,
        room,
        source: ICS_SOURCE,
        sourceLabel: ICS_SOURCE_LABEL,
        duplicate,
        willUpdate,
        existingId,
        duplicateOf: willUpdate ? 'wird aktualisiert' : duplicate ? 'Stunde schon vorhanden' : '',
        label: subject,
        meta: `${day.toUpperCase()} ${occ.start}–${end}${room ? ` · Raum ${room}` : ''}`,
      });
      continue;
    }

    const title = cleanTitle(occ.title);
    const key = existingEventKey({ date: occ.date, start: occ.start || '', title });
    const externalDuplicate = existingEventExternal.has(occ.externalId);
    const note = noteFromOccurrence(occ);
    const endDate = occ.allDay && occ.endDate && occ.endDate > occ.date ? occ.endDate : '';
    const start = occ.allDay ? '' : occ.start || '';
    const end = occ.allDay ? '' : occ.end && occ.end !== '24:00' ? occ.end : occ.end === '24:00' ? '23:59' : '';
    const allDay = Boolean(occ.allDay);
    let duplicate = eventKeys.has(key) || externalDuplicate;
    let willUpdate = false;
    let existingId = '';
    const match = existingEvents.find(
      (entry) =>
        entry &&
        entry.id &&
        entry.source === ICS_SOURCE &&
        ((occ.externalId && entry.externalId === occ.externalId) ||
          matchesMovedOccurrence(entry, occ) ||
          existingEventKey(entry) === key),
    );
    if (match) {
      const changed =
        (match.title || '') !== title ||
        (match.date || '') !== occ.date ||
        (match.endDate || '') !== endDate ||
        (match.start || '') !== start ||
        (match.end || '') !== end ||
        Boolean(match.allDay) !== allDay ||
        (match.note || '') !== note;
      if (changed) {
        duplicate = true;
        willUpdate = true;
        existingId = match.id;
      }
    }
    if (!duplicate) eventKeys.add(key);
    const dateRange = endDate ? `${occ.date} – ${endDate}` : occ.date;
    const eventSubject = matchSubject(hay, subjects)?.name || inferSubjectName(hay, subjects) || '';
    items.events.push({
      kind: 'event',
      uid: `ev-${hashString(`${occ.externalId}|${title}`)}`,
      externalId: occ.externalId,
      sourceUid: occ.uid || '',
      recurring: Boolean(occ.recurring),
      title,
      date: occ.date,
      endDate,
      start,
      end,
      allDay,
      note,
      subjectName: eventSubject,
      source: ICS_SOURCE,
      sourceLabel: ICS_SOURCE_LABEL,
      duplicate,
      willUpdate,
      existingId,
      duplicateOf: willUpdate ? 'wird aktualisiert' : duplicate ? 'Termin schon vorhanden' : '',
      label: title,
      meta: `${dateRange}${occ.allDay ? ' · Ganztägig' : occ.start ? ` · ${occ.start}${occ.end ? `–${occ.end}` : ''}` : ''}`,
    });
  }

  // Keep the preview in calendar order, duplicates after new entries per group.
  const order = (a, b) =>
    Number(a.duplicate) - Number(b.duplicate) ||
    String(a.date || '').localeCompare(String(b.date || '')) ||
    String(a.start || '').localeCompare(String(b.start || ''));
  items.events.sort(order);
  items.exams.sort((a, b) => Number(a.duplicate) - Number(b.duplicate) || a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'de'));
  const dayOrder = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
  items.timetable.sort(
    (a, b) =>
      Number(a.duplicate) - Number(b.duplicate) ||
      (dayOrder[a.day] || 9) - (dayOrder[b.day] || 9) ||
      a.start.localeCompare(b.start),
  );

  const newSubjects = [...newSubjectMap.values()]
    .filter((subject) =>
      items.exams.some(
        (exam) => (!exam.duplicate || exam.willUpdate) && exam.subjectId === subject.id,
      ),
    )
    .map((subject, index) => ({
      ...subject,
      color: SUBJECT_COLORS[index % SUBJECT_COLORS.length],
    }));
  const newSubjectIds = new Set(newSubjects.map((subject) => subject.id));
  for (const exam of items.exams) exam.newSubject = newSubjectIds.has(exam.subjectId);

  const counts = {
    events: {
      new: items.events.filter((item) => !item.duplicate).length,
      duplicate: items.events.filter((item) => item.duplicate).length,
    },
    exams: {
      new: items.exams.filter((item) => !item.duplicate).length,
      duplicate: items.exams.filter((item) => item.duplicate).length,
    },
    timetable: {
      new: items.timetable.filter((item) => !item.duplicate).length,
      duplicate: items.timetable.filter((item) => item.duplicate).length,
    },
    subjectsNew: newSubjects.length,
  };
  const totalNew = counts.events.new + counts.exams.new + counts.timetable.new;

  return {
    ok: true,
    sourceLabel: ICS_SOURCE_LABEL,
    calendarName: calendar.calendarName || '',
    calendarNames: Array.isArray(calendar.calendarNames) ? calendar.calendarNames : [],
    timeZone: calendar.timeZone || '',
    today: todayKey,
    now: timestamp,
    items,
    counts,
    newSubjects,
    skipped,
    totalNew,
    totalUpdates: [...items.events, ...items.exams, ...items.timetable].filter((item) => item.willUpdate).length,
    totalDuplicates: counts.events.duplicate + counts.exams.duplicate + counts.timetable.duplicate,
    truncated: Number(calendar.truncated || 0),
  };
}

function uniqueId(base, used) {
  let id = base;
  let counter = 2;
  while (used.has(id)) {
    id = `${base}-${counter}`;
    counter += 1;
  }
  used.add(id);
  return id;
}

/**
 * Merge the selected preview groups into local state. Pure: returns the
 * top-level changes object and a short summary for the UI.
 */
export function mergeIcsPlan(state, plan, selection = {}, now = '') {
  const input = state && typeof state === 'object' ? state : {};
  const learning = input.learning && typeof input.learning === 'object' ? input.learning : {};
  const existingSubjects = Array.isArray(learning.subjects) ? learning.subjects : [];
  const existingExams = Array.isArray(learning.exams) ? learning.exams : [];
  const existingEvents = Array.isArray(input.events) ? input.events : [];
  const existingTimetable =
    input.timetable && typeof input.timetable === 'object' ? input.timetable : {};
  const timestamp = now || plan?.now || new Date().toISOString();
  const choose = {
    events: selection.events !== false,
    exams: selection.exams !== false,
    timetable: selection.timetable !== false,
  };
  const onlyUids = Array.isArray(selection.uids) ? new Set(selection.uids) : null;
  const isPicked = (item) => !onlyUids || onlyUids.has(item.uid);

  const usedEventIds = new Set(existingEvents.map((entry) => entry?.id).filter(Boolean));
  const usedExamIds = new Set(existingExams.map((entry) => entry?.id).filter(Boolean));
  const usedSubjectIds = new Set(existingSubjects.map((entry) => entry?.id).filter(Boolean));
  const usedTimetableIds = new Set();
  for (const day of Object.keys(existingTimetable)) {
    for (const lesson of Array.isArray(existingTimetable[day]) ? existingTimetable[day] : []) {
      if (lesson?.id) usedTimetableIds.add(lesson.id);
    }
  }

  let unselected = 0;
  let updatedEvents = 0;
  let updatedExams = 0;
  let updatedTimetable = 0;

  const addedEvents = [];
  const updatedEventMap = new Map();
  if (choose.events) {
    for (const item of plan.items.events || []) {
      if (item.duplicate) {
        if (item.willUpdate && item.existingId) {
          if (!isPicked(item)) {
            unselected += 1;
            continue;
          }
          const index = existingEvents.findIndex((entry) => entry?.id === item.existingId);
          if (index >= 0) {
            const previous = existingEvents[index];
            updatedEventMap.set(index, {
              ...previous,
              title: item.title,
              date: item.date,
              endDate: item.allDay ? item.endDate || '' : '',
              start: item.allDay ? '' : item.start || '',
              end: item.allDay ? '' : item.end || '',
              allDay: Boolean(item.allDay),
              note: item.note || '',
              source: item.source || ICS_SOURCE,
              sourceLabel: item.sourceLabel || ICS_SOURCE_LABEL,
              externalId: item.externalId || previous.externalId || '',
              sourceUid: item.sourceUid || previous.sourceUid || '',
              recurring: item.recurring ?? previous.recurring,
              importedAt: timestamp,
              updatedAt: timestamp,
            });
            updatedEvents += 1;
          }
        }
        continue;
      }
      if (!isPicked(item)) {
        unselected += 1;
        continue;
      }
      addedEvents.push({
        id: uniqueId(`ics-${item.uid}`, usedEventIds),
        title: item.title,
        date: item.date,
        endDate: item.allDay ? item.endDate || '' : '',
        start: item.allDay ? '' : item.start || '',
        end: item.allDay ? '' : item.end || '',
        allDay: Boolean(item.allDay),
        note: item.note || '',
        source: item.source || ICS_SOURCE,
        sourceLabel: item.sourceLabel || ICS_SOURCE_LABEL,
        externalId: item.externalId || '',
        sourceUid: item.sourceUid || '',
        recurring: Boolean(item.recurring),
        importedAt: timestamp,
      });
    }
  }
  const nextEvents = existingEvents
    .map((entry, index) => updatedEventMap.get(index) || entry)
    .concat(addedEvents);

  const addedSubjectIds = new Set();
  const addedSubjects = [];
  const addedExams = [];
  const updatedExamMap = new Map();
  const addSubjectForExam = (item) => {
    if (!item.newSubject || usedSubjectIds.has(item.subjectId)) return;
    const source = (plan.newSubjects || []).find((subject) => subject.id === item.subjectId);
    if (!source) return;
    usedSubjectIds.add(source.id);
    addedSubjectIds.add(source.id);
    addedSubjects.push({
      id: source.id,
      name: source.name,
      color: source.color || 'blue',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  };
  if (choose.exams) {
    for (const item of plan.items.exams || []) {
      if (item.duplicate) {
        if (item.willUpdate && item.existingId) {
          if (!isPicked(item)) {
            unselected += 1;
            continue;
          }
          const index = existingExams.findIndex((entry) => entry?.id === item.existingId);
          if (index >= 0) {
            addSubjectForExam(item);
            const previous = existingExams[index];
            updatedExamMap.set(index, {
              ...previous,
              subjectId: item.subjectId || previous.subjectId || '',
              title: item.title,
              date: item.date,
              type: item.type || previous.type || 'klassenarbeit',
              note: item.note || '',
              room: item.room || '',
              source: item.source || ICS_SOURCE,
              sourceLabel: item.sourceLabel || ICS_SOURCE_LABEL,
              externalId: item.externalId || previous.externalId || '',
              sourceUid: item.sourceUid || previous.sourceUid || '',
              recurring: item.recurring ?? previous.recurring,
              updatedAt: timestamp,
            });
            updatedExams += 1;
          }
        }
        continue;
      }
      if (!isPicked(item)) {
        unselected += 1;
        continue;
      }
      addSubjectForExam(item);
      addedExams.push({
        id: uniqueId(`ics-${item.uid}`, usedExamIds),
        subjectId: addedSubjectIds.has(item.subjectId) || existingSubjects.some((s) => s.id === item.subjectId)
          ? item.subjectId
          : '',
        title: item.title,
        date: item.date,
        type: item.type || 'klassenarbeit',
        note: item.note || '',
        room: item.room || '',
        source: item.source || ICS_SOURCE,
        sourceLabel: item.sourceLabel || ICS_SOURCE_LABEL,
        externalId: item.externalId || '',
        sourceUid: item.sourceUid || '',
        recurring: Boolean(item.recurring),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
  }
  const nextExams = existingExams
    .map((entry, index) => updatedExamMap.get(index) || entry)
    .concat(addedExams);

  const workingTimetable = {};
  if (choose.timetable) {
    for (const day of Object.keys(existingTimetable)) {
      workingTimetable[day] = Array.isArray(existingTimetable[day]) ? [...existingTimetable[day]] : [];
    }
  }
  let timetableCount = 0;
  if (choose.timetable) {
    for (const item of plan.items.timetable || []) {
      if (item.needsAnswer) continue;
      if (item.duplicate) {
        if (item.willUpdate && item.existingId) {
          if (!isPicked(item)) {
            unselected += 1;
            continue;
          }
          let foundDay = '';
          let foundIndex = -1;
          for (const day of Object.keys(workingTimetable)) {
            const index = workingTimetable[day].findIndex((lesson) => lesson?.id === item.existingId);
            if (index >= 0) {
              foundDay = day;
              foundIndex = index;
              break;
            }
          }
          if (foundIndex >= 0) {
            const previous = workingTimetable[foundDay][foundIndex];
            const updated = {
              ...previous,
              subject: item.subject,
              room: item.room || '',
              start: item.start,
              end: item.end,
              source: item.source || ICS_SOURCE,
              sourceLabel: item.sourceLabel || ICS_SOURCE_LABEL,
              externalId: item.externalId || previous.externalId || '',
              sourceUid: item.sourceUid || previous.sourceUid || '',
              recurring: item.recurring ?? previous.recurring,
              updatedAt: timestamp,
            };
            if (item.day && item.day !== foundDay) {
              workingTimetable[foundDay] = workingTimetable[foundDay].filter(
                (lesson) => lesson?.id !== item.existingId,
              );
              workingTimetable[item.day] = [
                ...(Array.isArray(workingTimetable[item.day]) ? workingTimetable[item.day] : []),
                updated,
              ];
            } else {
              const targetDay = item.day || foundDay;
              workingTimetable[targetDay] = workingTimetable[targetDay].map((lesson) =>
                lesson?.id === item.existingId ? updated : lesson,
              );
            }
            updatedTimetable += 1;
          }
        }
        continue;
      }
      if (!item.day) continue;
      if (!isPicked(item)) {
        unselected += 1;
        continue;
      }
      const lesson = {
        id: uniqueId(`ics-${item.uid}`, usedTimetableIds),
        subject: item.subject,
        room: item.room || '',
        start: item.start,
        end: item.end,
        source: item.source || ICS_SOURCE,
        sourceLabel: item.sourceLabel || ICS_SOURCE_LABEL,
        externalId: item.externalId || '',
        sourceUid: item.sourceUid || '',
        recurring: Boolean(item.recurring),
        createdAt: timestamp,
      };
      workingTimetable[item.day] = [
        ...(Array.isArray(workingTimetable[item.day]) ? workingTimetable[item.day] : []),
        lesson,
      ];
      timetableCount += 1;
    }
  }

  const changes = {
    events: nextEvents,
    timetable: choose.timetable ? workingTimetable : { ...existingTimetable },
    learning: {
      ...learning,
      subjects: [...existingSubjects, ...addedSubjects],
      exams: nextExams,
    },
  };

  const summary = {
    events: addedEvents.length,
    exams: addedExams.length,
    timetable: timetableCount,
    subjects: addedSubjects.length,
    skippedDuplicates:
      (choose.events
        ? (plan.items.events || []).filter((item) => item.duplicate && !item.willUpdate).length
        : 0) +
      (choose.exams
        ? (plan.items.exams || []).filter((item) => item.duplicate && !item.willUpdate).length
        : 0) +
      (choose.timetable
        ? (plan.items.timetable || []).filter((item) => item.duplicate && !item.willUpdate).length
        : 0),
  };
  const updated = updatedEvents + updatedExams + updatedTimetable;
  if (updated > 0) summary.updated = updated;
  if (unselected > 0) summary.unselected = unselected;

  return { changes, summary };
}

export const ICS_DAY_LABELS = {
  mon: 'Montag',
  tue: 'Dienstag',
  wed: 'Mittwoch',
  thu: 'Donnerstag',
  fri: 'Freitag',
  sat: 'Samstag',
  sun: 'Sonntag',
};
