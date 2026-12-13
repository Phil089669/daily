import { daysBetween, weekdayIndex, type DayKey } from './day.ts'

/** How a set is counted: repetitions, seconds held or metres run. */
export type Measure = 'reps' | 'seconds' | 'distance'

/** What one set counts for when an exercise is done per leg or per side. */
export type PerSide = 'Bein' | 'Seite'

export type Exercise = {
  id: string
  name: string
  /** "photo:<key>" for copied free-exercise-db photos, "figure:<key>" for a drawn stick figure, null without picture. */
  media: string | null
  /** How to do it, three to five short points. */
  cues: string[]
  /** Typical mistakes, two or three. */
  mistakes: string[]
  /** Tempo or hold, e.g. "3 Sek hoch, 3 Sek runter". */
  tempo: string | null
  muscles: string | null
  /** Logs kilograms. */
  weighted: boolean
  perSide: PerSide | null
  sortOrder: number
}

export type WorkoutItem = {
  exerciseId: string
  sets: number
  /** Repetitions, seconds or metres per set; with `repsMax` a range such as 8–12. */
  reps: number
  repsMax: number | null
  measure: Measure
  /** Rest after each set, for the timer. */
  restSeconds: number
  /** Part of the workout from this programme week on. */
  fromWeek: number
  /** Fewer sets up to a week, e.g. while tendons get used to jumping. */
  early: { untilWeek: number; sets: number } | null
  /** Suggested once every set of the last session reached `atReps`. */
  next: { atReps: number; text: string } | null
  note: string | null
}

export type WorkoutKind = 'sets' | 'run'

export type Workout = {
  id: string
  name: string
  /** Sets and repetitions, or a run logged as minutes, kilometres and pain. */
  kind: WorkoutKind
  /** e.g. "Kraft & Sehnen". */
  subtitle: string | null
  /** Shown before the exercises, e.g. "5 Min locker". */
  warmup: string | null
  /** Exercises of the warm-up, done without counting sets. */
  warmupIds: string[]
  items: WorkoutItem[]
  sortOrder: number
}

export type PlanEntry = { workoutId: string; fromWeek: number }

/** The week plan: `days[0]` is Monday; `daily` comes on top of every day. */
export type SportPlan = { days: PlanEntry[][]; daily: PlanEntry[] }

export type SetLog = { exerciseId: string; set: number; reps: number | null; kg: number | null; done: boolean }

/** One workout on one day. The id is "<day>~<workout id>", so every device writes to the same record. */
export type WorkoutLog = {
  id: string
  day: DayKey
  workoutId: string
  done: boolean
  doneAt: string | null
  sets: SetLog[]
  note: string | null
  runMinutes: number | null
  runKm: number | null
  /** Feet and calves after a run, 0 (none) to 10. */
  pain: number | null
}

export const measureLabels: Record<Measure, string> = { reps: 'Wiederholungen', seconds: 'Sekunden', distance: 'Meter' }

export function logId(day: DayKey, workoutId: string): string {
  return `${day}~${workoutId}`
}

export function emptyLog(day: DayKey, workoutId: string): WorkoutLog {
  return { id: logId(day, workoutId), day, workoutId, done: false, doneAt: null, sets: [], note: null, runMinutes: null, runKm: null, pain: null }
}

/** Week 1 begins on the start day, week 2 seven days later. Before the start it is 0; without a start always week 1. */
export function programWeek(start: DayKey | null, day: DayKey): number {
  if (!start) return 1
  if (day < start) return 0
  return Math.floor(daysBetween(start, day) / 7) + 1
}

/** The workouts due on a day: that weekday's first, then the daily ones. A workout planned twice counts once. */
export function plannedFor<W extends Workout>(plan: SportPlan, workouts: Map<string, W>, day: DayKey, week: number): W[] {
  if (week < 1) return []
  const entries = [...(plan.days[weekdayIndex(day)] ?? []), ...plan.daily]
  const due: W[] = []
  for (const entry of entries) {
    const workout = workouts.get(entry.workoutId)
    if (!workout || entry.fromWeek > week || due.includes(workout)) continue
    due.push(workout)
  }
  return due
}

/** The items of a workout as they apply in a programme week: later items left out, early weeks with fewer sets. */
export function activeItems(workout: Workout, week: number): WorkoutItem[] {
  const current = Math.max(1, week)
  return workout.items
    .filter((item) => item.fromWeek <= current)
    .map((item) => (item.early && current <= item.early.untilWeek ? { ...item, sets: item.early.sets } : item))
}

function amountText(reps: number, repsMax: number | null, measure: Measure): string {
  const range = (a: number, b: number | null) => (b !== null && b > a ? `${a}–${b}` : `${a}`)
  if (measure === 'distance') return `${range(reps, repsMax)} m`
  if (measure === 'seconds') {
    const inMinutes = reps >= 60 && reps % 60 === 0 && (repsMax === null || repsMax % 60 === 0)
    return inMinutes ? `${range(reps / 60, repsMax === null ? null : repsMax / 60)} Min` : `${range(reps, repsMax)} Sek`
  }
  return range(reps, repsMax)
}

/** e.g. "3 × 8–12 pro Bein", "2 × 1 Min pro Seite", "30 Sek". */
export function prescription(item: Pick<WorkoutItem, 'sets' | 'reps' | 'repsMax' | 'measure'>, perSide: PerSide | null): string {
  const amount = amountText(item.reps, item.repsMax, item.measure)
  const sets = item.sets > 1 ? `${item.sets} × ${amount}` : amount
  return perSide ? `${sets} pro ${perSide}` : sets
}

/** A logged amount, e.g. "12", "45 Sek", "30 m". */
export function amountOf(value: number, measure: Measure): string {
  return amountText(value, null, measure)
}

export type Progress = { done: number; total: number }

/** Sets ticked off out of the sets the workout asks for this week. */
export function setProgress(log: WorkoutLog | undefined, items: WorkoutItem[]): Progress {
  let done = 0
  let total = 0
  for (const item of items) {
    total += item.sets
    done += Math.min(item.sets, log?.sets.filter((entry) => entry.exerciseId === item.exerciseId && entry.done && entry.set < item.sets).length ?? 0)
  }
  return { done, total }
}

/** The ticked sets of an exercise in the latest log before `day`. Empty if it was never done. */
export function lastSets(logs: WorkoutLog[], exerciseId: string, day: DayKey): SetLog[] {
  let best: WorkoutLog | null = null
  for (const log of logs) {
    if (log.day >= day || (best && log.day <= best.day)) continue
    if (log.sets.some((entry) => entry.exerciseId === exerciseId && entry.done)) best = log
  }
  return best ? best.sets.filter((entry) => entry.exerciseId === exerciseId && entry.done).sort((a, b) => a.set - b.set) : []
}

/** The next step, once every set of the last session reached the item's mark. */
export function suggestion(item: WorkoutItem, last: SetLog[]): string | null {
  if (!item.next || last.length < item.sets) return null
  return last.every((entry) => (entry.reps ?? 0) >= item.next!.atReps) ? item.next.text : null
}

export type ExercisePoint = { day: DayKey; sets: number; bestReps: number | null; maxKg: number | null }

/** One point per day the exercise was done, oldest first. */
export function exerciseHistory(logs: WorkoutLog[], exerciseId: string): ExercisePoint[] {
  const byDay = new Map<DayKey, ExercisePoint>()
  for (const log of logs) {
    for (const entry of log.sets) {
      if (entry.exerciseId !== exerciseId || !entry.done) continue
      const point = byDay.get(log.day) ?? { day: log.day, sets: 0, bestReps: null, maxKg: null }
      point.sets += 1
      if (entry.reps !== null) point.bestReps = Math.max(point.bestReps ?? 0, entry.reps)
      if (entry.kg !== null) point.maxKg = Math.max(point.maxKg ?? 0, entry.kg)
      byDay.set(log.day, point)
    }
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day))
}

export type RunPoint = { day: DayKey; minutes: number | null; km: number | null; pain: number | null }

/** Finished runs, oldest first. */
export function runHistory(logs: WorkoutLog[], runWorkoutIds: Set<string>): RunPoint[] {
  return logs
    .filter((log) => log.done && runWorkoutIds.has(log.workoutId))
    .map((log) => ({ day: log.day, minutes: log.runMinutes, km: log.runKm, pain: log.pain }))
    .sort((a, b) => a.day.localeCompare(b.day))
}

/** Speed as minutes per kilometre, e.g. "6:30 /km"; null without both values. */
export function pace(minutes: number | null, km: number | null): string | null {
  if (!minutes || !km) return null
  const perKm = minutes / km
  const whole = Math.floor(perKm)
  const seconds = Math.round((perKm - whole) * 60)
  return seconds === 60 ? `${whole + 1}:00 /km` : `${whole}:${String(seconds).padStart(2, '0')} /km`
}

/** Opens a YouTube search instead of a fixed video, so links never go stale. */
export function videoSearchUrl(name: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} richtige Ausführung`)}`
}

const emptyWeek = (): PlanEntry[][] => Array.from({ length: 7 }, () => [])

/** Reads a stored plan; anything malformed falls back to `fallback`. */
export function parseSportPlan(value: unknown, fallback: SportPlan): SportPlan {
  const entry = (raw: unknown): PlanEntry | null => {
    if (typeof raw !== 'object' || raw === null) return null
    const { workoutId, fromWeek } = raw as { workoutId?: unknown; fromWeek?: unknown }
    if (typeof workoutId !== 'string' || workoutId === '') return null
    return { workoutId, fromWeek: typeof fromWeek === 'number' && Number.isInteger(fromWeek) && fromWeek >= 1 ? fromWeek : 1 }
  }
  const list = (raw: unknown): PlanEntry[] | null => (Array.isArray(raw) ? raw.map(entry).filter((item): item is PlanEntry => item !== null) : null)
  if (typeof value !== 'object' || value === null) return fallback
  const { days, daily } = value as { days?: unknown; daily?: unknown }
  if (!Array.isArray(days) || days.length !== 7) return fallback
  const week = emptyWeek()
  for (let index = 0; index < 7; index += 1) {
    const parsed = list(days[index])
    if (!parsed) return fallback
    week[index] = parsed
  }
  return { days: week, daily: list(daily) ?? [] }
}
