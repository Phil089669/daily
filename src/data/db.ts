import Dexie, { type DexieOptions, type EntityTable } from 'dexie'
import type { Habit, HabitEvent } from '../domain/habits.ts'
import type { DayEntry } from '../domain/dayEntry.ts'
import type { FocusSession } from '../domain/focus.ts'
import type { Appointment, Block, BlockChange, Project, Task } from '../domain/plan.ts'
import type { Exercise, Workout, WorkoutLog } from '../domain/sport.ts'

/** On every synced record: when it last changed (the newer change wins) and whether it is deleted. */
export type SyncFields = { updatedAt: string; deleted: boolean }

export type Category = { id: string; name: string; sortOrder: number }

export type CategoryRecord = Category & SyncFields
export type HabitRecord = Habit & SyncFields
export type HabitEventRecord = HabitEvent & SyncFields & { source: 'app' | 'api' }
export type SettingRecord = SyncFields & { id: string; value: unknown }
export type ProjectRecord = Project & SyncFields
export type TaskRecord = Task & SyncFields
export type BlockRecord = Block & SyncFields
export type BlockChangeRecord = BlockChange & SyncFields
export type AppointmentRecord = Appointment & SyncFields
export type FocusSessionRecord = FocusSession & SyncFields
export type DayEntryRecord = DayEntry & SyncFields
export type ExerciseRecord = Exercise & SyncFields
export type WorkoutRecord = Workout & SyncFields
export type WorkoutLogRecord = WorkoutLog & SyncFields

export type RecordOf = {
  categories: CategoryRecord
  habits: HabitRecord
  habitEvents: HabitEventRecord
  settings: SettingRecord
  projects: ProjectRecord
  tasks: TaskRecord
  blocks: BlockRecord
  blockChanges: BlockChangeRecord
  appointments: AppointmentRecord
  focusSessions: FocusSessionRecord
  dayEntries: DayEntryRecord
  exercises: ExerciseRecord
  workouts: WorkoutRecord
  workoutLogs: WorkoutLogRecord
}

export type SyncedTable = keyof RecordOf

export const syncedTables: SyncedTable[] = [
  'categories',
  'habits',
  'habitEvents',
  'settings',
  'projects',
  'tasks',
  'blocks',
  'blockChanges',
  'appointments',
  'focusSessions',
  'dayEntries',
  'exercises',
  'workouts',
  'workoutLogs',
]

/** A locally changed record that still has to be uploaded. */
export type OutboxEntry = { key: string; table: SyncedTable; id: string; updatedAt: string }

export type MetaEntry = { key: string; value: unknown }

export function outboxKey(table: SyncedTable, id: string): string {
  return `${table}:${id}`
}

export class DailyDb extends Dexie {
  categories!: EntityTable<CategoryRecord, 'id'>
  habits!: EntityTable<HabitRecord, 'id'>
  habitEvents!: EntityTable<HabitEventRecord, 'id'>
  settings!: EntityTable<SettingRecord, 'id'>
  projects!: EntityTable<ProjectRecord, 'id'>
  tasks!: EntityTable<TaskRecord, 'id'>
  blocks!: EntityTable<BlockRecord, 'id'>
  blockChanges!: EntityTable<BlockChangeRecord, 'id'>
  appointments!: EntityTable<AppointmentRecord, 'id'>
  focusSessions!: EntityTable<FocusSessionRecord, 'id'>
  dayEntries!: EntityTable<DayEntryRecord, 'id'>
  exercises!: EntityTable<ExerciseRecord, 'id'>
  workouts!: EntityTable<WorkoutRecord, 'id'>
  workoutLogs!: EntityTable<WorkoutLogRecord, 'id'>
  outbox!: EntityTable<OutboxEntry, 'key'>
  meta!: EntityTable<MetaEntry, 'key'>

  constructor(name = 'daily', options?: DexieOptions) {
    super(name, options)
    this.version(1).stores({
      categories: 'id',
      habits: 'id, slug',
      habitEvents: 'id, [habitId+day], day',
      settings: 'id',
      outbox: 'key',
      meta: 'key',
    })
    // Phase 2: the day plan.
    this.version(2).stores({
      projects: 'id',
      tasks: 'id, projectId',
      blocks: 'id',
      blockChanges: 'id, day',
      appointments: 'id, day',
    })
    // Focus timer, top three, evening review and screen time.
    this.version(3).stores({
      focusSessions: 'id, day',
      dayEntries: 'id',
    })
    // Sport: exercises, workouts and what was done on each day.
    this.version(4).stores({
      exercises: 'id',
      workouts: 'id',
      workoutLogs: 'id, day',
    })
  }

  recordTable<T extends SyncedTable>(table: T): EntityTable<RecordOf[T], 'id'> {
    return this[table] as unknown as EntityTable<RecordOf[T], 'id'>
  }
}
