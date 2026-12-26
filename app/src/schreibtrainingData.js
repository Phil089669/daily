/**
 * Runde 41: Schreibtraining für Deutsch und Englisch – eigener Bereich neben
 * den Probeläufen. Aufgaben, Aufbau, Satzanfänge, Beispieltexte und
 * Prüflisten sind eigene Übungsinhalte, keine amtlichen Originalaufgaben.
 * Die App benotet Stil und Inhalt nicht.
 */
import deutsch from './schreibtraining/deutsch.js';
import englisch from './schreibtraining/englisch.js';

export const SCHREIBTRAINING_CLASS = 10;

export const SCHREIBTRAINING_NOTE =
  'Die App benotet weder Stil noch Inhalt. Sie zählt nur Wörter und Schreibzeit, speichert deinen Text und hilft dir mit Aufgabe, Aufbau, Satzanfängen, Beispieltext und Prüfliste beim Selbstprüfen. Aufgaben, Zeiten und Wortrahmen sind eine Orientierung an Abschlussprüfungen (Mittlere Reife), keine amtlichen Vorgaben und keine Originalprüfungsaufgaben. Keine KI, keine Kosten.';

export const SCHREIBTRAINING_PRINT_NOTE =
  'Die App benotet Stil und Inhalt nicht. Wortzahl und Schreibzeit werden nur gezählt. Aufgaben und Beispieltexte sind eigene Übungen, keine amtlichen Originalaufgaben.';

export const SCHREIBTRAINING_SORTS = [...deutsch, ...englisch];

export function schreibtrainingSort(sortId) {
  return SCHREIBTRAINING_SORTS.find((entry) => entry.id === sortId) || null;
}

export function schreibtrainingBySubject() {
  const subjects = [];
  for (const sort of SCHREIBTRAINING_SORTS) {
    let group = subjects.find((entry) => entry.fachId === sort.fachId);
    if (!group) {
      group = { fachId: sort.fachId, fach: sort.fach, sorts: [] };
      subjects.push(group);
    }
    group.sorts.push(sort);
  }
  return subjects;
}
