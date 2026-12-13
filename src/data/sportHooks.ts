import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import type { ExerciseRecord, WorkoutLogRecord, WorkoutRecord } from './db.ts'
import { db } from './instance.ts'

export type SportData = {
  /** In list order. */
  exercises: ExerciseRecord[]
  exerciseMap: Map<string, ExerciseRecord>
  /** In list order. */
  workouts: WorkoutRecord[]
  workoutMap: Map<string, WorkoutRecord>
  /** Oldest day first. */
  logs: WorkoutLogRecord[]
  logMap: Map<string, WorkoutLogRecord>
}

const byOrder = (a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'de')

/** Exercises, workouts and logs, kept up to date with the local database. Undefined while loading. */
export function useSportData(): SportData | undefined {
  const exercises = useLiveQuery(() => db.exercises.toArray())
  const workouts = useLiveQuery(() => db.workouts.toArray())
  const logs = useLiveQuery(() => db.workoutLogs.toArray())

  return useMemo(() => {
    if (!exercises || !workouts || !logs) return undefined
    const liveExercises = exercises.filter((exercise) => !exercise.deleted).sort(byOrder)
    const liveWorkouts = workouts.filter((workout) => !workout.deleted).sort(byOrder)
    const liveLogs = logs.filter((log) => !log.deleted).sort((a, b) => a.day.localeCompare(b.day))
    return {
      exercises: liveExercises,
      exerciseMap: new Map(liveExercises.map((exercise) => [exercise.id, exercise])),
      workouts: liveWorkouts,
      workoutMap: new Map(liveWorkouts.map((workout) => [workout.id, workout])),
      logs: liveLogs,
      logMap: new Map(liveLogs.map((log) => [log.id, log])),
    }
  }, [exercises, workouts, logs])
}
