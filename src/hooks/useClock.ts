import { useEffect, useState } from 'react'

/** The current time, updated every `intervalMs` while `enabled` (e.g. every second while a timer runs). */
export function useClock(enabled: boolean, intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!enabled) return
    const tick = () => setNow(new Date())
    // The first tick right away, so a clock that was idle does not show a stale time.
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, intervalMs)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [enabled, intervalMs])
  return now
}
