/**
 * Local WebUntis-style timetable PDF parser (pure, no PDF.js dependency).
 *
 * Input is a list of pages with positioned text items, as returned by
 * pdfTextReader.js from PDF.js. The parser recognises a typical timetable
 * grid (days as columns, periods as rows, one cell per lesson), reads
 * subject, room and time, and marks anything it cannot read with certainty
 * as uncertain. It never invents a subject, room, day or time: the UI asks
 * the student to answer open questions before importing.
 */
export const WEBUNTIS_PDF_SOURCE = 'webuntis-pdf';
export const WEBUNTIS_PDF_SOURCE_LABEL = 'aus WebUntis-Stundenplan importiert';

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_SELECT_OPTIONS = DAY_ORDER;
const DAY_PATTERNS = [
  ['mon', /^(montag|mo\.?)(\s|,|$)/i],
  ['tue', /^(dienstag|di\.?)(\s|,|$)/i],
  ['wed', /^(mittwoch|mi\.?)(\s|,|$)/i],
  ['thu', /^(donnerstag|do\.?)(\s|,|$)/i],
  ['fri', /^(freitag|fr\.?)(\s|,|$)/i],
  ['sat', /^(samstag|sa\.?)(\s|,|$)/i],
  ['sun', /^(sonntag|so\.?)(\s|,|$)/i],
];
const TIME_RANGE_RE = /(\d{1,2}):(\d{2})\s*(?:-|–|—|bis)\s*(\d{1,2}):(\d{2})/i;
const PERIOD_RE = /^(\d{1,2})\.\s*stunde\b/i;
const ROOM_RE = /^(?:raum|r\.?)\s*[:.]?\s*(.*)$/i;
const TEACHER_RE = /^(frau|herr|fr\.|hr\.)\s+\S/i;
const SUBJECT_PLACEHOLDER_RE = /^(vertretung|entfall|frei|offen|unbekannt|pause|mittagspause|\?+)$/i;
const ROOM_PLACEHOLDER_RE = /^(folgt|offen|unbekannt|entfällt|entfaellt|\?+|-|–|—|n\/a|keine angabe)$/i;
const DAY_LABELS = {
  mon: 'Montag',
  tue: 'Dienstag',
  wed: 'Mittwoch',
  thu: 'Donnerstag',
  fri: 'Freitag',
  sat: 'Samstag',
  sun: 'Sonntag',
};
const MAX_ROWS = 250;
const MAX_PAGES = 10;

function fail(code, message) {
  return { ok: false, code, message };
}

function clean(value) {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function clock(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!match) return '';
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function minutes(value) {
  const [hours, mins] = value.split(':').map(Number);
  return hours * 60 + mins;
}

function dayFromText(text) {
  const value = clean(text);
  for (const [day, pattern] of DAY_PATTERNS) {
    if (pattern.test(value)) return day;
  }
  return '';
}

function lineItems(items, tolerance = 3) {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const item of sorted) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - item.y) <= tolerance) {
      last.items.push(item);
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }
  return lines.map((line) => {
    const parts = line.items.sort((a, b) => a.x - b.x);
    return {
      y: parts.reduce((sum, item) => sum + item.y, 0) / parts.length,
      x: Math.min(...parts.map((item) => item.x)),
      right: Math.max(...parts.map((item) => item.x + (item.width || 0))),
      text: clean(parts.map((item) => item.text).join(' ')),
      parts,
    };
  });
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function hash(value) {
  let result = 2166136261;
  const text = String(value);
  for (let index = 0; index < text.length; index += 1) {
    result ^= text.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(36);
}

function parsePage(page, pageIndex) {
  const rawItems = Array.isArray(page?.items) ? page.items : [];
  const items = [];
  for (const raw of rawItems) {
    const text = clean(raw?.text ?? raw?.str ?? '');
    if (!text) continue;
    const x = Number(raw?.x);
    const y = Number(raw?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    items.push({
      text,
      x,
      y,
      width: Number.isFinite(Number(raw?.width)) ? Number(raw.width) : text.length * 4.5,
    });
  }
  const pageWidth = Number(page?.width) || 842;
  const pageHeight = Number(page?.height) || 595;
  if (items.length < 3) {
    return {
      rows: [],
      text: items.map((item) => item.text).join('\n'),
      skipped: 0,
      recognised: false,
      testFile: /TESTDATEI/i.test(items.map((item) => item.text).join('\n')),
      title: '',
    };
  }
  const lines = lineItems(items);
  const allText = lines.map((line) => line.text).join('\n');
  const testFile = /TESTDATEI/i.test(allText);
  const titleLine = lines.find((line) => /stundenplan/i.test(line.text) && !/testdatei/i.test(line.text));
  const title = titleLine ? titleLine.text.slice(0, 140) : '';

  // Day columns: each weekday header item in the upper half anchors one column.
  // Several headers often share one baseline, so inspect the text items
  // instead of whole lines.
  const headerCandidates = [];
  for (const line of lines) {
    if (line.y < pageHeight * 0.42) continue;
    for (const part of line.parts) {
      const day = dayFromText(part.text);
      if (!day) continue;
      headerCandidates.push({ day, x: part.x, y: line.y, text: part.text, part });
    }
  }
  // Keep one header per day (nearest to the top if repeated).
  const headerByDay = new Map();
  for (const entry of headerCandidates.sort((a, b) => b.y - a.y)) {
    if (!headerByDay.has(entry.day)) headerByDay.set(entry.day, entry);
  }
  const headers = [...headerByDay.values()].sort((a, b) => a.x - b.x);
  if (!headers.length) return { rows: [], text: allText, skipped: 0, recognised: false, testFile, title };

  const firstHeaderX = Math.min(...headers.map((entry) => entry.x));
  const headerGaps = headers.slice(1).map((entry, index) => entry.x - headers[index].x).filter((gap) => gap > 20);
  const columnGap = median(headerGaps) || Math.max(70, (pageWidth - firstHeaderX - 20) / Math.max(1, headers.length));
  const lastHeaderX = Math.max(...headers.map((entry) => entry.x));
  const leftLimit = firstHeaderX - Math.min(36, columnGap * 0.4);

  // Period labels + time ranges in the left column.
  const leftItems = items.filter((item) => item.x < leftLimit);
  const periodItems = leftItems
    .map((item) => {
      const match = PERIOD_RE.exec(item.text);
      return match ? { period: Number(match[1]), x: item.x, y: item.y } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.y - a.y);
  const timeRows = [];
  const seenPeriods = new Set();
  for (const periodItem of periodItems) {
    if (seenPeriods.has(periodItem.period)) continue;
    const nearby = leftItems
      .filter((item) => Math.abs(item.y - periodItem.y) <= 18)
      .map((item) => ({ item, match: TIME_RANGE_RE.exec(item.text) }))
      .filter((entry) => entry.match);
    const range = nearby[0]?.match;
    const start = range ? clock(`${range[1]}:${range[2]}`) : '';
    const end = range ? clock(`${range[3]}:${range[4]}`) : '';
    const anchorY = nearby.length
      ? nearby.reduce((sum, entry) => sum + entry.item.y, 0) / nearby.length
      : periodItem.y - 8;
    const centerY = (periodItem.y + anchorY) / 2;
    seenPeriods.add(periodItem.period);
    timeRows.push({
      period: periodItem.period,
      start,
      end,
      y: centerY,
      uncertain: !start || !end || minutes(end) <= minutes(start) ? ['start', 'end'] : [],
    });
  }
  timeRows.sort((a, b) => b.y - a.y);
  if (!timeRows.length) {
    return { rows: [], text: allText, skipped: 0, recognised: false, testFile, title };
  }

  // Row boundaries: cells are grouped by nearest row centre within the row band.
  const rowGaps = timeRows.slice(1).map((row, index) => timeRows[index].y - row.y).filter((gap) => gap > 10);
  const rowGap = median(rowGaps) || 68;
  const rowBands = timeRows.map((row, index) => {
    const above = index > 0 ? (timeRows[index - 1].y + row.y) / 2 : row.y + rowGap * 0.55;
    const below = index < timeRows.length - 1 ? (row.y + timeRows[index + 1].y) / 2 : row.y - rowGap * 0.55;
    return { ...row, upper: above, lower: below };
  });
  const colIndexFor = (x) => {
    let best = -1;
    let bestDistance = Infinity;
    headers.forEach((header, index) => {
      const distance = Math.abs(x - header.x);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    const tolerance = Math.max(18, columnGap * 0.58);
    return bestDistance <= tolerance ? best : -1;
  };
  const rowIndexFor = (y) => {
    for (let index = 0; index < rowBands.length; index += 1) {
      if (y <= rowBands[index].upper && y >= rowBands[index].lower) return index;
    }
    return -1;
  };

  // Assign every page item right of the time column to a (row, day column) cell.
  // The weekday header items themselves are never lesson content. Text inside
  // the grid that cannot be assigned to a cell is counted and reported instead
  // of being dropped silently.
  const headerItems = new Set(headers.map((entry) => entry.part));
  const gridTop = rowBands.length ? rowBands[0].upper : 0;
  const gridBottom = rowBands.length ? rowBands[rowBands.length - 1].lower : 0;
  const cells = new Map();
  const rows = [];
  let skipped = 0;
  for (const item of items) {
    if (item.x < leftLimit || headerItems.has(item)) continue;
    const col = colIndexFor(item.x);
    const row = rowIndexFor(item.y);
    if (col < 0 || row < 0) {
      if (item.y <= gridTop && item.y >= gridBottom) skipped += 1;
      continue;
    }
    const key = `${row}:${col}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  }
  for (const [key, cellItems] of cells.entries()) {
    const [rowIndex, colIndex] = key.split(':').map(Number);
    const row = rowBands[rowIndex];
    const header = headers[colIndex];
    if (!row || !header) continue;
    const cellLines = lineItems(cellItems, 2.5)
      .sort((a, b) => b.y - a.y)
      .map((line) => line.text)
      .filter(Boolean);
    if (!cellLines.length) continue;
    let subject = '';
    let rawSubject = '';
    let room = '';
    let rawRoom = '';
    let teacher = '';
    const teacherIndex = cellLines.findIndex((line) => TEACHER_RE.test(line));
    const contentLines = cellLines.filter((line, index) => index !== teacherIndex);
    if (teacherIndex >= 0) teacher = cellLines[teacherIndex];
    rawSubject = contentLines[0] || '';
    const uncertain = [...row.uncertain];
    if (!rawSubject || SUBJECT_PLACEHOLDER_RE.test(rawSubject) || rawSubject.includes('?')) {
      uncertain.push('subject');
    } else {
      subject = rawSubject.slice(0, 60);
    }
    // Room line: explicit "Raum ..." wins; otherwise a short second line that
    // is not a teacher and not a placeholder is treated as a room candidate.
    const roomLine = contentLines.slice(1).find((line) => ROOM_RE.test(line));
    if (roomLine) {
      rawRoom = clean(ROOM_RE.exec(roomLine)?.[1] || '');
    } else {
      const candidate = contentLines.slice(1).find((line) => !ROOM_RE.test(line));
      if (candidate && candidate.length <= 28) rawRoom = candidate;
    }
    if (rawRoom) rawRoom = rawRoom.replace(/^[:.\s]+/, '').trim().slice(0, 40);
    if (!rawRoom || ROOM_PLACEHOLDER_RE.test(rawRoom) || rawRoom.includes('?')) {
      uncertain.push('room');
    } else {
      room = rawRoom;
    }
    if (!subject && !rawSubject && !rawRoom) {
      skipped += 1;
      continue;
    }
    if (rows.length >= MAX_ROWS) {
      skipped += 1;
      continue;
    }
    const rowKey = `p${pageIndex + 1}-r${rowIndex + 1}-c${colIndex + 1}`;
    rows.push({
      uid: `${rowKey}-${hash(`${header.day}|${row.start}|${rawSubject}|${rawRoom}`)}`,
      day: header.day,
      dayLabel: DAY_LABELS[header.day] || header.day,
      start: row.start,
      end: row.end,
      period: row.period,
      subject,
      rawSubject,
      room,
      rawRoom,
      teacher,
      uncertain: [...new Set(uncertain)],
      sourceText: cellLines.join(' | '),
    });
  }
  return {
    rows,
    text: allText,
    skipped,
    recognised: rows.length > 0,
    testFile,
    title,
  };
}

/**
 * Parse positioned PDF pages into timetable rows.
 * Returns { ok, testFile, title, rows, skipped, warnings, message }.
 */
export function parseWebUntisTimetable(pages, { maxPages = MAX_PAGES } = {}) {
  try {
    if (!Array.isArray(pages) || !pages.length) {
      return fail('empty-pdf', 'Das PDF enthält keine lesbaren Seiten.');
    }
    const bounded = pages.slice(0, Math.min(Math.max(1, maxPages), MAX_PAGES));
    let allRows = [];
    let skipped = 0;
    let testFile = false;
    let title = '';
    let anyText = false;
    let skippedPages = 0;
    for (let index = 0; index < bounded.length; index += 1) {
      const result = parsePage(bounded[index], index);
      if (result.testFile) testFile = true;
      if (!title && result.title) title = result.title;
      if (result.text) anyText = true;
      if (!result.recognised) skippedPages += 1;
      allRows = allRows.concat(result.rows);
      skipped += result.skipped || 0;
    }
    if (!allRows.length) {
      if (!anyText) {
        return fail(
          'no-text',
          'Im PDF steht kein lesbarer Text. Bitte wähle den Stundenplan direkt aus WebUntis als PDF oder trage die Stunden von Hand ein.',
        );
      }
      return fail(
        'not-timetable',
        'Das PDF sieht nicht wie ein WebUntis-Stundenplan aus. Erkannt werden Tage als Spalten und Stunden als Zeilen. Bitte wähle den Stundenplan-Export.',
      );
    }
    const rows = allRows.slice(0, MAX_ROWS);
    const warnings = rows.reduce((sum, row) => sum + row.uncertain.length, 0);
    return {
      ok: true,
      testFile,
      title,
      rows,
      skipped: skipped + Math.max(0, allRows.length - rows.length),
      warnings,
      skippedPages,
      message: '',
    };
  } catch {
    return fail(
      'broken-pdf',
      'Das PDF konnte nicht gelesen werden. Bitte exportiere den Stundenplan erneut oder trage die Stunden von Hand ein.',
    );
  }
}

/**
 * Build an import plan (same shape as planIcsImport) for PDF timetable rows.
 * Rows with open questions are kept for the preview but excluded from the
 * selectable entries. The caller re-runs this after each answer.
 */
export function planPdfTimetable(parsed, { state = {}, today = '' } = {}) {
  if (!parsed?.ok || !Array.isArray(parsed.rows)) {
    return { ok: false, message: parsed?.message || 'Das PDF konnte nicht gelesen werden.' };
  }
  const timetable = state?.timetable && typeof state.timetable === 'object' ? state.timetable : {};
  const existing = [];
  for (const day of Object.keys(timetable)) {
    const lessons = Array.isArray(timetable[day]) ? timetable[day] : [];
    for (const lesson of lessons) {
      if (!lesson || typeof lesson !== 'object') continue;
      if (lesson.source === WEBUNTIS_PDF_SOURCE && lesson.externalId) existing.push({ day, lesson });
    }
  }
  const existingKeys = new Map();
  for (const day of Object.keys(timetable)) {
    for (const lesson of Array.isArray(timetable[day]) ? timetable[day] : []) {
      if (!lesson || typeof lesson !== 'object') continue;
      const key = `${day}|${lesson.start || ''}|${lesson.end || ''}|${clean(lesson.subject).toLowerCase()}|${clean(lesson.room).toLowerCase()}`;
      if (!existingKeys.has(key)) existingKeys.set(key, lesson);
    }
  }

  const items = [];
  const seenKeys = new Set();
  for (const row of parsed.rows) {
    const uncertain = Array.isArray(row.uncertain) ? row.uncertain : [];
    const day = DAY_ORDER.includes(row.day) ? row.day : '';
    const start = clock(row.start);
    const end = clock(row.end);
    const subject = clean(row.subject).slice(0, 60);
    const room = clean(row.room).slice(0, 40);
    const missing = [];
    if (!day) missing.push('day');
    if (!start || !end || minutes(end) <= minutes(start)) missing.push('start', 'end');
    if (!subject || uncertain.includes('subject')) missing.push('subject');
    if (uncertain.includes('room')) missing.push('room');
    if (uncertain.includes('start') || uncertain.includes('end')) missing.push('time');
    const uniqueMissing = [...new Set(missing)];
    const needsAnswer = uniqueMissing.length > 0;
    const externalId = `webuntis-pdf:${row.uid}`;
    const item = {
      kind: 'timetable',
      uid: row.uid,
      externalId,
      day,
      start,
      end,
      subject: subject || clean(row.rawSubject),
      room,
      rawSubject: row.rawSubject || '',
      rawRoom: row.rawRoom || '',
      teacher: row.teacher || '',
      period: row.period || null,
      uncertain,
      needsAnswer,
      missing: uniqueMissing,
      duplicate: false,
      willUpdate: false,
      existingId: '',
      source: WEBUNTIS_PDF_SOURCE,
      sourceLabel: WEBUNTIS_PDF_SOURCE_LABEL,
      label: subject || clean(row.rawSubject) || 'Offene Stelle',
      meta: `${DAY_LABELS[day] || day || 'Tag offen'} · ${start || '?'}–${end || '?'}${
        room ? ` · Raum ${room}` : ' · ohne Raum'
      }`,
    };
    if (needsAnswer) {
      items.push(item);
      continue;
    }
    const key = `${day}|${start}|${end}|${subject.toLowerCase()}|${room.toLowerCase()}`;
    const prior = existing.find((entry) => entry.lesson.externalId === externalId);
    if (prior) {
      const changed =
        prior.day !== day ||
        prior.lesson.start !== start ||
        prior.lesson.end !== end ||
        clean(prior.lesson.subject).toLowerCase() !== subject.toLowerCase() ||
        clean(prior.lesson.room).toLowerCase() !== room.toLowerCase();
      if (changed) {
        item.duplicate = true;
        item.willUpdate = true;
        item.existingId = prior.lesson.id;
        item.duplicateOf = 'wird aktualisiert';
      } else {
        item.duplicate = true;
        item.duplicateOf = 'Stunde schon vorhanden';
      }
    } else if (existingKeys.has(key) || seenKeys.has(key)) {
      item.duplicate = true;
      item.duplicateOf = 'Stunde schon vorhanden';
    } else {
      seenKeys.add(key);
    }
    items.push(item);
  }
  const dayOrder = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
  items.sort(
    (a, b) =>
      Number(a.needsAnswer) - Number(b.needsAnswer) ||
      Number(a.duplicate) - Number(b.duplicate) ||
      (dayOrder[a.day] || 9) - (dayOrder[b.day] || 9) ||
      String(a.start).localeCompare(String(b.start)),
  );
  const selectable = items.filter((item) => !item.needsAnswer);
  const counts = {
    events: { new: 0, duplicate: 0 },
    exams: { new: 0, duplicate: 0 },
    timetable: {
      new: selectable.filter((item) => !item.duplicate).length,
      duplicate: selectable.filter((item) => item.duplicate).length,
    },
    subjectsNew: 0,
  };
  const totalNew = counts.timetable.new;
  const totalUpdates = selectable.filter((item) => item.willUpdate).length;
  const questionsRemaining = items.filter((item) => item.needsAnswer).length;
  return {
    ok: true,
    kind: 'pdf',
    source: WEBUNTIS_PDF_SOURCE,
    sourceLabel: WEBUNTIS_PDF_SOURCE_LABEL,
    testFile: Boolean(parsed.testFile),
    title: parsed.title || '',
    today,
    items: { events: [], exams: [], timetable: items },
    counts,
    newSubjects: [],
    skipped: parsed.skipped || 0,
    totalNew,
    totalUpdates,
    totalDuplicates: counts.timetable.duplicate,
    questionsRemaining,
    selectableCount: selectable.length,
  };
}

export const PDF_DAY_OPTIONS = DAY_SELECT_OPTIONS.map((value) => ({ value, label: DAY_LABELS[value] }));
export const PDF_DAY_LABELS = DAY_LABELS;
