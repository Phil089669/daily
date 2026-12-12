import type { DayKey } from '../domain/day.ts'
import { blockChangeId, type Appointment, type Block, type Project } from '../domain/plan.ts'
import type { Undo } from './actions.ts'
import type { AppointmentRecord, BlockChangeRecord, BlockRecord, ProjectRecord, RecordOf, SyncedTable, TaskRecord } from './db.ts'
import type { Store } from './store.ts'

/** Saves the records as they were before, so an undo also wins on the other devices. */
function restore<T extends SyncedTable>(store: Store, table: T, records: RecordOf[T][]): Undo {
  return async () => {
    await store.save(table, records)
  }
}

export type BlockInput = Omit<Block, 'id'>

export async function saveBlock(store: Store, existing: BlockRecord | undefined, input: BlockInput): Promise<void> {
  await store.save('blocks', [{ ...input, id: existing?.id ?? crypto.randomUUID(), title: input.title.trim(), updatedAt: '', deleted: false }])
}

export async function deleteBlock(store: Store, block: BlockRecord): Promise<Undo> {
  await store.save('blocks', [{ ...block, deleted: true }])
  return restore(store, 'blocks', [block])
}

export type DayChange = { cancelled: boolean; startMinute: number | null; endMinute: number | null }

/** Changes a block on one day only; `null` brings back the template. */
export async function changeBlockOn(
  store: Store,
  blockId: string,
  day: DayKey,
  change: DayChange | null,
  existing: BlockChangeRecord | undefined,
): Promise<Undo> {
  const id = blockChangeId(blockId, day)
  const before: BlockChangeRecord = existing ?? { id, blockId, day, cancelled: false, startMinute: null, endMinute: null, updatedAt: '', deleted: true }
  await store.save('blockChanges', [change ? { id, blockId, day, ...change, updatedAt: '', deleted: false } : { ...before, deleted: true }])
  return restore(store, 'blockChanges', [before])
}

export type AppointmentInput = Omit<Appointment, 'id'>

export async function saveAppointment(store: Store, existing: AppointmentRecord | undefined, input: AppointmentInput): Promise<void> {
  await store.save('appointments', [
    {
      ...input,
      id: existing?.id ?? crypto.randomUUID(),
      title: input.title.trim(),
      note: input.note?.trim() || null,
      warnDays: [...new Set(input.warnDays)].sort((a, b) => b - a),
      updatedAt: '',
      deleted: false,
    },
  ])
}

export async function deleteAppointment(store: Store, appointment: AppointmentRecord): Promise<Undo> {
  await store.save('appointments', [{ ...appointment, deleted: true }])
  return restore(store, 'appointments', [appointment])
}

export type ProjectInput = Omit<Project, 'id' | 'sortOrder' | 'archived'>

export async function saveProject(store: Store, existing: ProjectRecord | undefined, input: ProjectInput, sortOrder: number): Promise<ProjectRecord> {
  const [saved] = await store.save('projects', [
    {
      archived: false,
      sortOrder,
      ...existing,
      ...input,
      id: existing?.id ?? crypto.randomUUID(),
      name: input.name.trim(),
      updatedAt: '',
      deleted: false,
    },
  ])
  return saved
}

/** Deletes the project with its tasks. Blocks and appointments stay, without the project. */
export async function deleteProject(store: Store, project: ProjectRecord, tasks: TaskRecord[]): Promise<Undo> {
  const own = tasks.filter((task) => task.projectId === project.id)
  await store.save('projects', [{ ...project, deleted: true }])
  await store.save('tasks', own.map((task) => ({ ...task, deleted: true })))
  return async () => {
    await store.save('projects', [project])
    await store.save('tasks', own)
  }
}

/** New tasks go to the end of the list unless a place is given. */
export async function addTask(store: Store, projectId: string | null, title: string, sortOrder = Date.now()): Promise<TaskRecord> {
  const [saved] = await store.save('tasks', [
    { id: crypto.randomUUID(), projectId, title: title.trim(), done: false, doneAt: null, sortOrder, updatedAt: '', deleted: false },
  ])
  return saved
}

export async function setTaskDone(store: Store, task: TaskRecord, done: boolean, now = new Date()): Promise<Undo> {
  await store.save('tasks', [{ ...task, done, doneAt: done ? now.toISOString() : null }])
  return restore(store, 'tasks', [task])
}

export async function renameTask(store: Store, task: TaskRecord, title: string): Promise<void> {
  await store.save('tasks', [{ ...task, title: title.trim() }])
}

export async function deleteTask(store: Store, task: TaskRecord): Promise<Undo> {
  await store.save('tasks', [{ ...task, deleted: true }])
  return restore(store, 'tasks', [task])
}
