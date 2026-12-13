import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { parseSchoolStatus, type SchoolMark, type SchoolStatus } from '../domain/school.ts'
import type { SchoolItemRecord } from './db.ts'
import { db } from './instance.ts'

export type SchoolData = {
  items: SchoolItemRecord[]
  marks: Map<string, SchoolMark>
  status: SchoolStatus
}

/** What WebUntis and IServ list, the ticks and the connection state. Undefined while loading. */
export function useSchoolData(): SchoolData | undefined {
  const items = useLiveQuery(() => db.schoolItems.toArray())
  const marks = useLiveQuery(() => db.schoolMarks.toArray())
  const status = useLiveQuery(async () => (await db.settings.get('schoolStatus')) ?? null)

  return useMemo(() => {
    if (!items || !marks || status === undefined) return undefined
    return {
      items: items.filter((item) => !item.deleted),
      marks: new Map(marks.filter((mark) => !mark.deleted).map((mark) => [mark.id, mark])),
      status: parseSchoolStatus(status && !status.deleted ? status.value : null),
    }
  }, [items, marks, status])
}
