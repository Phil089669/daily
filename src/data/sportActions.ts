import type { DayKey } from '../domain/day.ts'
import { emptyLog, logId, setProgress, type Exercise, type SetLog, type SportPlan, type Workout, type WorkoutItem, type WorkoutLog } from '../domain/sport.ts'
import type { Undo } from './actions.ts'
import type { ExerciseRecord, WorkoutLogRecord, WorkoutRecord } from './db.ts'
import { saveSetting } from './settings.ts'
import type { Store } from './store.ts'

const clean = (text: string | null) => text?.trim() || null
const lines = (list: string[]) => list.map((line) => line.trim()).filter(Boolean)

export type ExerciseInput = Omit<Exercise, 'id' | 'sortOrder'>

export async function saveExercise(store: Store, existing: ExerciseRecord | undefined, input: ExerciseInput, sortOrder: number): Promise<ExerciseRecord> {
  const record: ExerciseRecord = {
    ...input,
    id: existing?.id ?? crypto.randomUUID(),
    name: input.name.trim(),
    cues: lines(input.cues),
    mistakes: lines(input.mistakes),
    tempo: clean(input.tempo),
    muscles: clean(input.muscles),
    sortOrder: existing?.sortOrder ?? sortOrder,
    updatedAt: existing?.updatedAt ?? '',
    deleted: false,
  }
  const [saved] = await store.save('exercises', [record])
  return saved
}

export async function deleteExercise(store: Store, exercise: ExerciseRecord): Promise<Undo> {
  await store.save('exercises', [{ ...exercise, deleted: true }])
  return async () => {
    await store.save('exercises', [exercise])
  }
}

export type WorkoutInput = Omit<Workout, 'id' | 'sortOrder'>

export async function saveWorkout(store: Store, existing: WorkoutRecord | undefined, input: WorkoutInput, sortOrder: number): Promise<WorkoutRecord> {
  const record: WorkoutRecord = {
    ...input,
    id: existing?.id ?? crypto.randomUUID(),
    name: input.name.trim(),
    subtitle: clean(input.subtitle),
    warmup: clean(input.warmup),
    // A run has no sets.
    items: input.kind === 'run' ? [] : input.items.map((item) => ({ ...item, note: clean(item.note) })),
    sortOrder: existing?.sortOrder ?? sortOrder,
    updatedAt: existing?.updatedAt ?? '',
    deleted: false,
  }
  const [saved] = await store.save('workouts', [record])
  return saved
}

export async function deleteWorkout(store: Store, workout: WorkoutRecord): Promise<Undo> {
  await store.save('workouts', [{ ...workout, deleted: true }])
  return async () => {
    await store.save('workouts', [workout])
  }
}

/**
 * Changes a day's log of a workout, creating it if needed. It starts from the stored log, not from `existing`,
 * so two quick taps never overwrite each other while the screen still shows the older state.
 */
async function changeLog(
  store: Store,
  day: DayKey,
  workoutId: string,
  existing: WorkoutLogRecord | undefined,
  change: (log: WorkoutLog) => Partial<WorkoutLog>,
): Promise<Undo> {
  const stored = await store.db.workoutLogs.get(logId(day, workoutId))
  const current = stored && !stored.deleted ? stored : stored ? undefined : existing
  const before: WorkoutLogRecord = current ?? { ...emptyLog(day, workoutId), updatedAt: stored?.updatedAt ?? '', deleted: false }
  const next: WorkoutLogRecord = { ...before, ...change(before), deleted: false }
  await store.save('workoutLogs', [next])
  return async () => {
    await store.save('workoutLogs', [current ? before : { ...before, deleted: true }])
  }
}

/** Ticks a workout off as a whole (or takes the tick back), e.g. from Heute. */
export function setWorkoutDone(store: Store, day: DayKey, workoutId: string, existing: WorkoutLogRecord | undefined, done: boolean, now = new Date()): Promise<Undo> {
  return changeLog(store, day, workoutId, existing, () => ({ done, doneAt: done ? now.toISOString() : null }))
}

/** Saves one set. Ticking the last open set of the workout finishes it. */
export function saveSet(
  store: Store,
  day: DayKey,
  workoutId: string,
  existing: WorkoutLogRecord | undefined,
  entry: SetLog,
  items: WorkoutItem[],
  now = new Date(),
): Promise<Undo> {
  return changeLog(store, day, workoutId, existing, (log) => {
    const sets = [...log.sets.filter((other) => !(other.exerciseId === entry.exerciseId && other.set === entry.set)), entry]
    const progress = setProgress({ ...log, sets }, items)
    const finished = !log.done && entry.done && progress.total > 0 && progress.done === progress.total
    return finished ? { sets, done: true, doneAt: now.toISOString() } : { sets }
  })
}

export function saveLogNote(store: Store, day: DayKey, workoutId: string, existing: WorkoutLogRecord | undefined, note: string): Promise<Undo> {
  return changeLog(store, day, workoutId, existing, () => ({ note: note.trim() || null }))
}

export type RunInput = { minutes: number | null; km: number | null; pain: number | null; note: string }

/** Logs a run and ticks it off. */
export function saveRun(store: Store, day: DayKey, workoutId: string, existing: WorkoutLogRecord | undefined, run: RunInput, now = new Date()): Promise<Undo> {
  return changeLog(store, day, workoutId, existing, (log) => ({
    runMinutes: run.minutes,
    runKm: run.km,
    pain: run.pain,
    note: run.note.trim() || null,
    done: true,
    doneAt: log.doneAt ?? now.toISOString(),
  }))
}

export async function saveSportPlan(store: Store, plan: SportPlan): Promise<void> {
  await saveSetting(store, 'sportPlan', plan)
}

export async function saveSportStart(store: Store, day: DayKey | null): Promise<void> {
  await saveSetting(store, 'sportStart', day)
}
