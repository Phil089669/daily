/**
 * Runde 21: Fehlerheft im Geräte-Sync.
 *
 * Pure helpers to carry the mistake book in a sync code and merge two devices.
 * Entries are matched by their normalised task key (never duplicated). A
 * "gesessen" entry (two correct answers in a row) stays settled unless the
 * other device has a wrong answer with a newer timestamp. The existing
 * processed signatures are kept so deleted entries never come back.
 */
import { normalizeMistakeBook } from './mistakeBook.js';

function ms(value) {
  if (!value) return 0;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : 0;
}

function iso(time) {
  return Number.isFinite(time) && time > 0 ? new Date(time).toISOString() : '';
}

function entryActivityMs(entry) {
  return Math.max(
    ms(entry?.createdAt),
    ms(entry?.lastWrongAt),
    ms(entry?.lastPracticedAt),
    ms(entry?.lastCorrectAt),
    ms(entry?.settledAt),
  );
}

/** Latest timestamp of the mistake book, used for sync comparison. */
export function mistakeBookLatestStamp(bookRaw) {
  const book = normalizeMistakeBook(bookRaw);
  let best = 0;
  for (const entry of book.entries) {
    best = Math.max(best, entryActivityMs(entry));
  }
  return iso(best);
}

/** One normalised entry so unknown fields never leak into the merge. */
function normalizeOne(entry) {
  return normalizeMistakeBook({ version: 1, entries: [entry], processed: [] }).entries[0] || null;
}

/**
 * Merges two versions of the same task.
 *
 * - Same task = one entry, matched by `key` (subject + normalised prompt).
 * - `wrongCount` is the maximum on either device, never the sum, so repeated
 *   syncs of the same history do not inflate the honest counter.
 * - A settled entry stays settled while no wrong answer is newer than its
 *   `settledAt`. A newer wrong answer resets the streak to 0.
 * - Two partial streaks (1 + 1) are not added together, because the same
 *   correct answer could have been synced twice. The existing streak is never
 *   reduced by an older copy.
 */
export function mergeMistakeEntries(localEntry, incomingEntry) {
  const a = normalizeOne(localEntry);
  const b = normalizeOne(incomingEntry);
  if (!a) return b;
  if (!b) return a;
  const preferred = entryActivityMs(b) > entryActivityMs(a) ? b : a;
  const other = preferred === a ? b : a;

  const createdMs = Math.min(ms(a.createdAt), ms(b.createdAt));
  const wrongMs = Math.max(ms(a.lastWrongAt), ms(b.lastWrongAt));
  const correctMs = Math.max(ms(a.lastCorrectAt), ms(b.lastCorrectAt));
  const practicedMs = Math.max(ms(a.lastPracticedAt), ms(b.lastPracticedAt));
  const settledTimes = [a, b]
    .filter((entry) => entry.settled)
    .map((entry) => ms(entry.settledAt || entry.lastCorrectAt || entry.lastWrongAt))
    .filter((value) => value > 0);
  const validSettled = settledTimes.filter((time) => !(wrongMs > time));

  let settled = false;
  let correctStreak = 0;
  let settledAt = '';
  if (validSettled.length) {
    settled = true;
    correctStreak = 2;
    settledAt = iso(Math.max(...validSettled));
  } else {
    const maxStreak = Math.max(Number(a.correctStreak) || 0, Number(b.correctStreak) || 0);
    const invalidatedSettled = settledTimes.length > 0 || maxStreak >= 2;
    if (invalidatedSettled) {
      correctStreak = 0;
    } else if (wrongMs > 0 && (correctMs === 0 || wrongMs > correctMs)) {
      correctStreak = 0;
    } else {
      correctStreak = Math.min(1, Math.max(0, maxStreak));
    }
  }

  const merged = {
    ...preferred,
    id: a.id || preferred.id,
    key: a.key || preferred.key,
    subjectId: preferred.subjectId || other.subjectId,
    subjectName: preferred.subjectName || other.subjectName,
    topic: preferred.topic || other.topic,
    klasse: preferred.klasse || other.klasse || 0,
    prompt: preferred.prompt || other.prompt,
    type: preferred.type || other.type,
    options: preferred.options?.length ? preferred.options : other.options,
    correctIndex:
      preferred.type === 'mc' || preferred.options?.length
        ? preferred.correctIndex
        : other.correctIndex,
    answer: preferred.answer || other.answer,
    accepted: preferred.accepted?.length ? preferred.accepted : other.accepted,
    explanation: preferred.explanation || other.explanation,
    points: preferred.points || other.points,
    source: preferred.source || other.source,
    createdAt: iso(createdMs) || a.createdAt,
    lastWrongAt: iso(wrongMs) || a.lastWrongAt,
    lastPracticedAt: iso(practicedMs),
    lastCorrectAt: iso(correctMs),
    wrongCount: Math.max(a.wrongCount || 0, b.wrongCount || 0, 1),
    correctStreak,
    settled,
    settledAt,
  };
  return normalizeOne(merged);
}

/**
 * Merges a local and an incoming mistake book. Returns the merged book plus
 * the number of added and updated entries for the sync preview/summary.
 */
export function mergeMistakeBooks(localRaw, incomingRaw, { maxProcessed = 800 } = {}) {
  const local = normalizeMistakeBook(localRaw);
  const incoming = normalizeMistakeBook(incomingRaw);
  const byKey = new Map();
  const order = [];
  for (const entry of local.entries) {
    if (!byKey.has(entry.key)) {
      byKey.set(entry.key, entry);
      order.push(entry.key);
    }
  }
  let added = 0;
  let updated = 0;
  for (const entry of incoming.entries) {
    const existing = byKey.get(entry.key);
    if (!existing) {
      byKey.set(entry.key, entry);
      order.push(entry.key);
      added += 1;
      continue;
    }
    const merged = mergeMistakeEntries(existing, entry);
    if (JSON.stringify(merged) !== JSON.stringify(existing)) {
      updated += 1;
    }
    byKey.set(entry.key, merged);
  }

  const processed = [];
  const seenProcessed = new Set();
  for (const signature of [...local.processed, ...incoming.processed]) {
    if (!signature || seenProcessed.has(signature)) continue;
    seenProcessed.add(signature);
    processed.push(signature);
  }
  const trimmed = processed.slice(-Math.max(1, maxProcessed));
  const book = normalizeMistakeBook({
    version: 1,
    entries: order.map((key) => byKey.get(key)).filter(Boolean),
    processed: trimmed,
  });
  const processedChanged = JSON.stringify(trimmed) !== JSON.stringify(local.processed);
  return {
    book,
    added,
    updated,
    changed: added > 0 || updated > 0 || processedChanged,
  };
}
