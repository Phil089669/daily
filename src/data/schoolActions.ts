import type { Undo } from './actions.ts'
import type { SchoolMarkRecord } from './db.ts'
import type { Store } from './store.ts'

/** Ticks a homework or task off (or on again). The tick lives in Daily; Untis and IServ stay as they are. */
export async function setSchoolDone(store: Store, itemId: string, done: boolean): Promise<Undo> {
  const before = await store.db.schoolMarks.get(itemId)
  const next: SchoolMarkRecord = { id: itemId, done, doneAt: done ? new Date().toISOString() : null, updatedAt: before?.updatedAt ?? '', deleted: false }
  await store.save('schoolMarks', [next])
  return async () => {
    await store.save('schoolMarks', [before && !before.deleted ? before : { ...next, done: false, doneAt: null, deleted: true }])
  }
}
