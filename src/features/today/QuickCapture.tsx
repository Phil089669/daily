import { Plus, Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Undo } from '../../data/actions.ts'
import { updateDay } from '../../data/dayActions.ts'
import type { DayEntryRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { addTask, deleteTask } from '../../data/planActions.ts'
import type { DayKey } from '../../domain/day.ts'
import { maxTop } from '../../domain/dayEntry.ts'

type Props = {
  day: DayKey
  entry: DayEntryRecord | undefined
  onUndoable: (message: string, undo: Undo) => void
}

/** Get a thought out of your head in one line: it becomes a task, with the star also one of today's top three. */
export function QuickCapture({ day, entry, onUndoable }: Props) {
  const [title, setTitle] = useState('')
  const [important, setImportant] = useState(false)
  const topFull = (entry?.top.length ?? 0) >= maxTop

  async function submit(event: FormEvent) {
    event.preventDefault()
    const text = title.trim()
    if (text === '') return
    const task = await addTask(store, null, text)
    const undoTop = important && !topFull ? await updateDay(store, day, entry, { top: [...(entry?.top ?? []), task.id] }) : null
    setTitle('')
    setImportant(false)
    onUndoable(undoTop ? `„${text}“ ist wichtig heute` : `„${text}“ notiert`, async () => {
      await undoTop?.()
      await deleteTask(store, task)
    })
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="card flex h-13 items-center gap-2 rounded-[1.375rem] pr-1.5 pl-4">
      <Plus size={20} aria-hidden="true" className="shrink-0 text-accent" />
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Schnell notieren …"
        aria-label="Schnell notieren: neue Aufgabe"
        enterKeyHint="done"
        className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted"
      />
      <button
        type="button"
        onClick={() => setImportant(!important)}
        disabled={topFull}
        aria-pressed={important}
        aria-label="Auch zu „Wichtig heute“"
        title={topFull ? '„Wichtig heute“ ist voll' : 'Auch zu „Wichtig heute“'}
        className={`pressable grid size-10 shrink-0 place-items-center rounded-full disabled:opacity-30 ${important ? 'text-top' : 'text-muted'}`}
      >
        <Star size={19} fill={important ? 'currentColor' : 'none'} />
      </button>
      {title.trim() !== '' && (
        <button type="submit" className="pressable fade-in h-10 shrink-0 rounded-xl bg-accent px-3.5 text-small font-semibold text-white">
          Sichern
        </button>
      )}
    </form>
  )
}
