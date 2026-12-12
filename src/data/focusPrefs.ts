import { useCallback, useState } from 'react'

/** Timer preferences of this device; they do not sync, since each device decides about its own screen and sound. */
export type FocusPrefs = { minutes: number | null; keepAwake: boolean; gong: boolean }

const key = 'daily.focus'
const defaults: FocusPrefs = { minutes: 25, keepAwake: true, gong: true }

export function readFocusPrefs(): FocusPrefs {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<FocusPrefs>
    return {
      minutes: stored.minutes === null || (typeof stored.minutes === 'number' && stored.minutes > 0) ? stored.minutes : defaults.minutes,
      keepAwake: typeof stored.keepAwake === 'boolean' ? stored.keepAwake : defaults.keepAwake,
      gong: typeof stored.gong === 'boolean' ? stored.gong : defaults.gong,
    }
  } catch {
    return defaults
  }
}

export function useFocusPrefs() {
  const [prefs, setPrefs] = useState(readFocusPrefs)
  const update = useCallback((change: Partial<FocusPrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...change }
      localStorage.setItem(key, JSON.stringify(next))
      return next
    })
  }, [])
  return [prefs, update] as const
}
