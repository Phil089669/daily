/**
 * Runde 34: Bevor wichtige lokale Daten geschrieben werden, kann die
 * automatische Sicherung den bisherigen Stand einmalig festhalten.
 * Die Funktion ist absichtlich klein und hat keine Abhängigkeiten.
 */
export const BEFORE_DATA_WRITE_EVENT = 'dayclear:before-data-write';

export function notifyBeforeDataWrite() {
  try {
    if (typeof window === 'undefined') return;
    if (typeof window.dispatchEvent !== 'function') return;
    window.dispatchEvent(new Event(BEFORE_DATA_WRITE_EVENT));
  } catch {
    // Die Benachrichtigung ist best effort; das Speichern läuft weiter.
  }
}
