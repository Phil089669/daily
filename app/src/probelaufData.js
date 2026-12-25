/**
 * Runde 40: Sechs vollständige Probeläufe für die Abschlussprüfung Klasse 10.
 * Eigene Aufgaben, getrennt vom Übungsbestand (704 Aufgaben) und vom
 * bisherigen Prüfungstrainer. Keine amtlichen Originalaufgaben.
 */
import mathematik from './probelauf/mathematik.js';
import deutsch from './probelauf/deutsch.js';
import englisch from './probelauf/englisch.js';
import physik from './probelauf/physik.js';
import biologie from './probelauf/biologie.js';
import geschichte from './probelauf/geschichte.js';

export const PROBELAUF_CLASS = 10;
export const PROBELAUF_STRONG_PCT = 67;
export const PROBELAUF_PASS_PCT = 50;

/** Offener Notenschlüssel: 1 ist die beste, 6 die schwächste Note. */
export const PROBELAUF_GRADE_RULES = [
  { note: 1, label: 'sehr gut', minPercent: 92 },
  { note: 2, label: 'gut', minPercent: 81 },
  { note: 3, label: 'befriedigend', minPercent: 67 },
  { note: 4, label: 'ausreichend', minPercent: 50 },
  { note: 5, label: 'mangelhaft', minPercent: 30 },
  { note: 6, label: 'ungenügend', minPercent: 0 },
];

export const PROBELAUF_SOURCE_NOTE =
  'Sechs vollständige Probeläufe in der Form der Abschlussprüfung Klasse 10: eigene Aufgaben, echte Prüfungszeit, Punkte je Aufgabe und offener Notenschlüssel. Aufbau, Zeiten und Punkte sind eine transparente Orientierung an schriftlichen Abschlussprüfungen (Mittlere Reife); sie sind keine amtlichen Vorgaben deines Bundeslands und keine Originalaufgaben. Die Probeläufe nutzen automatisch auswertbare Aufgaben (Multiple Choice und Kurzantwort); längere Aufsätze oder Textproduktion werden nicht bewertet. Keine KI, keine Kosten.';

export const PROBELAUF_EXAMS = [
  mathematik,
  deutsch,
  englisch,
  physik,
  biologie,
  geschichte,
];

export function probelaufExam(examId) {
  return PROBELAUF_EXAMS.find((exam) => exam.id === examId) || null;
}
