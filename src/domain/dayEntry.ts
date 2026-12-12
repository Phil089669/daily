import { addDays, type DayKey } from './day.ts'

/** What belongs to one day as a whole: the three most important tasks, the evening review and the screen time. */
export type DayEntry = {
  /** The day itself, e.g. "2026-12-14". */
  id: DayKey
  /** 1 (bad) to 5 (great); null until rated. */
  mood: number | null
  note: string | null
  /** Up to three task ids, in order. */
  top: string[]
  /** Screen time read off the phone's settings. */
  screenMinutes: number | null
}

export const maxTop = 3

export const moodLabels = ['Schlecht', 'Mäßig', 'Okay', 'Gut', 'Großartig'] as const

export function emptyDayEntry(day: DayKey): DayEntry {
  return { id: day, mood: null, note: null, top: [], screenMinutes: null }
}

/** Values for each day from `from` to `to`, both included; null where nothing was entered. */
export function dailyValues(entries: Map<DayKey, DayEntry>, from: DayKey, to: DayKey, pick: (entry: DayEntry) => number | null): { day: DayKey; value: number | null }[] {
  const values: { day: DayKey; value: number | null }[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const entry = entries.get(day)
    values.push({ day, value: entry ? pick(entry) : null })
  }
  return values
}

/** Average over the last `window` days up to each point, counting only days with a value; null if there is none. */
export function rollingAverage(values: (number | null)[], window = 7): (number | null)[] {
  return values.map((_, index) => {
    const known = values.slice(Math.max(0, index - window + 1), index + 1).filter((value): value is number => value !== null)
    return known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0) / known.length
  })
}

/** Average of the known values, or null. */
export function average(values: (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null)
  return known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0) / known.length
}
