/**
 * Runde 40: kleine Bausteine für die sechs Probeläufe der Abschlussprüfung
 * Klasse 10. Die Aufgaben sind eigenständig und getrennt vom Übungsbestand.
 */
export function mc(id, topic, points, frage, antworten, richtig, erklaerung, extra = {}) {
  return { id, type: 'mc', topic, points, frage, antworten, richtig, erklaerung, ...extra };
}

export function kurz(id, topic, points, frage, antwort, akzeptiert, erklaerung, extra = {}) {
  return {
    id,
    type: 'short',
    topic,
    points,
    frage,
    antwort,
    akzeptiert: [antwort, ...(akzeptiert || [])],
    erklaerung,
    ...extra,
  };
}

export function section(id, title, hint, tasks, extra = {}) {
  return { id, title, hint, tasks, ...extra };
}
