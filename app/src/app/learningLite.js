/**
 * Lightweight exam/card helpers for the start page.
 *
 * Mirrors the pure helpers used by the start page without pulling the full
 * learning normaliser (grades, topic history, materials) into the first visit.
 * The stored learning state is already normalised by the app/store, so the
 * helpers only add safe fallbacks for missing fields.
 */
import { dayDiff } from '../../../src/lib/dates.js';

export function learnId(prefix = 'item') {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

export const EXAM_TYPES = [
  { id: 'klassenarbeit', label: 'Klassenarbeit' },
  { id: 'test', label: 'Test' },
  { id: 'muendlich', label: 'Mündlich' },
  { id: 'praesentation', label: 'Präsentation' },
  { id: 'abschlusspruefung', label: 'Abschlussprüfung' },
];

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cleanLine = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const cleanBlock = (value, max = 2000) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);

const asArray = (value) => (Array.isArray(value) ? value : []);

export function examTypeLabel(type) {
  return EXAM_TYPES.find((entry) => entry.id === type)?.label || 'Arbeit';
}

export function examCountdown(date, today) {
  const days = dayDiff(date, today);
  if (days < 0) return { days, past: true, long: 'Vorbei', short: 'Vorbei', urgent: false, near: false };
  const long = days === 0 ? 'Heute' : days === 1 ? 'Morgen' : `in ${days} Tagen`;
  const short = days === 0 ? 'Heute' : days === 1 ? 'Morgen' : `${days} Tage`;
  return { days, past: false, long, short, urgent: days <= 3, near: days <= 7 };
}

export function examDisplayTitle(exam, subjectName = '') {
  const title = String(exam?.title || '').replace(/^Arbeit:\s*/i, '').trim() || 'Arbeit';
  const subject = String(subjectName || '').trim();
  if (subject && /^abschlussprüfung$/i.test(title)) return `Abschlussprüfung ${subject}`;
  return title;
}

export function sortExamsByDate(list) {
  return [...list].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'de'));
}

export function isCardDue(card, today) {
  return !card?.dueDate || card.dueDate <= today;
}

export function dueCards(cards, today) {
  return (cards || []).filter((card) => isCardDue(card, today));
}

export function webuntisExamRef(event) {
  if (!isObject(event) || event.source !== 'webuntis') return null;
  const externalId = String(event.externalId || '');
  return externalId.startsWith('webuntis:exam:') ? `wu:${externalId}` : null;
}

export function inferExamType(text) {
  const value = String(text || '').toLowerCase();
  if (/(abschlussprüfung|abschlusspruefung)/.test(value)) return 'abschlusspruefung';
  if (/(klassenarbeit|klausur|schularbeit|schriftlich)/.test(value)) return 'klassenarbeit';
  if (/(mündlich|muendlich|oral|abfrage)/.test(value)) return 'muendlich';
  if (/(präsentation|praesentation|referat|vortrag)/.test(value)) return 'praesentation';
  if (/(\btest\b|stehgreif|kurztest|lernkontrolle)/.test(value)) return 'test';
  return '';
}

export function guessSubjectId(event, subjects) {
  const haystack = `${event?.title || ''} ${event?.note || ''}`.toLowerCase();
  if (!haystack.trim()) return '';
  let best = null;
  for (const subject of subjects || []) {
    const name = String(subject.name || '').trim().toLowerCase();
    if (name.length < 3) continue;
    if (haystack.includes(name) && (!best || name.length > best.name.length)) {
      best = { id: subject.id, name };
    }
  }
  return best ? best.id : '';
}

export function getAllExams(state) {
  const raw = isObject(state?.learning) ? state.learning : {};
  const subjects = asArray(raw.subjects);
  const examSubjects = isObject(raw.examSubjects) ? raw.examSubjects : {};
  const local = asArray(raw.exams).map((exam) => {
    const subject = subjects.find((entry) => entry.id === exam.subjectId) || null;
    const rawTitle = String(exam.title || '').replace(/^Arbeit:\s*/i, '').trim();
    const title =
      /^abschlussprüfung$/i.test(rawTitle) && subject?.name
        ? `Abschlussprüfung ${subject.name}`
        : exam.title;
    return { ...exam, title, imported: false, refId: exam.id, subjectAuto: false };
  });
  const imported = [];
  const seen = new Set();
  for (const event of asArray(state?.events)) {
    const refId = webuntisExamRef(event);
    if (!refId || seen.has(refId)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(event.date || '')) continue;
    seen.add(refId);
    const hasMapping = Object.hasOwn(examSubjects, refId);
    const mapped = examSubjects[refId];
    const explicit = subjects.some((subject) => subject.id === mapped) ? mapped : '';
    const automatic = explicit || hasMapping ? '' : guessSubjectId(event, subjects);
    imported.push({
      id: refId,
      refId,
      imported: true,
      eventId: event.id || null,
      externalId: event.externalId,
      title: cleanLine(event.title, 110) || 'Arbeit',
      date: event.date,
      type: inferExamType(`${event.title || ''} ${event.note || ''}`),
      note: cleanBlock(event.note, 600),
      subjectId: explicit || automatic,
      subjectAuto: !explicit && !hasMapping && Boolean(automatic),
    });
  }
  return [...local, ...imported];
}
