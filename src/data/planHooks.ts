import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import type { AppointmentRecord, BlockChangeRecord, BlockRecord, ProjectRecord, TaskRecord } from './db.ts'
import { db } from './instance.ts'

export type PlanData = {
  /** In display order, including ended and archived ones. */
  projects: ProjectRecord[]
  tasks: TaskRecord[]
  blocks: BlockRecord[]
  changes: BlockChangeRecord[]
  appointments: AppointmentRecord[]
}

const alive = <T extends { deleted: boolean }>(records: T[]) => records.filter((record) => !record.deleted)

/** Everything the plan screens need, kept up to date with the local database. Undefined while loading. */
export function usePlanData(): PlanData | undefined {
  const projects = useLiveQuery(() => db.projects.toArray())
  const tasks = useLiveQuery(() => db.tasks.toArray())
  const blocks = useLiveQuery(() => db.blocks.toArray())
  const changes = useLiveQuery(() => db.blockChanges.toArray())
  const appointments = useLiveQuery(() => db.appointments.toArray())

  return useMemo(() => {
    if (!projects || !tasks || !blocks || !changes || !appointments) return undefined
    return {
      projects: alive(projects).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'de')),
      tasks: alive(tasks).sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, 'de')),
      blocks: alive(blocks).sort((a, b) => a.startMinute - b.startMinute),
      changes: alive(changes),
      appointments: alive(appointments).sort((a, b) => a.day.localeCompare(b.day) || (a.startMinute ?? -1) - (b.startMinute ?? -1)),
    }
  }, [projects, tasks, blocks, changes, appointments])
}
