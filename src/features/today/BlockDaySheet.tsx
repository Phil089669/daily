import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Sheet, SheetButton } from '../../components/Sheet.tsx'
import { fieldLabel, primaryButton, secondaryButton, textInput } from '../../components/styles.ts'
import type { Undo } from '../../data/actions.ts'
import type { BlockChangeRecord, BlockRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { changeBlockOn } from '../../data/planActions.ts'
import { formatDay, parseClock, type DayKey } from '../../domain/day.ts'
import { blockChangeId } from '../../domain/plan.ts'
import { timeValue } from '../plan/format.ts'

type Props = {
  block: BlockRecord | null
  day: DayKey
  changes: BlockChangeRecord[]
  onClose: () => void
  onUndoable: (message: string, undo: Undo) => void
}

/** A block on one day: cancel it, move it, or go to the template. */
export function BlockDaySheet({ block, day, changes, onClose, onUndoable }: Props) {
  const navigate = useNavigate()
  const change = block ? changes.find((candidate) => candidate.id === blockChangeId(block.id, day)) : undefined
  const [editing, setEditing] = useState(false)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  function close() {
    setEditing(false)
    onClose()
  }

  async function run(next: Parameters<typeof changeBlockOn>[3], message: string) {
    if (!block) return
    const undo = await changeBlockOn(store, block.id, day, next, change)
    close()
    onUndoable(message, undo)
  }

  function startEditing() {
    if (!block) return
    setStart(timeValue(change?.startMinute ?? block.startMinute))
    setEnd(timeValue(change?.endMinute ?? block.endMinute))
    setEditing(true)
  }

  const startMinute = parseClock(start)
  const endMinute = parseClock(end)
  const dayText = formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <Sheet open={block !== null} onClose={close} title={block?.title ?? ''}>
      {block && !editing && (
        <div className="space-y-6">
          <div>
            {change?.cancelled ? (
              <SheetButton onClick={() => void run(null, `„${block.title}“ wieder eingeplant`)}>Wieder einplanen</SheetButton>
            ) : (
              <SheetButton onClick={() => void run({ cancelled: true, startMinute: null, endMinute: null }, `„${block.title}“ fällt aus`)}>
                Am {dayText} ausfallen lassen
              </SheetButton>
            )}
            <SheetButton onClick={startEditing}>Nur an diesem Tag verschieben</SheetButton>
            {change && !change.cancelled && (
              <SheetButton onClick={() => void run(null, `„${block.title}“ wie in der Vorlage`)}>Wie in der Vorlage</SheetButton>
            )}
          </div>
          <div>
            <SheetButton
              onClick={() => {
                close()
                navigate(`/planen/block/${block.id}`)
              }}
            >
              Vorlage bearbeiten
            </SheetButton>
          </div>
        </div>
      )}
      {block && editing && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (startMinute === null || endMinute === null) return
            void run({ cancelled: false, startMinute, endMinute }, `„${block.title}“ verschoben`)
          }}
        >
          <p className="mb-4 text-small text-muted">Gilt nur für {dayText}. Die Wochenvorlage bleibt, wie sie ist.</p>
          <div className="mb-6 grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="day-start" className={fieldLabel}>
                Beginn
              </label>
              <input id="day-start" type="time" className={`${textInput} w-full`} value={start} onChange={(event) => setStart(event.target.value)} required />
            </div>
            <div>
              <label htmlFor="day-end" className={fieldLabel}>
                Ende
              </label>
              <input id="day-end" type="time" className={`${textInput} w-full`} value={end} onChange={(event) => setEnd(event.target.value)} required />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={startMinute === null || endMinute === null || startMinute === endMinute}>
              Verschieben
            </button>
            <button type="button" className={secondaryButton} onClick={() => setEditing(false)}>
              Zurück
            </button>
          </div>
        </form>
      )}
    </Sheet>
  )
}
