/**
 * Runde 23: Gratis-Testlauf ohne KI-Schlüssel.
 *
 * Alles hier ist mitgeliefertes Beispielmaterial. Es wird keine KI-Anfrage
 * gestellt, kein Schlüssel gelesen und keine Aktion vom Kontingent abgezogen.
 */
export const SAMPLE_TRIAL_LABEL = 'Beispiel-Generation aus mitgeliefertem Beispielmaterial';
export const SAMPLE_TRIAL_NOTE = 'Keine KI-Anfrage · kein Schlüssel · 0 Aktionen';

export const SAMPLE_MATERIAL = Object.freeze({
  id: 'beispiel-photosynthese',
  title: 'Photosynthese',
  subject: 'Biologie',
  source: 'Mitgeliefertes Beispielmaterial',
  text:
    'Photosynthese ist der Vorgang, bei dem grüne Pflanzen Lichtenergie nutzen, um aus Kohlenstoffdioxid und Wasser Traubenzucker und Sauerstoff herzustellen. Sie findet in den Chloroplasten statt. Der grüne Farbstoff Chlorophyll nimmt das Licht auf. In der Lichtreaktion entstehen ATP und NADPH; im Calvin-Zyklus wird damit Kohlenstoffdioxid zu Zucker gebunden. Sauerstoff entsteht dabei als Nebenprodukt.',
});

const SAMPLE_CARDS = Object.freeze([
  Object.freeze({
    front: 'Wo findet die Photosynthese statt?',
    back: 'In den Chloroplasten. Der grüne Farbstoff Chlorophyll nimmt dort das Licht auf.',
  }),
  Object.freeze({
    front: 'Welche Stoffe nimmt die Pflanze auf?',
    back: 'Kohlenstoffdioxid und Wasser.',
  }),
  Object.freeze({
    front: 'Was entsteht bei der Photosynthese?',
    back: 'Traubenzucker und Sauerstoff. Sauerstoff ist ein Nebenprodukt.',
  }),
  Object.freeze({
    front: 'Was passiert im Calvin-Zyklus?',
    back: 'Mit ATP und NADPH aus der Lichtreaktion wird Kohlenstoffdioxid zu Zucker gebunden.',
  }),
]);

export function buildSampleTrial() {
  return {
    kind: 'cards',
    title: 'Beispielkarten: Photosynthese',
    material: SAMPLE_MATERIAL,
    cards: SAMPLE_CARDS,
    summary: 'Kurz gesagt: Lichtenergie wird in chemische Energie umgewandelt und in Zucker gespeichert.',
    label: SAMPLE_TRIAL_LABEL,
    note: SAMPLE_TRIAL_NOTE,
    actionCost: 0,
    requiresKey: false,
  };
}
