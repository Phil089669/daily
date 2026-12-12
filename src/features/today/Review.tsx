import { Angry, Frown, Laugh, Meh, MoonStar, Smile } from 'lucide-react'
import { useState } from 'react'
import { Widget } from '../../components/Widget.tsx'
import type { Undo } from '../../data/actions.ts'
import { updateDay } from '../../data/dayActions.ts'
import type { DayEntryRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import type { DayKey } from '../../domain/day.ts'
import { moodLabels } from '../../domain/dayEntry.ts'

type Props = {
  day: DayKey
  entry: DayEntryRecord | undefined
  isToday: boolean
  onUndoable: (message: string, undo: Undo) => void
}

const faces = [Angry, Frown, Meh, Smile, Laugh]

/** How the day went, in one tap and a sentence. */
export function Review({ day, entry, isToday, onUndoable }: Props) {
  const stored = entry?.note ?? ''
  const [note, setNote] = useState(stored)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const syncKey = `${day}:${stored}`
  const [noteFor, setNoteFor] = useState(syncKey)

  // Take over a note that changed elsewhere (another day, another device), but never while typing.
  if (noteFor !== syncKey && !editing) {
    setNoteFor(syncKey)
    setNote(stored)
  }

  async function rate(mood: number) {
    const next = entry?.mood === mood ? null : mood
    const undo = await updateDay(store, day, entry, { mood: next })
    if (next === null) onUndoable('Stimmung entfernt', undo)
  }

  async function saveNote() {
    setEditing(false)
    if (note.trim() === stored.trim()) return
    await updateDay(store, day, entry, { note })
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
  }

  return (
    <Widget id="review" title={isToday ? 'Tagesrückblick' : 'Rückblick'} icon={MoonStar} color="var(--chart-mood)">
      <p className="mb-3 text-small text-muted">{isToday ? 'Wie war dein Tag?' : 'Wie war der Tag?'}</p>
      <div role="radiogroup" aria-label="Stimmung" className="grid grid-cols-5 gap-2">
        {faces.map((Face, index) => {
          const mood = index + 1
          const selected = entry?.mood === mood
          return (
            <button
              key={mood}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={moodLabels[index]}
              onClick={() => void rate(mood)}
              className={`pressable flex flex-col items-center gap-1 rounded-xl py-2 transition-colors ${selected ? 'bg-mood text-white' : 'bg-fill text-muted'}`}
            >
              <Face size={24} strokeWidth={selected ? 2.3 : 1.9} aria-hidden="true" />
              <span className={`text-[0.65rem] font-semibold ${selected ? 'text-white' : 'text-muted'}`}>{moodLabels[index]}</span>
            </button>
          )
        })}
      </div>
      <label className="mt-3 block">
        <span className="sr-only">Notiz zum Tag</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => void saveNote()}
          rows={3}
          placeholder="Was lief gut? Was nimmst du mit?"
          className="block w-full resize-none rounded-xl bg-fill px-3.5 py-3 text-body placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
        />
      </label>
      <p aria-live="polite" className={`mt-1.5 h-4 px-1 text-caption text-ink transition-opacity ${saved ? 'opacity-100' : 'opacity-0'}`}>
        {saved ? 'Gespeichert' : ''}
      </p>
    </Widget>
  )
}
