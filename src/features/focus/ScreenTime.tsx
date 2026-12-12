import { ChevronLeft, ChevronRight, Smartphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { BarChart } from '../../components/charts/BarChart.tsx'
import { iconButton } from '../../components/styles.ts'
import { useUndo } from '../../components/undoContext.ts'
import { Widget } from '../../components/Widget.tsx'
import { updateDay } from '../../data/dayActions.ts'
import type { DayEntryRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { addDays, formatDay, type DayKey } from '../../domain/day.ts'
import { average, dailyValues, rollingAverage } from '../../domain/dayEntry.ts'
import { shortMinutes } from '../../domain/focus.ts'
import { dayDatum, lastDays, minuteTick } from '../stats/series.ts'

type Props = {
  entries: Map<DayKey, DayEntryRecord>
  today: DayKey
  goalMinutes: number
}

const numberField =
  'h-12 w-full rounded-xl bg-fill px-3 text-center text-title font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-accent'

/** Screen time read off the phone, entered for yesterday by default since today is not over yet. */
export function ScreenTime({ entries, today, goalMinutes }: Props) {
  const [day, setDay] = useState(() => addDays(today, -1))
  const entry = entries.get(day)
  const [hours, setHours] = useState('')
  const [minutes, setMinutes] = useState('')
  const [shownFor, setShownFor] = useState<string | null>(null)
  const showUndo = useUndo()

  // Fill the fields with what is stored whenever another day is picked.
  const stateKey = `${day}:${entry?.screenMinutes ?? ''}`
  if (shownFor !== stateKey) {
    setShownFor(stateKey)
    setHours(entry?.screenMinutes != null ? String(Math.floor(entry.screenMinutes / 60)) : '')
    setMinutes(entry?.screenMinutes != null ? String(entry.screenMinutes % 60) : '')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const total = (Number(hours) || 0) * 60 + (Number(minutes) || 0)
    const value = hours === '' && minutes === '' ? null : Math.min(1440, Math.max(0, Math.round(total)))
    const undo = await updateDay(store, day, entry, { screenMinutes: value })
    showUndo(value === null ? 'Bildschirmzeit gelöscht' : `Bildschirmzeit ${shortMinutes(value)} gespeichert`, undo)
  }

  const days = lastDays(today, 14)
  const values = dailyValues(entries, days[0], today, (record) => record.screenMinutes)
  const averages = rollingAverage(
    dailyValues(entries, addDays(days[0], -6), today, (record) => record.screenMinutes).map((point) => point.value),
  ).slice(6)
  const weekAverage = average(values.slice(-7).map((point) => point.value))

  return (
    <Widget id="screen" title="Bildschirmzeit" icon={Smartphone} color="var(--chart-screen)">
      <form onSubmit={(event) => void save(event)} className="flex flex-col gap-3">
        <div className="flex items-center justify-between rounded-xl bg-fill/60 p-1">
          <button type="button" onClick={() => setDay(addDays(day, -1))} aria-label="Tag davor" className={`${iconButton} size-9`}>
            <ChevronLeft size={20} />
          </button>
          <p className="text-small font-semibold">
            {day === addDays(today, -1) ? 'Gestern' : day === today ? 'Heute' : formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' })}
          </p>
          <button type="button" onClick={() => setDay(addDays(day, 1))} disabled={day >= today} aria-label="Tag danach" className={`${iconButton} size-9`}>
            <ChevronRight size={20} />
          </button>
        </div>
        <div className="flex items-end gap-2">
          <label className="flex-1">
            <span className="mb-1 block px-1 text-caption text-muted">Stunden</span>
            <input inputMode="numeric" pattern="[0-9]*" value={hours} onChange={(event) => setHours(event.target.value.replace(/\D/g, '').slice(0, 2))} className={numberField} />
          </label>
          <label className="flex-1">
            <span className="mb-1 block px-1 text-caption text-muted">Minuten</span>
            <input inputMode="numeric" pattern="[0-9]*" value={minutes} onChange={(event) => setMinutes(event.target.value.replace(/\D/g, '').slice(0, 2))} className={numberField} />
          </label>
          <button type="submit" className="pressable h-12 shrink-0 rounded-xl bg-screen px-4 font-semibold text-white">
            Sichern
          </button>
        </div>
      </form>

      <p className="mt-4 mb-2 text-small text-muted">
        {weekAverage === null
          ? 'Trag ein paar Tage ein, dann siehst du hier deinen Verlauf.'
          : `Ø 7 Tage: ${shortMinutes(weekAverage)} · Ziel höchstens ${shortMinutes(goalMinutes)}`}
      </p>
      <BarChart
        title="Bildschirmzeit der letzten 14 Tage"
        data={values.map((point) => dayDatum(point.day, point.value, 'date'))}
        name="Bildschirmzeit"
        color="var(--chart-screen)"
        format={shortMinutes}
        formatTick={minuteTick}
        reference={{ label: `Ziel ${shortMinutes(goalMinutes)}`, value: goalMinutes }}
        line={{ name: 'Ø 7 Tage', values: averages, color: 'var(--fg)' }}
        highlight={addDays(today, -1)}
      />
    </Widget>
  )
}
