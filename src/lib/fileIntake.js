/**
 * File intake helpers for the public Dayclear app.
 *
 * Pure logic (no DOM, no libraries) shared by the photo dialogs, the public
 * material dialog and the Node tests:
 * - accept JPG, PNG, WebP, HEIC/HEIF photos and PDF files,
 * - validate batches (number of files, size, type) with calm German sentences,
 * - plan PDF page renders and combine results from several pages/files,
 * - calculate action costs for a batch before anything is sent.
 */
import { MAX_IMAGE_DIMENSION } from './media.js';

export const INTAKE_PHOTO_MAX_BYTES = 25 * 1024 * 1024;
export const INTAKE_PDF_MAX_BYTES = 25 * 1024 * 1024;
export const MAX_PUBLIC_FILES = 6;
export const MAX_PDF_PAGES = 10;

export const INTAKE_HEIC_MIMES = Object.freeze(['image/heic', 'image/heif']);
export const INTAKE_PHOTO_MIMES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

/** Photos only: gallery and camera input (iPhone HEIC included). */
export const PUBLIC_PHOTO_ACCEPT =
  'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
/** Photos and PDF: the main picker accepts both, also for drag and drop. */
export const PUBLIC_FILE_ACCEPT = `${PUBLIC_PHOTO_ACCEPT},application/pdf,.pdf`;

export const PDF_PASSWORD_MESSAGE =
  'Das PDF ist mit einem Passwort geschützt. Bitte öffne es ohne Passwortschutz oder wähle eine andere Datei.';
export const PDF_BROKEN_MESSAGE =
  'Das PDF konnte nicht geöffnet werden. Die Datei ist beschädigt oder kein gültiges PDF. Bitte wähle eine andere Datei.';
export const PDF_LOAD_MESSAGE =
  'Die PDF-Funktion konnte nicht geladen werden. Bitte prüfe deine Internetverbindung und versuche es noch einmal.';
export const HEIC_BROKEN_MESSAGE =
  'Das HEIC-Foto konnte nicht umgewandelt werden. Die Datei ist beschädigt oder wird nicht unterstützt. Bitte wähle ein anderes Foto oder einen Screenshot.';
export const IMAGE_BROKEN_MESSAGE =
  'Das Bild konnte nicht gelesen werden. Die Datei ist beschädigt oder kein gültiges Bild. Bitte wähle ein anderes Foto.';

export function pdfPageFailedMessage(page) {
  const number = Number(page) || 0;
  return `Seite ${number || '?'} des PDFs konnte nicht als Bild gelesen werden. Bitte wähle eine andere Datei oder mach ein Foto von der Seite.`;
}

export function pdfTooManyPagesMessage(count) {
  const pages = Number(count) || 0;
  return `Das PDF hat zu viele Seiten (${pages}). Erlaubt sind höchstens ${MAX_PDF_PAGES} Seiten pro PDF. Bitte wähle ein PDF mit weniger Seiten oder mach Fotos von den Seiten.`;
}

function fileExtension(name) {
  return /\.([a-z0-9]{1,6})$/i.exec(String(name || ''))?.[1]?.toLowerCase() || '';
}

function normalizeType(type) {
  const raw = String(type || '')
    .trim()
    .toLowerCase();
  if (raw === 'image/jpg') return 'image/jpeg';
  if (raw === 'image/heic-sequence') return 'image/heic';
  if (raw === 'image/heif-sequence') return 'image/heif';
  return raw;
}

const GENERIC_TYPES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);
const EXT_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
};

/**
 * Classifies and checks one picked file before anything is decoded.
 * Returns { ok: true, kind: 'photo'|'pdf', mime, heic, pdf, name, size }
 * or { ok: false, error }.
 */
export function classifyIntakeFile(file) {
  if (!file || typeof file !== 'object') {
    return { ok: false, error: 'Bitte wähle zuerst eine Datei aus.' };
  }
  const rawType = normalizeType(file.type);
  const name = String(file.name || 'Datei');
  const ext = fileExtension(name);
  const extType = EXT_TYPES[ext] || '';
  const type = INTAKE_PHOTO_MIMES.includes(rawType) || rawType === 'application/pdf' ? rawType : '';
  const mime = type || (GENERIC_TYPES.has(rawType) ? extType : '');
  if (!mime) {
    return {
      ok: false,
      error: `„${name}“ hat einen Dateityp, der nicht geht. Erlaubt sind Fotos (JPG, PNG, WebP, HEIC) und PDF-Dateien.`,
      name,
      size: Number(file.size) || 0,
      kind: 'unknown',
      mime: rawType || '',
      heic: false,
      pdf: false,
    };
  }
  const pdf = mime === 'application/pdf';
  const heic = INTAKE_HEIC_MIMES.includes(mime);
  const size = Number(file.size);
  const safeSize = Number.isFinite(size) && size > 0 ? size : Number.isFinite(size) ? size : 0;
  const base = { name, size: safeSize, kind: pdf ? 'pdf' : 'photo', mime, heic, pdf };
  if (Number.isFinite(size) && size <= 0) {
    return {
      ...base,
      ok: false,
      error: pdf
        ? `Das PDF „${name}“ ist leer. Bitte wähle eine andere Datei.`
        : `Das Foto „${name}“ ist leer. Bitte wähle eine andere Datei.`,
    };
  }
  if (!pdf && Number.isFinite(size) && size > INTAKE_PHOTO_MAX_BYTES) {
    return {
      ...base,
      ok: false,
      error: `Das Foto „${name}“ ist zu groß (höchstens 25 MB). Bitte wähle ein kleineres Foto oder einen Screenshot.`,
    };
  }
  if (pdf && Number.isFinite(size) && size > INTAKE_PDF_MAX_BYTES) {
    return {
      ...base,
      ok: false,
      error: `Das PDF „${name}“ ist zu groß (höchstens 25 MB). Bitte wähle ein kleineres PDF oder mach ein Foto von der Seite.`,
    };
  }
  return { ok: true, ...base };
}

/** Checks a whole selection at once; too many files fail as one clear sentence. */
export function validateIntakeFiles(files) {
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) return { error: 'Bitte wähle zuerst eine Datei aus.', items: [] };
  if (list.length > MAX_PUBLIC_FILES) {
    return {
      error: `Zu viele Dateien auf einmal. Bitte wähle höchstens ${MAX_PUBLIC_FILES} Dateien.`,
      items: [],
    };
  }
  const items = list.map((file) => {
    const check = classifyIntakeFile(file);
    return {
      file,
      ok: check.ok === true,
      error: check.error || '',
      kind: check.kind || 'unknown',
      mime: check.mime || '',
      heic: Boolean(check.heic),
      pdf: Boolean(check.pdf),
      name: check.name || String(file?.name || 'Datei'),
      size: Number(check.size) || 0,
    };
  });
  return { items, error: '' };
}

/** "1 Datei, 1 Aktion" / "3 Dateien, 3 Aktionen" – shown before a batch starts. */
export function batchCostLabel(count) {
  const value = Math.max(0, Math.floor(Number(count) || 0));
  if (!value) return '';
  return `${value} ${value === 1 ? 'Datei' : 'Dateien'}, ${value} ${value === 1 ? 'Aktion' : 'Aktionen'}`;
}

/** Calm sentence when the monthly action budget is smaller than the batch. */
export function quotaShortageMessage(required, remaining) {
  const need = Math.max(0, Math.floor(Number(required) || 0));
  const left = Math.max(0, Math.floor(Number(remaining) || 0));
  if (!need || left >= need) return '';
  const leftText =
    left <= 0 ? 'keine Aktion' : `${left} ${left === 1 ? 'Aktion' : 'Aktionen'}`;
  return `Das Kontingent reicht nicht: Für ${need === 1 ? 'diese Datei' : `diese ${need} Dateien`} brauchst du ${need} ${need === 1 ? 'Aktion' : 'Aktionen'}, übrig ${left > 1 ? 'sind' : 'ist'} ${leftText}. Wähle weniger Dateien oder hol dir mit Dayclear Pro mehr Aktionen.`;
}

/**
 * PDF page render plan. Unlike photos, small PDF pages may be scaled up so
 * text stays readable, but never beyond `maxDimension` or `maxScale`.
 */
export function pdfPagePlan(width, height, maxDimension = MAX_IMAGE_DIMENSION, maxScale = 3) {
  const baseWidth = Math.floor(Number(width) || 0);
  const baseHeight = Math.floor(Number(height) || 0);
  if (baseWidth <= 0 || baseHeight <= 0) return null;
  const limit = Number.isFinite(maxDimension) && maxDimension > 0 ? maxDimension : MAX_IMAGE_DIMENSION;
  const cap = Number.isFinite(maxScale) && maxScale > 0 ? maxScale : 3;
  const scale = Math.min(cap, limit / Math.max(baseWidth, baseHeight));
  return {
    scale,
    width: Math.max(1, Math.round(baseWidth * scale)),
    height: Math.max(1, Math.round(baseHeight * scale)),
  };
}

/** Maps PDF.js errors to simple German sentences. */
export function pdfErrorMessage(error) {
  const name = String(error?.name || '');
  const message = String(error?.message || '');
  if (name === 'PasswordException' || /password/i.test(message)) return PDF_PASSWORD_MESSAGE;
  if (/worker|setting up|failed to fetch|dynamically imported|networkerror|importing/i.test(message)) {
    return PDF_LOAD_MESSAGE;
  }
  return PDF_BROKEN_MESSAGE;
}

function cleanField(value, max = 80) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const TIMETABLE_DEDUPE_FIELDS = ['day', 'start', 'end', 'subject', 'room', 'week'];
const EXAM_DEDUPE_FIELDS = ['subject', 'date', 'type', 'title', 'note'];

function rowKey(row, fields) {
  const values = fields.map((field) => cleanField(Array.isArray(row?.[field]) ? row[field].join(',') : row?.[field], 300));
  const unclear = Array.isArray(row?.unclear) ? [...row.unclear].sort().join(',') : '';
  return `${values.join('|')}|${unclear}`;
}

/**
 * Combines normalized timetable answers from several pages of one file.
 * Every page entry: { page, total, lessons, notes }. Exact duplicates across
 * pages are skipped; unclear cells stay untouched.
 */
export function combineTimetablePages(pageResults, { key = 'f1' } = {}) {
  const results = Array.isArray(pageResults) ? pageResults : [];
  const lessons = [];
  const notes = [];
  const emptyPages = [];
  const seen = new Set();
  let duplicatesSkipped = 0;
  results.forEach((entry, index) => {
    const page = Math.max(1, Math.floor(Number(entry?.page) || index + 1));
    const total = Math.max(page, Math.floor(Number(entry?.total) || results.length));
    const list = Array.isArray(entry?.lessons) ? entry.lessons : [];
    if (!list.length) {
      emptyPages.push({ page, total });
      return;
    }
    list.forEach((lesson, rowIndex) => {
      if (!lesson || typeof lesson !== 'object') return;
      const dedupe = rowKey(lesson, TIMETABLE_DEDUPE_FIELDS);
      if (seen.has(dedupe)) {
        duplicatesSkipped += 1;
        return;
      }
      seen.add(dedupe);
      lessons.push({
        ...lesson,
        id: `photo-lesson-${cleanField(key, 24) || 'f1'}-${page}-${rowIndex + 1}`,
      });
    });
    const note = cleanField(entry?.notes, 300);
    if (note && !notes.includes(note)) notes.push(note);
  });
  return {
    lessons,
    notes: notes.join(' · ').slice(0, 600),
    emptyPages,
    duplicatesSkipped,
  };
}

/** Combines normalized exam answers from several pages of one file. */
export function combineExamPages(pageResults, { key = 'f1' } = {}) {
  const results = Array.isArray(pageResults) ? pageResults : [];
  const exams = [];
  const emptyPages = [];
  const seen = new Set();
  let duplicatesSkipped = 0;
  results.forEach((entry, index) => {
    const page = Math.max(1, Math.floor(Number(entry?.page) || index + 1));
    const total = Math.max(page, Math.floor(Number(entry?.total) || results.length));
    const list = Array.isArray(entry?.exams) ? entry.exams : [];
    if (!list.length) {
      emptyPages.push({ page, total });
      return;
    }
    list.forEach((exam, rowIndex) => {
      if (!exam || typeof exam !== 'object') return;
      const dedupe = rowKey(exam, EXAM_DEDUPE_FIELDS);
      if (seen.has(dedupe)) {
        duplicatesSkipped += 1;
        return;
      }
      seen.add(dedupe);
      exams.push({
        ...exam,
        id: `photo-exam-${cleanField(key, 24) || 'f1'}-${page}-${rowIndex + 1}`,
      });
    });
  });
  return { exams, emptyPages, duplicatesSkipped };
}

/** File name without extension, used for material titles. */
export function baseNameFromFile(name) {
  return String(name || '')
    .replace(/\.[a-z0-9]{1,6}$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Title for each material page. A multi-page PDF becomes one material per
 * page, so every page title names its page.
 */
export function materialPageTitle({
  customTitle = '',
  fileName = '',
  pageIndex = 0,
  pageCount = 1,
  fileCount = 1,
} = {}) {
  const custom = cleanField(customTitle, 80);
  const base = baseNameFromFile(fileName) || 'Foto';
  let title = custom ? (fileCount > 1 && base ? `${custom} – ${base}` : custom) : base;
  const pages = Math.max(1, Math.floor(Number(pageCount) || 1));
  const index = Math.max(0, Math.min(pages - 1, Math.floor(Number(pageIndex) || 0)));
  if (pages > 1) title = `${title} – Seite ${index + 1} von ${pages}`;
  return title.slice(0, 120);
}


