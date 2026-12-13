import Dexie, { type DexieOptions, type EntityTable } from 'dexie'
import type { Habit, HabitEvent } from '../domain/habits.ts'
import type { DayEntry } from '../domain/dayEntry.ts'
import type { FocusSession } from '../domain/focus.ts'
import type { Appointment, Block, BlockChange, Project, Task } from '../domain/plan.ts'
import type { Exercise, Workout, WorkoutLog } from '../domain/sport.ts'
import type { SchoolItem, SchoolMark } from '../domain/school.ts'
import type { CardState, Exam, StudyNode, StudyPack, StudyProgress } from '../domain/learn.ts'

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
/** Written by the edge function only; the app never saves these. */
export type SchoolItemRecord = SchoolItem & SyncFields
export type SchoolMarkRecord = SchoolMark & SyncFields
export type ExamRecord = Exam & SyncFields
export type StudyProgressRecord = StudyProgress & SyncFields
export type CardStateRecord = CardState & SyncFields
/** Written by the learn edge function only; the app never saves these. */
export type StudyPackRecord = StudyPack & SyncFields
export type StudyNodeRecord = StudyNode & SyncFields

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
  schoolItems: SchoolItemRecord
  schoolMarks: SchoolMarkRecord
  exams: ExamRecord
  studyPacks: StudyPackRecord
  studyNodes: StudyNodeRecord
  studyProgress: StudyProgressRecord
  cardStates: CardStateRecord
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
  'schoolItems',
  'schoolMarks',
  'exams',
  'studyPacks',
  'studyNodes',
  'studyProgress',
  'cardStates',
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
  schoolItems!: EntityTable<SchoolItemRecord, 'id'>
  schoolMarks!: EntityTable<SchoolMarkRecord, 'id'>
  exams!: EntityTable<ExamRecord, 'id'>
  studyPacks!: EntityTable<StudyPackRecord, 'id'>
  studyNodes!: EntityTable<StudyNodeRecord, 'id'>
  studyProgress!: EntityTable<StudyProgressRecord, 'id'>
  cardStates!: EntityTable<CardStateRecord, 'id'>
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
    // Lernen: what WebUntis and IServ list, and which of it is ticked off.
    this.version(5).stores({
      schoolItems: 'id, day',
      schoolMarks: 'id',
    })
    // Lernen L2: exams with their plan, the generated material, progress and flashcard memory.
    this.version(6).stores({
      exams: 'id',
      studyPacks: 'id',
      studyNodes: 'id, examId',
      studyProgress: 'id, examId',
      cardStates: 'id, examId, dueAt',
    })
  }

  recordTable<T extends SyncedTable>(table: T): EntityTable<RecordOf[T], 'id'> {
    return this[table] as unknown as EntityTable<RecordOf[T], 'id'>
  }
}
