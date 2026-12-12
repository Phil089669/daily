import { useEffect, useMemo, useRef } from 'react'
import { closeOverdue } from '../data/dayActions.ts'
import { useDayData } from '../data/dayHooks.ts'
import { readFocusPrefs } from '../data/focusPrefs.ts'
import { store } from '../data/instance.ts'
import { isOverdue, naturalEnd } from '../domain/focus.ts'
import { useClock } from '../hooks/useClock.ts'
import { useWakeLock } from '../hooks/useWakeLock.ts'
import { playGong } from '../lib/gong.ts'

/** A timer that just ran out rings; one that ran out while the app was closed is closed silently. */
const ringWithinMs = 10_000

/**
 * Runs on every page while a focus session is open: closes timers whose time is up, plays the gong at the end and
 * keeps the screen on if that is wanted.
 */
export function FocusWatcher() {
  const data = useDayData()
  const open = useMemo(() => data?.open ?? [], [data])
  const now = useClock(open.length > 0)
  const closing = useRef(new Set<string>())
  const prefs = readFocusPrefs()

  useWakeLock(open.length > 0 && prefs.keepAwake)

  useEffect(() => {
    const due = open.filter((session) => isOverdue(session, now) && !closing.current.has(session.id))
    if (due.length === 0) return
    for (const session of due) closing.current.add(session.id)
    const ring = due.some((session) => now.getTime() - naturalEnd(session).getTime() < ringWithinMs)
    if (ring && prefs.gong && document.visibilityState === 'visible') playGong()
    void closeOverdue(store, due, now)
  }, [open, now, prefs.gong])

  return null
}
