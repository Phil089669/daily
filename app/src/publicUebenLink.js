/**
 * Runde 42: Deep-Link von den öffentlichen Lernseiten in den Prüfungstrainer.
 *
 * Die Lernseiten verlinken auf /daily/app/?ueben=<fach>&klasse=<klasse>.
 * Diese Helfer lesen die Parameter, prüfen sie gegen denselben Übungsbestand
 * (Fachschlüssel und Klassen 5 bis 13) und liefern die Startfilter für den
 * Übungsbestand im Prüfungstrainer. Ungültige Werte werden still verworfen.
 */
import { EXERCISE_CLASSES, EXERCISE_SUBJECTS } from './uebungen.js';

export const EXERCISE_LINK_PARAM = 'ueben';

function normalize(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

export function parseExerciseLink(search) {
  if (typeof search !== 'string' || !search) return null;
  let params;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }
  const wanted = normalize(params.get(EXERCISE_LINK_PARAM));
  if (!wanted) return null;
  const subject = EXERCISE_SUBJECTS.find(
    (entry) => entry.key === wanted || normalize(entry.fach) === wanted,
  );
  if (!subject) return null;
  const rawClass = params.get('klasse');
  if (rawClass === null || String(rawClass).trim() === '') return null;
  const klasse = Number(rawClass);
  if (!Number.isInteger(klasse) || !EXERCISE_CLASSES.includes(klasse)) return null;
  return { fachKey: subject.key, fach: subject.fach, klasse: String(klasse) };
}

export function readExerciseLink(
  search = typeof window !== 'undefined' ? window.location.search : '',
) {
  return parseExerciseLink(search);
}

/** Baut die öffentliche Adresse, die in den Prüfungstrainer führt. */
export function exerciseLinkHref(fachKey, klasse, base = '/daily/') {
  const subject = EXERCISE_SUBJECTS.find((entry) => entry.key === fachKey);
  const value = Number(klasse);
  if (!subject || !Number.isInteger(value) || !EXERCISE_CLASSES.includes(value)) return '';
  return `${base}app/?${EXERCISE_LINK_PARAM}=${subject.key}&klasse=${value}`;
}
