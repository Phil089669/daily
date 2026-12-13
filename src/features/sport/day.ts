import type { ExerciseRecord, WorkoutLogRecord, WorkoutRecord } from '../../data/db.ts'
import type { Settings } from '../../data/settings.ts'
import type { SportData } from '../../data/sportHooks.ts'
import { weekdayIndex, type DayKey } from '../../domain/day.ts'
import { activeItems, logId, plannedFor, prescription, programWeek, setProgress, type Progress, type WorkoutItem } from '../../domain/sport.ts'

export type SportDayItem = {
  workout: WorkoutRecord
  log: WorkoutLogRecord | undefined
  /** This week's items whose exercise still exists. */
  items: WorkoutItem[]
  progress: Progress
  done: boolean
  /** Done on this day without being planned for it. */
  extra: boolean
  /** Comes from the daily list, not from the weekday. */
  daily: boolean
}

/** A workout's items for a programme week, without exercises that were deleted. */
export function itemsFor(workout: WorkoutRecord, week: number, exercises: Map<string, ExerciseRecord>): WorkoutItem[] {
  return activeItems(workout, week).filter((item) => exercises.has(item.exerciseId))
}

function dayItem(sport: SportData, workout: WorkoutRecord, day: DayKey, week: number, extra: boolean, daily: boolean): SportDayItem {
  const log = sport.logMap.get(logId(day, workout.id))
  const items = itemsFor(workout, week, sport.exerciseMap)
  return { workout, log, items, progress: setProgress(log, items), done: log?.done ?? false, extra, daily }
}

/** The workouts planned for a day, then any others started or done that day. */
export function sportForDay(sport: SportData, settings: Pick<Settings, 'sportPlan' | 'sportStart'>, day: DayKey): SportDayItem[] {
  const week = programWeek(settings.sportStart, day)
  const planned = plannedFor(settings.sportPlan, sport.workoutMap, day, week)
  const weekday = settings.sportPlan.days[weekdayIndex(day)] ?? []
  const items = planned.map((workout) => dayItem(sport, workout, day, week, false, !weekday.some((entry) => entry.workoutId === workout.id && entry.fromWeek <= week)))
  for (const log of sport.logs) {
    if (log.day !== day || planned.some((workout) => workout.id === log.workoutId)) continue
    const workout = sport.workoutMap.get(log.workoutId)
    if (workout && (log.done || log.sets.some((entry) => entry.done))) items.push(dayItem(sport, workout, day, week, true, false))
  }
  return items
}

export function sessionPath(day: DayKey, workoutId: string): string {
  return `/sport/einheit/${day}/${encodeURIComponent(workoutId)}`
}

/** A short line under a workout: what is left or what was done. */
export function describeSportItem(item: SportDayItem, sport: SportData): string {
  const { workout, log, items, progress, done } = item
  if (workout.kind === 'run') {
    if (done && log) {
      const parts = [log.runMinutes ? `${log.runMinutes} Min` : null, log.runKm ? `${log.runKm.toLocaleString('de-DE')} km` : null]
      return parts.filter(Boolean).join(' · ') || 'Erledigt'
    }
    return workout.subtitle ?? 'Lauf eintragen'
  }
  if (items.length === 0) return done ? 'Erledigt' : 'Noch keine Übungen'
  if (progress.done > 0 && !done) return `${progress.done} von ${progress.total} Sätzen`
  if (done) return progress.done > 0 ? `${progress.done} Sätze` : 'Erledigt'
  if (items.length === 1) {
    // The workout is usually named after its only exercise, so the line shows the sets instead.
    const exercise = sport.exerciseMap.get(items[0].exerciseId)
    return exercise?.name === workout.name ? prescription(items[0], exercise.perSide) : (exercise?.name ?? workout.subtitle ?? '')
  }
  return [`${items.length} Übungen`, workout.subtitle].filter(Boolean).join(' · ')
}
