/**
 * Runde 41: Schreibtraining – Wortzahl, Schreibzeit, Speicherung und
 * Druckmodell. Die App zählt und speichert nur; Stil und Inhalt werden
 * nicht bewertet und nicht benotet.
 */
import {
  SCHREIBTRAINING_PRINT_NOTE,
  SCHREIBTRAINING_SORTS,
  schreibtrainingSort,
} from './schreibtrainingData.js';

export const SCHREIBTRAINING_STORE_KEY = 'dayclear.schreibtraining.v1';
export const WRITING_TEXT_MAX = 50000;
export const WRITING_SECONDS_MAX = 86400;

/** Zählt Wörter als durch Leerraum getrennte Zeichenfolgen mit Buchstabe oder Ziffer. */
export function countWords(value) {
  const text = String(value ?? '').trim();
  if (!text) return 0;
  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

/** Schreibzeit als mm:ss, ab einer Stunde als h:mm:ss. */
export function formatWritingTime(value) {
  const total = Math.max(0, Math.min(WRITING_SECONDS_MAX, Math.floor(Number(value) || 0)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (number) => String(number).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatWritingDate(value, { withTime = false } = {}) {
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) return '—';
  const pad = (number) => String(number).padStart(2, '0');
  const day = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
  if (!withTime) return day;
  return `${day}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function validIso(value) {
  if (!value) return '';
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '';
  return new Date(time).toISOString();
}

function nowIso(now) {
  return validIso(now) || new Date().toISOString();
}

function isKnownSort(sortId) {
  return SCHREIBTRAINING_SORTS.some((sort) => sort.id === sortId);
}

function cleanText(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .slice(0, WRITING_TEXT_MAX);
}

/** Behält nur Häkchen, die zur Prüfliste dieser Schreibsorte gehören. */
export function cleanWritingChecklist(sort, raw) {
  const checklist = {};
  if (!sort || !raw || typeof raw !== 'object') return checklist;
  for (const item of sort.pruefliste) {
    if (raw[item.id] === true) checklist[item.id] = true;
  }
  return checklist;
}

export function emptyWritingStore() {
  return { version: 1, drafts: {} };
}

export function createWritingDraft(sortId, now = new Date()) {
  if (!isKnownSort(sortId)) return null;
  const iso = nowIso(now);
  return {
    sortId,
    text: '',
    checklist: {},
    writingSeconds: 0,
    createdAt: iso,
    updatedAt: iso,
  };
}

/**
 * Nur bekannte Schreibsorten, nur bekannte Prüflisten-Punkte, Text begrenzt.
 * Beschädigte oder fremde Speicherstände fallen still auf leere Entwürfe zurück.
 */
export function normalizeWritingStore(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawDrafts = source.drafts && typeof source.drafts === 'object' ? source.drafts : {};
  const drafts = {};
  for (const sort of SCHREIBTRAINING_SORTS) {
    const entry = rawDrafts[sort.id];
    if (!entry || typeof entry !== 'object') continue;
    const createdAt = validIso(entry.createdAt) || new Date(0).toISOString();
    const updatedAt = validIso(entry.updatedAt) || createdAt;
    drafts[sort.id] = {
      sortId: sort.id,
      text: cleanText(entry.text),
      checklist: cleanWritingChecklist(sort, entry.checklist),
      writingSeconds: Math.max(
        0,
        Math.min(WRITING_SECONDS_MAX, Math.round(Number(entry.writingSeconds) || 0)),
      ),
      createdAt,
      updatedAt,
    };
  }
  return { version: 1, drafts };
}

export function loadWritingStore(storage) {
  try {
    const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    const raw = store?.getItem(SCHREIBTRAINING_STORE_KEY);
    if (!raw) return emptyWritingStore();
    return normalizeWritingStore(JSON.parse(raw));
  } catch {
    return emptyWritingStore();
  }
}

export function saveWritingStore(store, storage) {
  const normalized = normalizeWritingStore(store);
  try {
    const target = storage || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!target || typeof target.setItem !== 'function') return false;
    target.setItem(SCHREIBTRAINING_STORE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

/**
 * Legt einen Entwurf an oder ändert Text, Prüfliste und Schreibzeit.
 * Nicht übergebene Felder bleiben erhalten.
 */
export function updateWritingDraft(store, sortId, patch = {}, now = new Date()) {
  const sort = schreibtrainingSort(sortId);
  const current = normalizeWritingStore(store);
  if (!sort) return current;
  const base = current.drafts[sortId] || createWritingDraft(sortId, now);
  const next = {
    ...base,
    sortId,
    text: patch.text !== undefined ? cleanText(patch.text) : base.text,
    checklist:
      patch.checklist !== undefined ? cleanWritingChecklist(sort, patch.checklist) : base.checklist,
    writingSeconds:
      patch.writingSeconds !== undefined
        ? Math.max(
            0,
            Math.min(WRITING_SECONDS_MAX, Math.round(Number(patch.writingSeconds) || 0)),
          )
        : base.writingSeconds,
    createdAt: base.createdAt,
    updatedAt: nowIso(now),
  };
  return normalizeWritingStore({
    ...current,
    drafts: { ...current.drafts, [sortId]: next },
  });
}

/**
 * Ein Speichervorgang für Text, Prüfliste und neue Schreibzeit: Die Oberfläche
 * übergibt ihren aktuellen Stand und die seit dem letzten Speichern gelaufenen
 * Sekunden. Nur dieser Helfer rechnet die Zeit zusammen und begrenzt sie.
 */
export function commitWritingDraft(
  store,
  sortId,
  { text: nextText, checklist: nextChecklist, addSeconds = 0 } = {},
  now = new Date(),
) {
  const sort = schreibtrainingSort(sortId);
  const current = normalizeWritingStore(store);
  if (!sort) return current;
  const base = current.drafts[sortId] || createWritingDraft(sortId, now);
  const extra = Math.max(0, Math.round(Number(addSeconds) || 0));
  return updateWritingDraft(
    current,
    sortId,
    {
      text: nextText !== undefined ? nextText : base.text,
      checklist: nextChecklist !== undefined ? nextChecklist : base.checklist,
      writingSeconds: Math.min(WRITING_SECONDS_MAX, base.writingSeconds + extra),
    },
    now,
  );
}

/** Zusammenfassung für Karten und Zähler; keine Bewertung, nur Zahlen. */
export function writingDraftSummary(sort, draft) {
  const text = String(draft?.text || '');
  const list = Array.isArray(sort?.pruefliste) ? sort.pruefliste : [];
  const checked = list.filter((item) => draft?.checklist?.[item.id] === true).length;
  const writingSeconds = Math.max(0, Math.floor(Number(draft?.writingSeconds) || 0));
  return {
    words: countWords(text),
    checked,
    total: list.length,
    complete: list.length > 0 && checked === list.length,
    writingSeconds,
    timeLabel: formatWritingTime(writingSeconds),
    hasDraft: Boolean(text.trim() || checked > 0),
  };
}

/**
 * Druckmodell für das A4-Blatt: nur der eigene Text und die Prüfliste mit
 * Häkchen sowie kurze Gut-/Nicht-gut-Hilfen. Kein Beispieltext, keine Note.
 */
export function buildWritingPrintModel(sort, draft, { printedAt = new Date() } = {}) {
  if (!sort) return null;
  const text = cleanText(draft?.text);
  const words = countWords(text);
  const writingSeconds = Math.max(0, Math.floor(Number(draft?.writingSeconds) || 0));
  const checklist = sort.pruefliste.map((item) => ({
    id: item.id,
    punkt: item.punkt,
    gut: item.gut,
    schlecht: item.schlecht,
    checked: draft?.checklist?.[item.id] === true,
  }));
  const checkedCount = checklist.filter((item) => item.checked).length;
  return {
    sortId: sort.id,
    fach: sort.fach,
    sorte: sort.sorte,
    titel: sort.titel,
    aufgabe: sort.aufgabe,
    words,
    timeLabel: formatWritingTime(writingSeconds),
    wordRange: `${sort.wortrahmen.min}–${sort.wortrahmen.max} Wörter`,
    zeitraum: `${sort.zeitMinuten} Minuten`,
    text,
    hasText: Boolean(text.trim()),
    checklist,
    checkedCount,
    totalChecks: checklist.length,
    updatedAt: validIso(draft?.updatedAt) || '',
    updatedLabel: formatWritingDate(draft?.updatedAt, { withTime: true }),
    printedLabel: formatWritingDate(printedAt, { withTime: true }),
    note: SCHREIBTRAINING_PRINT_NOTE,
  };
}
