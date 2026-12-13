import { Plus, RotateCcw, X } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Sheet, SheetButton } from '../../components/Sheet.tsx'
import { Stepper } from '../../components/Stepper.tsx'
import { dangerButton, groupHeader, iconButton, quietButton, secondaryButton, textInput } from '../../components/styles.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { saveSportPlan, saveSportStart } from '../../data/sportActions.ts'
import { useSportData, type SportData } from '../../data/sportHooks.ts'
import { addDays, formatDay, startOfWeek, weekdayIndex, type DayKey } from '../../domain/day.ts'
import { programWeek, type PlanEntry, type SportPlan } from '../../domain/sport.ts'
import { defaultSportPlan } from '../../domain/sportCatalog.ts'
import { useToday } from '../../hooks/useToday.ts'

const dayNames = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

/** Which list a sheet adds to: a weekday index, or "daily". */
type Target = number | 'daily'

export function SportPlanPage() {
  const data = useHabitData()
  const sport = useSportData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!data || !sport) return null
  return <PlanEditor plan={data.settings.sportPlan} start={data.settings.sportStart} sport={sport} today={today} />
}

function PlanEditor({ plan, start, sport, today }: { plan: SportPlan; start: DayKey | null; sport: SportData; today: DayKey }) {
  const [adding, setAdding] = useState<Target | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const week = programWeek(start, today)
  const nextMonday = weekdayIndex(today) === 0 ? today : addDays(startOfWeek(today), 7)

  const listOf = (target: Target) => (target === 'daily' ? plan.daily : (plan.days[target] ?? []))
  function setList(target: Target, entries: PlanEntry[]) {
    const next: SportPlan =
      target === 'daily' ? { ...plan, daily: entries } : { ...plan, days: plan.days.map((day, index) => (index === target ? entries : day)) }
    void saveSportPlan(store, next)
  }

  const status = !start
    ? 'Ohne Startdatum gilt immer Woche 1.'
    : week === 0
      ? `Das Programm startet am ${formatDay(start, { weekday: 'long', day: 'numeric', month: 'long' })}.`
      : `Heute ist Woche ${week}, gestartet am ${formatDay(start, { day: 'numeric', month: 'long', year: 'numeric' })}.`

  return (
    <>
      <PageHeader title="Wochenplan" subtitle={status} back="/sport" />

      <section aria-labelledby="start-title" className="mb-8">
        <h2 id="start-title" className={groupHeader}>
          Programmstart
        </h2>
        <div className="card space-y-3 rounded-[1.375rem] p-4">
          <input
            type="date"
            aria-label="Startdatum"
            className={`${textInput} w-full sm:w-56`}
            value={start ?? ''}
            onChange={(event) => void saveSportStart(store, event.target.value || null)}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="pressable h-9 rounded-full bg-fill px-3.5 text-small font-medium" onClick={() => void saveSportStart(store, today)}>
              Heute
            </button>
            <button type="button" className="pressable h-9 rounded-full bg-fill px-3.5 text-small font-medium" onClick={() => void saveSportStart(store, nextMonday)}>
              Nächster Montag
            </button>
            {start && (
              <button type="button" className="pressable h-9 rounded-full bg-fill px-3.5 text-small font-medium" onClick={() => void saveSportStart(store, null)}>
                Ohne Start
              </button>
            )}
          </div>
          <p className="text-small text-muted">Die Programmwoche bestimmt, ab wann Übungen und Einheiten dazukommen, z. B. Sprints ab Woche 7.</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {dayNames.map((name, index) => (
          <DayList key={name} title={name} today={weekdayIndex(today) === index} entries={listOf(index)} sport={sport} onChange={(entries) => setList(index, entries)} onAdd={() => setAdding(index)} />
        ))}
        <DayList title="Jeden Tag" hint="Kommt zu jedem Tag dazu, z. B. Dehnen." entries={plan.daily} sport={sport} onChange={(entries) => setList('daily', entries)} onAdd={() => setAdding('daily')} />
      </div>

      <button type="button" className={`${quietButton} mt-8`} onClick={() => setConfirmReset(true)}>
        <RotateCcw size={18} />
        Standardplan wiederherstellen
      </button>

      <Sheet open={adding !== null} onClose={() => setAdding(null)} title={adding === null ? '' : `Einheit für ${adding === 'daily' ? 'jeden Tag' : dayNames[adding]}`}>
        {adding !== null && (
          <div className="max-h-[60vh] overflow-y-auto rounded-xl">
            {sport.workouts.map((workout) => {
              const there = listOf(adding).some((entry) => entry.workoutId === workout.id)
              return (
                <SheetButton
                  key={workout.id}
                  onClick={() => {
                    if (!there) setList(adding, [...listOf(adding), { workoutId: workout.id, fromWeek: 1 }])
                    setAdding(null)
                  }}
                >
                  <span className="min-w-0 flex-1 truncate text-fg">{workout.name}</span>
                  {there && <span className="text-small text-muted">schon geplant</span>}
                </SheetButton>
              )
            })}
          </div>
        )}
      </Sheet>

      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Standardplan wiederherstellen?">
        <p className="mb-5 text-muted">Dein Wochenplan wird durch den ursprünglichen Plan ersetzt. Einheiten, Übungen und Verlauf bleiben.</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={dangerButton}
            onClick={() => {
              void saveSportPlan(store, defaultSportPlan)
              setConfirmReset(false)
            }}
          >
            Wiederherstellen
          </button>
          <button type="button" className={secondaryButton} onClick={() => setConfirmReset(false)}>
            Abbrechen
          </button>
        </div>
      </Sheet>
    </>
  )
}

type DayListProps = {
  title: string
  hint?: string
  today?: boolean
  entries: PlanEntry[]
  sport: SportData
  onChange: (entries: PlanEntry[]) => void
  onAdd: () => void
}

function DayList({ title, hint, today = false, entries, sport, onChange, onAdd }: DayListProps) {
  // Entries of deleted workouts stay in the plan (undo brings them back) but are not shown.
  const shown = entries.filter((entry) => sport.workoutMap.has(entry.workoutId))
  return (
    <section aria-label={title}>
      <h2 className={`${groupHeader} flex items-center gap-2`}>
        {title}
        {today && <span className="rounded-full bg-accent px-1.5 text-caption font-semibold text-white">Heute</span>}
      </h2>
      <div className="card overflow-hidden rounded-[1.375rem]">
        {shown.length === 0 && <p className="px-4 py-3 text-muted">Frei</p>}
        <ul>
          {shown.map((entry) => {
            const workout = sport.workoutMap.get(entry.workoutId)!
            return (
              <li key={entry.workoutId} className="flex min-h-14 items-center gap-2 border-b-[0.5px] border-rule py-1.5 pr-1 pl-4">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{workout.name}</span>
                  <span className="block text-small text-muted">{entry.fromWeek > 1 ? `ab Woche ${entry.fromWeek}` : 'ab Start'}</span>
                </span>
                <Stepper
                  label={`${workout.name} ab Woche`}
                  value={entry.fromWeek}
                  min={1}
                  max={52}
                  onChange={(fromWeek) => onChange(entries.map((other) => (other.workoutId === entry.workoutId ? { ...other, fromWeek } : other)))}
                />
                <button
                  type="button"
                  className={`${iconButton} text-muted`}
                  aria-label={`${workout.name} entfernen`}
                  onClick={() => onChange(entries.filter((other) => other.workoutId !== entry.workoutId))}
                >
                  <X size={18} />
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" className="row-press flex h-11 w-full items-center gap-2 px-4 text-accent" onClick={onAdd}>
          <Plus size={18} />
          Einheit
        </button>
      </div>
      {hint && <p className="mt-1.5 px-4 text-small text-muted">{hint}</p>}
    </section>
  )
}
