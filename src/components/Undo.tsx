import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import type { Undo } from '../data/actions.ts'
import { UndoContext } from './undoContext.ts'

type Entry = { id: number; message: string; undo: Undo; path: string }

const visibleMs = 5_000

export function UndoProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [entry, setEntry] = useState<Entry | null>(null)

  useEffect(() => {
    if (!entry) return
    const timer = setTimeout(() => setEntry(null), visibleMs)
    return () => clearTimeout(timer)
  }, [entry])

  const show = useCallback(
    (message: string, undo: Undo) => setEntry({ id: Date.now(), message, undo, path: pathname }),
    [pathname],
  )
  // The bar belongs to the page where the action happened.
  const visible = entry !== null && entry.path === pathname

  return (
    <UndoContext value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-20 mx-auto max-w-md md:bottom-6"
      >
        {visible && (
          <div
            key={entry.id}
            className="material toast-in pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border-[0.5px] border-rule py-1 pr-1 pl-4 shadow-[0_0.5rem_2rem_rgb(0_0_0/0.25)]"
          >
            <span className="truncate text-small">{entry.message}</span>
            <button
              type="button"
              className="pressable h-11 shrink-0 rounded-xl px-3 font-semibold text-accent"
              onClick={() => {
                setEntry(null)
                void entry.undo()
              }}
            >
              Rückgängig
            </button>
          </div>
        )}
      </div>
    </UndoContext>
  )
}
