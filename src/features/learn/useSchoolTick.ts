import { useState } from 'react'
import { useUndo } from '../../components/undoContext.ts'
import { store } from '../../data/instance.ts'
import { setSchoolDone } from '../../data/schoolActions.ts'
import type { SchoolItem } from '../../domain/school.ts'

/** Ticks homework and tasks off with an undo message; `justTicked` plays the tick animation once. */
export function useSchoolTick() {
  const showUndo = useUndo()
  const [justTicked, setJustTicked] = useState<string | null>(null)

  async function tick(item: SchoolItem, done: boolean) {
    const undo = await setSchoolDone(store, item.id, done)
    setJustTicked(done ? item.id : null)
    showUndo(done ? `„${item.title}“ erledigt` : `„${item.title}“ wieder offen`, undo)
  }

  return { justTicked, tick }
}
