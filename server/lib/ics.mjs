/**
 * Small, dependency-free ICS (iCalendar) reader for the local Tagesklar server.
 * It reads VEVENTs, expands simple RRULE recurrences inside a date window and
 * returns plain event objects that the app merges into its own store.
 *
 * Time zones: UTC times (ending in Z) are converted to the local time of this
 * PC. Times with TZID or floating times are used as local wall-clock times,
 * which is correct when the PC is in the same time zone as the calendar.
 */

const DAY_MS = 86400000;

const pad2 = (value) => String(value).padStart(2, '0');

function localDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function keyToDate(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function addDaysKey(key, amount) {
  const date = keyToDate(key);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}

function hashString(text) {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

export function unfoldIcs(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '');
}

function splitProperty(line) {
  let inQuotes = false;
  let colon = -1;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') inQuotes = !inQuotes;
    else if (char === ':' && !inQuotes) {
      colon = index;
      break;
    }
  }
  if (colon < 0) return null;

  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const parts = [];
  let current = '';
  inQuotes = false;
  for (const char of head) {
    if (char === '"') inQuotes = !inQuotes;
    else if (char === ';' && !inQuotes) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  parts.push(current);

  const name = (parts.shift() || '').toUpperCase();
  const params = {};
  for (const part of parts) {
    const index = part.indexOf('=');
    if (index > 0) {
      params[part.slice(0, index).toUpperCase()] = part
        .slice(index + 1)
        .replace(/^"|"$/g, '');
    }
  }
  return { name, params, value };
}

function unescapeText(value) {
  return String(value || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

/** Parses an ICS date or date-time. Returns local wall-clock date and time. */
function parseIcsDateTime(value, params = {}) {
  const raw = String(value || '').trim();
  if (!raw) return null;

  if (params.VALUE === 'DATE' || /^\d{8}$/.test(raw)) {
    const match = raw.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!match) return null;
    return { allDay: true, date: `${match[1]}-${match[2]}-${match[3]}`, time: '00:00' };
  }

  const match = raw.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (!match) return null;
  const [, year, month, day, hour, minute, , utc] = match;

  if (utc) {
    const date = new Date(Date.UTC(+year, +month - 1, +day, +hour, +minute));
    return {
      allDay: false,
      date: localDateKey(date),
      time: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`,
    };
  }

  return { allDay: false, date: `${year}-${month}-${day}`, time: `${hour}:${minute}` };
}

function parseDurationMinutes(value) {
  const match = String(value || '')
    .trim()
    .match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return null;
  const [, weeks, days, hours, minutes, seconds] = match;
  return (
    (Number(weeks) || 0) * 7 * 24 * 60 +
    (Number(days) || 0) * 24 * 60 +
    (Number(hours) || 0) * 60 +
    (Number(minutes) || 0) +
    Math.round((Number(seconds) || 0) / 60)
  );
}

function addMinutesToTime(time, minutes) {
  const [hours, mins] = String(time).split(':').map(Number);
  const total = ((hours * 60 + mins + minutes) % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

function parseRRule(value) {
  const rule = {};
  for (const part of String(value || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0) rule[part.slice(0, index).toUpperCase()] = part.slice(index + 1).toUpperCase();
  }
  return rule;
}

const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const weekdayIndex = (date) => date.getDay();

function collectExDates(values) {
  const keys = new Set();
  for (const { value, params } of values) {
    for (const piece of String(value || '').split(',')) {
      const parsed = parseIcsDateTime(piece, params);
      if (parsed) keys.add(parsed.date);
    }
  }
  return keys;
}

function toIcsRuleDate(value) {
  // UNTIL is either a DATE or a UTC/floating date-time; only its date matters here.
  const raw = String(value || '').trim();
  const match = raw.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!match) return null;
  if (/Z$/i.test(raw)) {
    const dt = new Date(
      Date.UTC(+match[1], +match[2] - 1, +match[3], +(raw.slice(9, 11) || 0), +(raw.slice(11, 13) || 0)),
    );
    return localDateKey(dt);
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Expands one recurring master event into occurrence date keys inside the
 * window. Supports DAILY, WEEKLY (with BYDAY), MONTHLY (BYMONTHDAY or the
 * start day), YEARLY, INTERVAL, COUNT, UNTIL. Other rules produce no extra
 * occurrences (the first date is still included by the caller).
 */
function expandRecurrence(startKey, rule, windowStart, windowEnd, excluded, addOccurrence) {
  const freq = rule.FREQ;
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return;
  const interval = Math.max(1, Number.parseInt(rule.INTERVAL || '1', 10) || 1);
  const count = rule.COUNT ? Number.parseInt(rule.COUNT, 10) : null;
  const untilKey = rule.UNTIL ? toIcsRuleDate(rule.UNTIL) : null;
  const limitKey = untilKey && untilKey < windowEnd ? untilKey : windowEnd;
  const maxInstances = count || 400;
  const byDay = rule.BYDAY
    ? rule.BYDAY.split(',')
        .map((code) => code.replace(/^[+-]?\d+/, ''))
        .filter((code) => WEEKDAY_CODES.includes(code))
        .sort((a, b) => ((WEEKDAY_CODES.indexOf(a) + 6) % 7) - ((WEEKDAY_CODES.indexOf(b) + 6) % 7))
    : null;
  const byMonthDay = rule.BYMONTHDAY
    ? rule.BYMONTHDAY.split(',')
        .map((value) => Number.parseInt(value, 10))
        .filter((value) => value >= 1 && value <= 31)
    : null;

  let emitted = 0;
  let guard = 0;

  if (freq === 'WEEKLY' && byDay) {
    const startDate = keyToDate(startKey);
    const mondayOffset = (startDate.getDay() + 6) % 7;
    let weekStart = addDaysKey(startKey, -mondayOffset);
    while (guard < 600) {
      guard += 1;
      if (weekStart > limitKey) break;
      for (const code of byDay) {
        const offset = (WEEKDAY_CODES.indexOf(code) + 6) % 7;
        const candidate = addDaysKey(weekStart, offset);
        if (candidate < startKey) continue;
        if (candidate > limitKey) continue;
        emitted += 1;
        if (count && emitted > count) return;
        if (candidate >= windowStart && !excluded.has(candidate)) addOccurrence(candidate);
        if (emitted >= maxInstances) return;
      }
      weekStart = addDaysKey(weekStart, 7 * interval);
    }
    return;
  }

  // Jump close to the window start for rules without a COUNT limit.
  const startDate = keyToDate(startKey);
  const cursor = new Date(startDate);
  if (!count) {
    const daysAhead = Math.max(0, Math.floor((keyToDate(windowStart) - startDate) / DAY_MS));
    if (freq === 'DAILY') cursor.setDate(cursor.getDate() + Math.floor(daysAhead / interval) * interval);
    if (freq === 'WEEKLY') cursor.setDate(cursor.getDate() + Math.floor(daysAhead / (7 * interval)) * 7 * interval);
    if (freq === 'MONTHLY') {
      const months = Math.max(0, Math.floor(daysAhead / 30) - 1);
      cursor.setMonth(cursor.getMonth() + Math.floor(months / interval) * interval);
    }
    if (freq === 'YEARLY') {
      const years = Math.max(0, Math.floor(daysAhead / 365) - 1);
      cursor.setFullYear(cursor.getFullYear() + Math.floor(years / interval) * interval);
    }
  }

  while (guard < 4000) {
    guard += 1;
    const candidateKey = localDateKey(cursor);
    let matches = true;
    if (freq === 'MONTHLY' && byMonthDay) {
      matches = byMonthDay.includes(cursor.getDate());
    } else if (freq === 'YEARLY') {
      matches =
        cursor.getMonth() === startDate.getMonth() && cursor.getDate() === startDate.getDate();
    }

    if (matches && candidateKey >= startKey) {
      if (candidateKey > limitKey) break;
      emitted += 1;
      if (count && emitted > count) break;
      if (candidateKey >= windowStart && !excluded.has(candidateKey)) addOccurrence(candidateKey);
      if (emitted >= maxInstances) break;
    } else if (candidateKey > limitKey) {
      break;
    }

    if (freq === 'DAILY') {
      cursor.setDate(cursor.getDate() + interval);
    } else if (freq === 'WEEKLY') {
      cursor.setDate(cursor.getDate() + 7 * interval);
    } else if (freq === 'MONTHLY') {
      const day = cursor.getDate();
      cursor.setDate(1);
      cursor.setMonth(cursor.getMonth() + interval);
      const lastDay = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
      cursor.setDate(Math.min(day, lastDay));
    } else if (freq === 'YEARLY') {
      cursor.setFullYear(cursor.getFullYear() + interval);
    }
  }
}

function readVevents(text) {
  const lines = unfoldIcs(text).split('\n');
  const rawEvents = [];
  let inEvent = false;
  let depth = 0;
  let current = null;
  let order = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^BEGIN:VEVENT$/i.test(trimmed)) {
      inEvent = true;
      depth = 1;
      current = { order: order++, props: [] };
      continue;
    }
    if (!inEvent) continue;
    if (/^BEGIN:/i.test(trimmed)) {
      depth += 1;
      continue;
    }
    if (/^END:/i.test(trimmed)) {
      depth -= 1;
      if (depth <= 0 || /^END:VEVENT$/i.test(trimmed)) {
        if (current) rawEvents.push(current);
        inEvent = false;
        current = null;
      }
      continue;
    }
    const property = splitProperty(line);
    if (property && current) current.props.push(property);
  }
  return rawEvents;
}

function describeEvent(raw) {
  const event = {
    uid: '',
    summary: '',
    location: '',
    description: '',
    start: null,
    endRaw: null,
    duration: null,
    rrule: null,
    exdates: [],
    recurrenceId: null,
  };

  for (const { name, params, value } of raw.props) {
    if (name === 'UID') event.uid = value.trim();
    else if (name === 'SUMMARY') event.summary = unescapeText(value).trim();
    else if (name === 'LOCATION') event.location = unescapeText(value).replace(/\s+/g, ' ').trim();
    else if (name === 'DESCRIPTION') event.description = unescapeText(value).replace(/\s+/g, ' ').trim();
    else if (name === 'DTSTART') event.start = parseIcsDateTime(value, params);
    else if (name === 'DTEND') event.endRaw = parseIcsDateTime(value, params);
    else if (name === 'DURATION') event.duration = parseDurationMinutes(value);
    else if (name === 'RRULE') event.rrule = parseRRule(value);
    else if (name === 'EXDATE') event.exdates.push({ value, params });
    else if (name === 'RECURRENCE-ID') event.recurrenceId = parseIcsDateTime(value, params);
  }
  return event;
}

function endTimeFor(event) {
  if (!event.start || event.start.allDay) return '';
  let end = '';
  if (event.endRaw && !event.endRaw.allDay) {
    if (event.endRaw.date === event.start.date) end = event.endRaw.time;
    else {
      const nextDay = addDaysKey(event.start.date, 1);
      end = event.endRaw.date === nextDay ? '24:00' : event.endRaw.time;
    }
  } else if (typeof event.duration === 'number' && event.duration > 0) {
    end = addMinutesToTime(event.start.time, event.duration);
  }
  if (end === '24:00') end = '23:59';
  return end;
}

/** Additional whole days an all-day event covers (DTEND is exclusive in ICS). */
function allDaySpanDays(event) {
  if (!event.start || !event.start.allDay) return 0;
  let exclusiveEnd = '';
  if (event.endRaw && event.endRaw.allDay) exclusiveEnd = event.endRaw.date;
  else if (typeof event.duration === 'number' && event.duration > 0) {
    exclusiveEnd = addDaysKey(event.start.date, Math.max(1, Math.round(event.duration / 1440)));
  }
  if (!exclusiveEnd || exclusiveEnd <= event.start.date) return 0;
  const days = Math.round((keyToDate(exclusiveEnd) - keyToDate(event.start.date)) / DAY_MS);
  return Math.max(0, days - 1);
}

function buildEvent(base, date, startTime, { allDay, externalId, calendarId, spanDays = 0 }) {
  const noteParts = [];
  if (base.location) noteParts.push(base.location);
  if (base.description) noteParts.push(base.description);
  const note = noteParts.join(' · ').slice(0, 300);
  return {
    externalId,
    title: (base.summary || '(Kein Titel)').slice(0, 140),
    date,
    ...(allDay && spanDays > 0 ? { endDate: addDaysKey(date, spanDays) } : {}),
    start: allDay ? '00:00' : startTime,
    end: allDay ? '' : base.end || '',
    allDay,
    note,
    calendarId,
  };
}

/**
 * Parses ICS text into events inside [startKey, endKey] (YYYY-MM-DD, local).
 * Recurring events are expanded; overridden instances (RECURRENCE-ID) win.
 */
export function parseIcsEvents(text, { startKey, endKey, calendarId = 'calendar-main' } = {}) {
  const source = String(text || '');
  if (!/BEGIN:VCALENDAR/i.test(source)) {
    throw new Error('ICS_NOT_CALENDAR');
  }
  const rawEvents = readVevents(source).map(describeEvent);
  const overrides = new Map();
  for (const event of rawEvents) {
    if (event.recurrenceId && event.uid) {
      overrides.set(`${event.uid}|${event.recurrenceId.date}`, event);
    }
  }

  const result = [];
  for (const event of rawEvents) {
    if (!event.start) continue;
    const uid = event.uid || `fallback-${hashString(`${event.summary}|${event.start.date}|${event.start.time}`)}`;
    const allDay = Boolean(event.start.allDay);
    const end = endTimeFor(event);
    const spanDays = allDaySpanDays(event);

    if (event.recurrenceId) {
      // Standalone override of a single occurrence.
      const date = event.start.date;
      if (date < startKey || date > endKey) continue;
      result.push(
        buildEvent(
          { ...event, end },
          date,
          event.start.time,
          { allDay, externalId: `ics:${uid}:${event.recurrenceId.date}`, calendarId, spanDays },
        ),
      );
      continue;
    }

    const excluded = collectExDates(event.exdates);
    for (const [key, override] of overrides) {
      if (key.startsWith(`${uid}|`)) excluded.add(key.slice(uid.length + 1));
    }

    const base = { ...event, end };
    const occurrences = [];
    if (event.rrule) {
      expandRecurrence(event.start.date, event.rrule, startKey, endKey, excluded, (date) =>
        occurrences.push(date),
      );
    } else if (
      !excluded.has(event.start.date) &&
      event.start.date >= startKey &&
      event.start.date <= endKey
    ) {
      occurrences.push(event.start.date);
    }

    for (const date of [...new Set(occurrences)].sort()) {
      result.push(
        buildEvent(base, date, event.start.time, {
          allDay,
          externalId: `ics:${uid}:${date}`,
          calendarId,
          spanDays,
        }),
      );
    }
  }

  result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.allDay) - Number(a.allDay) ||
      a.start.localeCompare(b.start) ||
      a.title.localeCompare(b.title, 'de'),
  );
  return result;
}
