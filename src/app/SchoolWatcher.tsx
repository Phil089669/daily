import { useEffect, useRef } from 'react'
import { syncSchool } from '../data/schoolApi.ts'
import { useSchoolData } from '../data/schoolHooks.ts'
import type { SchoolStatus } from '../domain/school.ts'
import { useSession } from './sessionContext.ts'

/** How old the oldest connection's data may get before opening the app fetches again. */
const staleMs = 30 * 60_000
/** A failed or skipped attempt is not repeated sooner than this. */
const retryMs = 5 * 60_000
const checkMs = 5 * 60_000

function oldestSync(status: SchoolStatus): number | null {
  const accounts = [status.untis, status.iserv].filter((account) => account !== null)
  if (accounts.length === 0) return null
  return Math.min(...accounts.map((account) => (account.lastSyncAt ? Date.parse(account.lastSyncAt) : 0)))
}

/** Fetches WebUntis and IServ when the app is opened or comes back and the data is older than half an hour. */
export function SchoolWatcher() {
  const session = useSession()
  const school = useSchoolData()
  const lastAttempt = useRef(0)
  const ready = session.status === 'signedIn' && session.sync !== null && session.firstSyncDone
  const sync = session.status === 'signedIn' ? session.sync : null
  const oldest = school ? oldestSync(school.status) : null

  useEffect(() => {
    if (!ready || oldest === null) return
    const check = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      const now = Date.now()
      if (now - oldest < staleMs || now - lastAttempt.current < retryMs) return
      lastAttempt.current = now
      void syncSchool().then((result) => {
        if (result.ok) sync?.request(0)
      })
    }
    check()
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, checkMs)
    return () => {
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
    }
  }, [ready, oldest, sync])

  return null
}
