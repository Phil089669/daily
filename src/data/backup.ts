import { z } from 'zod'
import { blockKinds, colorNames } from '../domain/plan.ts'
import type { DailyDb, RecordOf, SyncedTable } from './db.ts'
import type { Store } from './store.ts'
import { serverSettings } from './settings.ts'

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const minute = z.number().int().min(0).max(1439)

const frequency = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({ type: z.literal('weekdays'), days: z.array(z.number().int().min(0).max(6)) }),
  z.object({ type: z.literal('perWeek'), times: z.number().int().min(1).max(7) }),
  z.object({ type: z.literal('paused') }),
])

const category = z.object({ id: z.string(), name: z.string(), sortOrder: z.number() })

const habit = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  categoryId: z.string().nullable(),
  schedules: z
    .array(z.object({ from: dayKey, frequency, target: z.number().int().min(1), unit: z.string().nullable() }))
    .min(1),
  sortOrder: z.number(),
  archived: z.boolean(),
  system: z.string().nullable(),
})

const habitEvent = z.object({
  id: z.string(),
  habitId: z.string(),
  day: dayKey,
  type: z.enum(['add', 'skip']),
  amount: z.number().int(),
  createdAt: z.string(),
  source: z.enum(['app', 'api']),
})

const setting = z.object({ id: z.string(), value: z.json() })

const kind = z.enum(blockKinds)

const project = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: z.enum(colorNames).default('blue'),
  activeUntil: dayKey.nullable().default(null),
  sortOrder: z.number().default(0),
  archived: z.boolean().default(false),
})

const task = z.object({
  id: z.string().min(1),
  projectId: z.string().nullable().default(null),
  title: z.string().min(1),
  done: z.boolean().default(false),
  doneAt: z.string().nullable().default(null),
  sortOrder: z.number().default(0),
})

const block = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  kind: kind.default('other'),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1),
  startMinute: minute,
  endMinute: minute,
  projectId: z.string().nullable().default(null),
  validFrom: dayKey.nullable().default(null),
  validUntil: dayKey.nullable().default(null),
})

const blockChange = z.object({
  id: z.string(),
  blockId: z.string(),
  day: dayKey,
  cancelled: z.boolean(),
  startMinute: minute.nullable(),
  endMinute: minute.nullable(),
})

const appointment = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  day: dayKey,
  startMinute: minute.nullable().default(null),
  endMinute: minute.nullable().default(null),
  kind: kind.default('other'),
  projectId: z.string().nullable().default(null),
  deadline: z.boolean().default(false),
  warnDays: z.array(z.number().int().min(0).max(365)).default([7, 1]),
  note: z.string().nullable().default(null),
})

const focusSession = z.object({
  id: z.string().min(1),
  day: dayKey,
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  plannedMinutes: z.number().int().min(1).max(600).nullable(),
  projectId: z.string().nullable(),
  label: z.string().nullable(),
})

const dayEntry = z.object({
  id: dayKey,
  mood: z.number().int().min(1).max(5).nullable(),
  note: z.string().nullable(),
  top: z.array(z.string()).max(3),
  screenMinutes: z.number().int().min(0).max(1440).nullable(),
})

const exercise = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  media: z
    .string()
    .regex(/^(photo|figure):[a-z0-9-]+$/)
    .nullable(),
  cues: z.array(z.string()),
  mistakes: z.array(z.string()),
  tempo: z.string().nullable(),
  muscles: z.string().nullable(),
  weighted: z.boolean(),
  perSide: z.enum(['Bein', 'Seite']).nullable(),
  sortOrder: z.number(),
})

const workoutItem = z.object({
  exerciseId: z.string().min(1),
  sets: z.number().int().min(1).max(50),
  reps: z.number().min(0),
  repsMax: z.number().min(0).nullable(),
  measure: z.enum(['reps', 'seconds', 'distance']),
  restSeconds: z.number().int().min(0).max(3600),
  fromWeek: z.number().int().min(1),
  early: z.object({ untilWeek: z.number().int().min(1), sets: z.number().int().min(1) }).nullable(),
  next: z.object({ atReps: z.number(), text: z.string() }).nullable(),
  note: z.string().nullable(),
})

const workout = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['sets', 'run']),
  subtitle: z.string().nullable(),
  warmup: z.string().nullable(),
  warmupIds: z.array(z.string()),
  items: z.array(workoutItem),
  sortOrder: z.number(),
})

const workoutLog = z.object({
  id: z.string().min(1),
  day: dayKey,
  workoutId: z.string().min(1),
  done: z.boolean(),
  doneAt: z.string().nullable(),
  sets: z.array(
    z.object({
      exerciseId: z.string(),
      set: z.number().int().min(0),
      reps: z.number().nullable(),
      kg: z.number().nullable(),
      done: z.boolean(),
    }),
  ),
  note: z.string().nullable(),
  runMinutes: z.number().int().min(0).max(1440).nullable(),
  runKm: z.number().min(0).max(500).nullable(),
  pain: z.number().int().min(0).max(10).nullable(),
})

const schoolMark = z.object({
  id: z.string().min(1),
  done: z.boolean(),
  doneAt: z.string().nullable(),
})

export const backupSchema = z.object({
  app: z.literal('daily'),
  // Older versions lack the later tables; importing them leaves those tables as they are.
  version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  exportedAt: z.string(),
  categories: z.array(category),
  habits: z.array(habit),
  habitEvents: z.array(habitEvent),
  settings: z.array(setting),
  projects: z.array(project).optional(),
  tasks: z.array(task).optional(),
  blocks: z.array(block).optional(),
  blockChanges: z.array(blockChange).optional(),
  appointments: z.array(appointment).optional(),
  focusSessions: z.array(focusSession).optional(),
  dayEntries: z.array(dayEntry).optional(),
  exercises: z.array(exercise).optional(),
  workouts: z.array(workout).optional(),
  workoutLogs: z.array(workoutLog).optional(),
  // What WebUntis and IServ list is fetched again by the server; only the ticks are the user's own.
  schoolMarks: z.array(schoolMark).optional(),
})

export type Backup = z.infer<typeof backupSchema>

/**
 * Plan data written by hand (e.g. from a private project list), added to what is there.
 * Records with the same id are replaced, so importing the file again updates instead of duplicating.
 */
export const planFileSchema = z.object({
  app: z.literal('daily'),
  kind: z.literal('plan'),
  projects: z.array(project).default([]),
  tasks: z.array(task).default([]),
  blocks: z.array(block).default([]),
  appointments: z.array(appointment).default([]),
})

export type PlanFile = z.infer<typeof planFileSchema>

type BackupTable = Exclude<keyof Backup, 'app' | 'version' | 'exportedAt'> & SyncedTable

const backupTables: BackupTable[] = [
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
  'schoolMarks',
]

function withoutSyncFields<T extends { updatedAt: string; deleted: boolean }>(record: T): Omit<T, 'updatedAt' | 'deleted'> {
  const { updatedAt: _updatedAt, deleted: _deleted, ...rest } = record
  return rest
}

function live<T extends { updatedAt: string; deleted: boolean }>(records: T[]): Omit<T, 'updatedAt' | 'deleted'>[] {
  return records.filter((record) => !record.deleted).map(withoutSyncFields)
}

/** Everything that is not deleted; events of deleted habits are left out. */
export async function exportBackup(db: DailyDb, now = new Date()): Promise<Backup> {
  const [
    categories,
    habits,
    habitEvents,
    settings,
    projects,
    tasks,
    blocks,
    blockChanges,
    appointments,
    focusSessions,
    dayEntries,
    exercises,
    workouts,
    workoutLogs,
    schoolMarks,
  ] = await Promise.all([
    db.categories.toArray(),
    db.habits.toArray(),
    db.habitEvents.toArray(),
    db.settings.toArray(),
    db.projects.toArray(),
    db.tasks.toArray(),
    db.blocks.toArray(),
    db.blockChanges.toArray(),
    db.appointments.toArray(),
    db.focusSessions.toArray(),
    db.dayEntries.toArray(),
    db.exercises.toArray(),
    db.workouts.toArray(),
    db.workoutLogs.toArray(),
    db.schoolMarks.toArray(),
  ])
  const liveHabits = habits.filter((record) => !record.deleted)
  const habitIds = new Set(liveHabits.map((record) => record.id))
  return {
    app: 'daily',
    version: 5,
    exportedAt: now.toISOString(),
    categories: live(categories),
    habits: liveHabits.map(withoutSyncFields),
    habitEvents: habitEvents.filter((record) => !record.deleted && habitIds.has(record.habitId)).map(withoutSyncFields),
    settings: live(settings).filter((record) => !serverSettings.has(record.id)) as Backup['settings'],
    projects: live(projects),
    tasks: live(tasks),
    blocks: live(blocks),
    blockChanges: live(blockChanges),
    appointments: live(appointments),
    focusSessions: live(focusSessions),
    dayEntries: live(dayEntries),
    exercises: live(exercises),
    workouts: live(workouts),
    workoutLogs: live(workoutLogs),
    schoolMarks: live(schoolMarks),
  }
}

export class BackupError extends Error {}

export type ImportFile = { type: 'backup'; backup: Backup } | { type: 'plan'; plan: PlanFile }

/** A full backup or a plan file. */
export function parseImportFile(text: string): ImportFile {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new BackupError('Die Datei ist kein gültiges JSON.')
  }
  if (typeof json === 'object' && json !== null && (json as { kind?: unknown }).kind === 'plan') {
    const result = planFileSchema.safeParse(json)
    if (!result.success) {
      const issue = result.error.issues[0]
      throw new BackupError(`Die Plan-Datei ist fehlerhaft (${issue.path.join('.')}: ${issue.message}).`)
    }
    return { type: 'plan', plan: result.data }
  }
  const result = backupSchema.safeParse(json)
  if (!result.success) throw new BackupError('Die Datei ist kein Daily-Backup oder beschädigt.')
  return { type: 'backup', backup: result.data }
}

export function parseBackup(text: string): Backup {
  const file = parseImportFile(text)
  if (file.type !== 'backup') throw new BackupError('Die Datei ist kein Daily-Backup oder beschädigt.')
  return file.backup
}

/** Replaces all data with the backup. Fresh timestamps make the backup win on every device after the next sync. */
export async function importBackup(store: Store, backup: Backup): Promise<void> {
  const { db } = store
  const tables = backupTables.filter((table) => backup[table] !== undefined)
  await db.transaction('rw', [...tables.map((table) => db.recordTable(table)), db.outbox], async () => {
    for (const table of tables) {
      const ownedByServer = (id: string) => table === 'settings' && serverSettings.has(id)
      const incoming = (backup[table] as Omit<RecordOf[typeof table], 'updatedAt' | 'deleted'>[]).filter((record) => !ownedByServer(record.id))
      const keep = new Set(incoming.map((record) => record.id))
      const existing = await db.recordTable(table).toArray()
      const removed = existing
        .filter((record) => !record.deleted && !keep.has(record.id) && !ownedByServer(record.id))
        .map((record) => ({ ...record, deleted: true }))
      const added = incoming.map((record) => ({ ...record, updatedAt: '', deleted: false }))
      await store.save(table, [...removed, ...added] as never)
    }
  })
}

/** Adds or updates the records of a plan file; nothing else changes. */
export async function importPlan(store: Store, plan: PlanFile): Promise<void> {
  const { db } = store
  const tables = ['projects', 'tasks', 'blocks', 'appointments'] as const
  await db.transaction('rw', [...tables.map((table) => db.recordTable(table)), db.outbox], async () => {
    for (const table of tables) {
      await store.save(table, plan[table].map((record) => ({ ...record, updatedAt: '', deleted: false })) as never)
    }
  })
}

export function describePlanFile(plan: PlanFile): string {
  const parts = [
    [plan.projects.length, 'Projekt', 'Projekte'],
    [plan.blocks.length, 'Block', 'Blöcke'],
    [plan.appointments.length, 'Termin', 'Termine'],
    [plan.tasks.length, 'Aufgabe', 'Aufgaben'],
  ] as const
  return parts
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
    .join(', ')
}
