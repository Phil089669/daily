import { useState } from 'react'

const prefix = 'daily.pane.'

function readPane(page: string): string | null {
  try {
    return sessionStorage.getItem(prefix + page)
  } catch {
    return null
  }
}

/**
 * The tab a page shows on phones. It is kept for the session, so leaving the page and coming back lands on the
 * same tab, while a fresh start opens the first one. A remembered tab the page no longer offers falls back to the
 * first, e.g. "Aufgaben" on a past day.
 */
export function usePane<T extends string>(page: string, panes: readonly T[]): [T, (pane: T) => void] {
  const [stored, setStored] = useState(() => readPane(page))
  const pane = panes.find((candidate) => candidate === stored) ?? panes[0]
  function select(next: T) {
    setStored(next)
    try {
      sessionStorage.setItem(prefix + page, next)
    } catch {
      // Private mode without storage: the tab still switches, it is just not remembered.
    }
  }
  return [pane, select]
}
