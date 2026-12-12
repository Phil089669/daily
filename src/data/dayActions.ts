import type { DayKey } from '../domain/day.ts'
import { emptyDayEntry, maxTop, type DayEntry } from '../domain/dayEntry.ts'
import { isOverdue, naturalEnd } from '../domain/focus.ts'
import type { Undo } from './actions.ts'
import type { DayEntryRecord, FocusSessionRecord } from './db.ts'
import type { Store } from './store.ts'

export type FocusStart = { day: DayKey; plannedMinutes: number | null; projectId: string | null; label: string | null }

/** Starts a session; one that still runs is stopped first, so there is only ever one. */
export async function startFocus(store: Store, running: FocusSessionRecord[], start: FocusStart, now = new Date()): Promise<FocusSessionRecord> {
  const stopped = running.map((session) => ({ ...session, endedAt: endOf(session, now).toISOString() }))
  const fresh: FocusSessionRecord = {
    id: crypto.randomUUID(),
    ...start,
    label: start.label?.trim() || null,
    startedAt: now.toISOString(),
    endedAt: null,
    updatedAt: '',
    deleted: false,
  }
  const saved = await store.save('focusSessions', [...stopped, fresh])
  return saved[saved.length - 1]
}

function endOf(session: FocusSessionRecord, now: Date): Date {
  const natural = naturalEnd(session)
  return now < natural ? now : natural
}

/** Stops the session now; a timer that already ran out keeps its planned length. */
export async function stopFocus(store: Store, session: FocusSessionRecord, now = new Date()): Promise<void> {
  if (session.endedAt) return
  await store.save('focusSessions', [{ ...session, endedAt: endOf(session, now).toISOString() }])
}

/** Closes sessions whose time ran out while nobody looked. Returns the ones it closed. */
export async function closeOverdue(store: Store, sessions: FocusSessionRecord[], now = new Date()): Promise<FocusSessionRecord[]> {
  const overdue = sessions.filter((session) => isOverdue(session, now))
  if (overdue.length === 0) return []
  await store.save(
    'focusSessions',
    overdue.map((session) => ({ ...session, endedAt: naturalEnd(session).toISOString() })),
  )
  return overdue
}

export async function deleteFocus(store: Store, session: FocusSessionRecord): Promise<Undo> {
  await store.save('focusSessions', [{ ...session, deleted: true }])
  return async () => {
    await store.save('focusSessions', [session])
  }
}

/** Changes some fields of a day's entry, creating it if needed. */
export async function updateDay(store: Store, day: DayKey, existing: DayEntryRecord | undefined, change: Partial<Omit<DayEntry, 'id'>>): Promise<Undo> {
  const before: DayEntryRecord = existing ?? { ...emptyDayEntry(day), updatedAt: '', deleted: false }
  const next: DayEntryRecord = { ...before, ...change, id: day, deleted: false }
  if (next.note !== null) next.note = next.note.trim() || null
  next.top = [...new Set(next.top)].slice(0, maxTop)
  await store.save('dayEntries', [next])
  return async () => {
    await store.save('dayEntries', [before])
  }
}
