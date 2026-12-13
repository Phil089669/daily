// Where each exercise picture comes from. Photos are copied from free-exercise-db
// (github.com/yuhonas/free-exercise-db, Unlicense / public domain) into public/exercises/ and never hotlinked.
// docs/BILDQUELLEN.md holds the same table.

export type PhotoSource = { entry: string; fit: string }

export const photoSources: Record<string, PhotoSource> = {
  'split-squat': { entry: 'Split_Squat_with_Dumbbells', fit: 'Hinterer Fuß erhöht, zwei Kurzhanteln: passt genau.' },
  'single-leg-deadlift': { entry: 'Kettlebell_One-Legged_Deadlift', fit: 'Zeigt eine Kettlebell statt einer Kurzhantel; die Bewegung ist gleich.' },
  'hanging-knee-raise': { entry: 'Hanging_Leg_Raise', fit: 'Die Bilder zeigen gebeugte Knie, also Knieheben.' },
  'jump-squat': { entry: 'Freehand_Jump_Squat', fit: 'Passt genau.' },
  'long-jump': { entry: 'Standing_Long_Jump', fit: 'Passt genau.' },
  'scissors-jump': { entry: 'Scissors_Jump', fit: 'Passt genau.' },
}

/** Why an exercise is drawn instead of photographed. */
export const figureReasons: Record<string, string> = {
  'calf-step': 'In der Datenbank nur beidbeinig (Standing_Dumbbell_Calf_Raise) oder auf einer Hantel stehend.',
  'calf-seated': 'Der nächste Eintrag (Dumbbell_Seated_One-Leg_Calf_Raise) ist einbeinig mit einer Hantel; geplant sind beide Beine.',
  'hip-thrust': 'In der Datenbank nur mit Langhantel (Barbell_Hip_Thrust) oder am Boden (Single_Leg_Glute_Bridge).',
  pogo: 'Kein Eintrag in der Datenbank.',
  'side-hops': 'Der nächste Eintrag (Single-Leg_Lateral_Hop) springt über Hütchen statt über eine Linie.',
  'toe-walk': 'Kein Eintrag in der Datenbank.',
  'heel-walk': 'Kein Eintrag in der Datenbank.',
  'short-foot': 'Kein Eintrag in der Datenbank.',
  'couch-stretch': 'Die nächsten Einträge (z. B. Kneeling_Hip_Flexor) sind kniend ohne Sofa und ohne Fuß an der Lehne.',
  'a-skip': 'Der nächste Eintrag (Fast_Skipping) ist ein schneller Hopserlauf ohne hohes Knie.',
  'b-skip': 'Kein Eintrag in der Datenbank.',
  sprint: 'Kein Eintrag; „Wind_Sprints“ ist Knieheben an der Klimmzugstange.',
}

export type Media = { kind: 'photo' | 'figure'; key: string }

export function parseMedia(media: string | null): Media | null {
  const match = media?.match(/^(photo|figure):([a-z0-9-]+)$/)
  return match ? { kind: match[1] as Media['kind'], key: match[2] } : null
}

export function photoUrl(key: string, index: 0 | 1): string {
  return `${import.meta.env.BASE_URL}exercises/${key}-${index}.webp`
}

/** What each picture shows, for the picker. */
const mediaNames: Record<string, string> = {
  'split-squat': 'Split Squat',
  'single-leg-deadlift': 'Einbeiniges Kreuzheben',
  'hanging-knee-raise': 'Knieheben hängend',
  'jump-squat': 'Squat Jump',
  'long-jump': 'Weitsprung',
  'scissors-jump': 'Wechselsprung',
  'calf-step': 'Wadenheben auf der Stufe',
  'calf-seated': 'Wadenheben sitzend',
  'hip-thrust': 'Hip Thrust',
  pogo: 'Pogo-Sprünge',
  'side-hops': 'Seit-Hops',
  'toe-walk': 'Zehengang',
  'heel-walk': 'Fersengang',
  'short-foot': 'Short Foot',
  'couch-stretch': 'Couch Stretch',
  'a-skip': 'A-Skips',
  'b-skip': 'B-Skips',
  sprint: 'Sprint',
}

/** Pictures offered when editing an exercise. */
export const mediaChoices: { value: string; label: string }[] = [
  ...Object.keys(photoSources).map((key) => ({ value: `photo:${key}`, label: `${mediaNames[key] ?? key} (Foto)` })),
  ...Object.keys(figureReasons).map((key) => ({ value: `figure:${key}`, label: `${mediaNames[key] ?? key} (Zeichnung)` })),
]

export function mediaLabel(media: string | null): string {
  return mediaChoices.find((choice) => choice.value === media)?.label ?? 'Kein Bild'
}
