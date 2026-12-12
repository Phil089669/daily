import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import type { DayKey } from '../domain/day.ts'
import type { DayEntryRecord, FocusSessionRecord } from './db.ts'
import { db } from './instance.ts'

export type DayData = {
  /** Oldest first. */
  sessions: FocusSessionRecord[]
  /** Sessions without an end, normally at most one. */
  open: FocusSessionRecord[]
  entries: Map<DayKey, DayEntryRecord>
}

/** Focus sessions and day entries, kept up to date with the local database. Undefined while loading. */
export function useDayData(): DayData | undefined {
  const sessions = useLiveQuery(() => db.focusSessions.toArray())
  const entries = useLiveQuery(() => db.dayEntries.toArray())

  return useMemo(() => {
    if (!sessions || !entries) return undefined
    const live = sessions.filter((session) => !session.deleted).sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    return {
      sessions: live,
      open: live.filter((session) => session.endedAt === null),
      entries: new Map(entries.filter((entry) => !entry.deleted).map((entry) => [entry.id, entry])),
    }
  }, [sessions, entries])
}
