import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { Sheet, SheetButton } from '../../components/Sheet.tsx'
import { Stepper } from '../../components/Stepper.tsx'
import { dangerButton, fieldLabel, primaryButton, quietButton, secondaryButton, textInput } from '../../components/styles.ts'
import { Toggle } from '../../components/Toggle.tsx'
import { useUndo } from '../../components/undoContext.ts'
import type { WorkoutRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { deleteWorkout, saveWorkout } from '../../data/sportActions.ts'
import { useSportData, type SportData } from '../../data/sportHooks.ts'
import type { SportPlan } from '../../domain/sport.ts'
import { prescription, type Measure, type WorkoutItem, type WorkoutKind } from '../../domain/sport.ts'
import { useGoBack } from '../../hooks/useGoBack.ts'
import { ExerciseMedia } from './ExerciseMedia.tsx'
import { textArea } from './ExerciseFormPage.tsx'

export function WorkoutFormPage() {
  const { id } = useParams()
  const sport = useSportData()
  const data = useHabitData()
  if (!sport || !data) return null
  const workout = id ? sport.workoutMap.get(id) : undefined
  if (id && !workout) {
    return (
      <>
        <PageHeader title="Einheit" back="/sport" />
        <p className="px-1 text-muted">Diese Einheit gibt es nicht mehr.</p>
      </>
    )
  }
  return <WorkoutForm key={workout?.id ?? 'new'} workout={workout} sport={sport} plan={data.settings.sportPlan} />
}

/** An item while editing, with a key that survives reordering. */
type Draft = WorkoutItem & { key: string }

const measureOptions: { value: Measure; label: string }[] = [
  { value: 'reps', label: 'Wdh.' },
  { value: 'seconds', label: 'Sek.' },
  { value: 'distance', label: 'Meter' },
]

function newItem(exerciseId: string): Draft {
  return { key: crypto.randomUUID(), exerciseId, sets: 3, reps: 10, repsMax: null, measure: 'reps', restSeconds: 90, fromWeek: 1, early: null, next: null, note: null }
}

function plannedOn(plan: SportPlan, workoutId: string): string[] {
  const names = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
  const days = plan.days.flatMap((entries, index) => (entries.some((entry) => entry.workoutId === workoutId) ? [names[index]] : []))
  if (plan.daily.some((entry) => entry.workoutId === workoutId)) days.push('täglich')
  return days
}

function WorkoutForm({ workout, sport, plan }: { workout: WorkoutRecord | undefined; sport: SportData; plan: SportPlan }) {
  const goBack = useGoBack('/sport')
  const navigate = useNavigate()
  const showUndo = useUndo()
  const [name, setName] = useState(workout?.name ?? '')
  const [subtitle, setSubtitle] = useState(workout?.subtitle ?? '')
  const [kind, setKind] = useState<WorkoutKind>(workout?.kind ?? 'sets')
  const [warmup, setWarmup] = useState(workout?.warmup ?? '')
  const [warmupIds, setWarmupIds] = useState<string[]>(workout?.warmupIds ?? [])
  const [items, setItems] = useState<Draft[]>(() => workout?.items.map((item) => ({ ...item, key: crypto.randomUUID() })) ?? [])
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const known = (draft: Draft) => sport.exerciseMap.has(draft.exerciseId)
  const canSave = name.trim() !== '' && (kind === 'run' || items.every(known))
  const days = workout ? plannedOn(plan, workout.id) : []

  function update(key: string, change: Partial<WorkoutItem>) {
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)))
  }

  function move(index: number, by: -1 | 1) {
    setItems((list) => {
      const next = [...list]
      const [item] = next.splice(index, 1)
      next.splice(index + by, 0, item)
      return next
    })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
    const clean = items.map(({ key: _key, ...item }) => ({
      ...item,
      repsMax: item.repsMax !== null && item.repsMax > item.reps ? item.repsMax : null,
      next: item.next && item.next.text.trim() ? { ...item.next, text: item.next.text.trim() } : null,
    }))
    await saveWorkout(store, workout, { name, subtitle, kind, warmup, warmupIds: kind === 'run' ? [] : warmupIds, items: clean }, sport.workouts.length)
    goBack()
  }

  async function remove() {
    if (!workout) return
    const undo = await deleteWorkout(store, workout)
    setConfirmDelete(false)
    showUndo(`„${workout.name}“ gelöscht`, undo)
    void navigate('/sport', { replace: true })
  }

  return (
    <>
      <PageHeader title={workout ? 'Einheit bearbeiten' : 'Neue Einheit'} back="/sport" />
      <form onSubmit={save} className="space-y-7 lg:max-w-2xl">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="workout-name" className={fieldLabel}>
              Name
            </label>
            <input id="workout-name" className={`${textInput} w-full`} value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} autoFocus={!workout} />
          </div>
          <div>
            <label htmlFor="workout-subtitle" className={fieldLabel}>
              Untertitel
            </label>
            <input id="workout-subtitle" className={`${textInput} w-full`} value={subtitle} onChange={(event) => setSubtitle(event.target.value)} placeholder="z. B. Kraft & Sehnen" />
          </div>
        </div>

        <div>
          <p className={fieldLabel}>Art</p>
          <Segmented
            name="kind"
            legend="Art"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'sets', label: 'Sätze' },
              { value: 'run', label: 'Laufen' },
            ]}
          />
          <p className="mt-2 px-1 text-small text-muted">
            {kind === 'run'
              ? items.length > 0
                ? 'Beim Speichern fällt die Übungsliste weg. Ein Lauf wird mit Minuten, Kilometern und Schmerz eingetragen.'
                : 'Ein Lauf wird mit Minuten, Kilometern und Schmerz eingetragen.'
              : 'Sätze werden einzeln abgehakt, mit Pausen-Timer.'}
          </p>
        </div>

        {kind === 'sets' && (
          <>
            <div>
              <label htmlFor="workout-warmup" className={fieldLabel}>
                Aufwärmen
              </label>
              <textarea id="workout-warmup" className={`${textArea} min-h-20`} value={warmup} onChange={(event) => setWarmup(event.target.value)} rows={2} placeholder="z. B. 5 Min locker laufen" />
              {sport.exercises.length > 0 && (
                <fieldset className="mt-3">
                  <legend className="mb-2 px-1 text-small text-muted">Übungen zum Aufwärmen, ohne Sätze</legend>
                  <div className="flex flex-wrap gap-2">
                    {sport.exercises.map((exercise) => {
                      const selected = warmupIds.includes(exercise.id)
                      return (
                        <button
                          key={exercise.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setWarmupIds(selected ? warmupIds.filter((id) => id !== exercise.id) : [...warmupIds, exercise.id])}
                          className={`pressable inline-flex h-9 items-center rounded-full px-3.5 text-small font-medium ${selected ? 'bg-fg text-paper' : 'bg-fill'}`}
                        >
                          {exercise.name}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              )}
            </div>

            <div>
              <p className={fieldLabel}>Übungen</p>
              {items.length === 0 ? (
                <p className="card rounded-xl px-4 py-3 text-muted">Noch keine Übung. Füge die erste hinzu.</p>
              ) : (
                <ol className="card overflow-hidden rounded-xl">
                  {items.map((item, index) => (
                    <ItemEditor
                      key={item.key}
                      item={item}
                      index={index}
                      count={items.length}
                      sport={sport}
                      open={open === item.key}
                      onToggle={() => setOpen(open === item.key ? null : item.key)}
                      onChange={(change) => update(item.key, change)}
                      onMove={(by) => move(index, by)}
                      onRemove={() => setItems(items.filter((other) => other.key !== item.key))}
                    />
                  ))}
                </ol>
              )}
              <button type="button" className={`${quietButton} mt-1`} onClick={() => setAdding(true)} disabled={sport.exercises.length === 0}>
                <Plus size={18} />
                Übung hinzufügen
              </button>
            </div>
          </>
        )}

        {days.length > 0 && <p className="text-small text-muted">Im Wochenplan: {days.join(', ')}.</p>}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={!canSave}>
            Speichern
          </button>
          {workout && (
            <button type="button" className={`${quietButton} text-redpen`} onClick={() => setConfirmDelete(true)}>
              Löschen
            </button>
          )}
        </div>
      </form>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Übung hinzufügen">
        <div className="max-h-[60vh] overflow-y-auto rounded-xl">
          {sport.exercises.map((exercise) => (
            <SheetButton
              key={exercise.id}
              onClick={() => {
                const item = newItem(exercise.id)
                setItems([...items, item])
                setOpen(item.key)
                setAdding(false)
              }}
            >
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-md bg-sheet">
                <ExerciseMedia media={exercise.media} name={exercise.name} thumb className="size-full" />
              </span>
              <span className="truncate text-fg">{exercise.name}</span>
            </SheetButton>
          ))}
        </div>
      </Sheet>

      {workout && (
        <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`„${workout.name}“ löschen?`}>
          <p className="mb-5 text-muted">
            {days.length > 0 ? `Sie fällt aus dem Wochenplan (${days.join(', ')}). Dein Verlauf bleibt erhalten.` : 'Dein Verlauf bleibt erhalten.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={dangerButton} onClick={remove}>
              Löschen
            </button>
            <button type="button" className={secondaryButton} onClick={() => setConfirmDelete(false)}>
              Abbrechen
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}

type ItemProps = {
  item: Draft
  index: number
  count: number
  sport: SportData
  open: boolean
  onToggle: () => void
  onChange: (change: Partial<WorkoutItem>) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}

function ItemEditor({ item, index, count, sport, open, onToggle, onChange, onMove, onRemove }: ItemProps) {
  const exercise = sport.exerciseMap.get(item.exerciseId)
  const panel = `item-${item.key}`
  const summary = [prescription(item, exercise?.perSide ?? null), item.fromWeek > 1 ? `ab Woche ${item.fromWeek}` : null].filter(Boolean).join(' · ')
  return (
    <li className="border-b-[0.5px] border-rule last:border-b-0">
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panel} className="row-press flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left">
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-raised">
          <ExerciseMedia media={exercise?.media ?? null} name={exercise?.name ?? ''} thumb className="size-full" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate ${exercise ? '' : 'text-redpen'}`}>{exercise?.name ?? 'Übung gelöscht'}</span>
          <span className="block truncate text-small text-muted tabular-nums">{summary}</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div id={panel} className="space-y-5 border-t-[0.5px] border-rule bg-sheet/40 px-4 pt-4 pb-3">
          <div>
            <label htmlFor={`${panel}-exercise`} className={fieldLabel}>
              Übung
            </label>
            <select id={`${panel}-exercise`} className={`${textInput} w-full`} value={item.exerciseId} onChange={(event) => onChange({ exerciseId: event.target.value })}>
              {!exercise && <option value={item.exerciseId}>Übung gelöscht</option>}
              {sport.exercises.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <div>
              <p className={fieldLabel}>Sätze</p>
              <Stepper label="Sätze" value={item.sets} min={1} max={10} onChange={(sets) => onChange({ sets })} />
            </div>
            <div className="min-w-48 flex-1">
              <p className={fieldLabel}>Gezählt in</p>
              <Segmented name={`${panel}-measure`} legend="Gezählt in" value={item.measure} onChange={(measure) => onChange({ measure })} options={measureOptions} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <NumberField id={`${panel}-reps`} label="Pro Satz" value={item.reps} min={1} max={9999} onChange={(reps) => onChange({ reps: reps ?? 1 })} />
            <NumberField id={`${panel}-max`} label="Bis (optional)" value={item.repsMax} min={1} max={9999} optional onChange={(repsMax) => onChange({ repsMax })} />
            <NumberField id={`${panel}-rest`} label="Pause (Sek.)" value={item.restSeconds} min={0} max={900} step={15} onChange={(rest) => onChange({ restSeconds: rest ?? 0 })} />
          </div>

          <div>
            <p className={fieldLabel}>Ab Programmwoche</p>
            <Stepper label="Ab Programmwoche" value={item.fromWeek} min={1} max={52} onChange={(fromWeek) => onChange({ fromWeek })} />
          </div>

          <div className="space-y-3 rounded-xl bg-raised p-3">
            <div className="flex items-center justify-between gap-3">
              <span>Anfangs weniger Sätze</span>
              <Toggle label="Anfangs weniger Sätze" hideLabel checked={item.early !== null} onChange={(on) => onChange({ early: on ? { untilWeek: 3, sets: Math.max(1, item.sets - 1) } : null })} />
            </div>
            {item.early && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-small">
                <span className="text-muted">Bis Woche</span>
                <Stepper label="Bis Woche" value={item.early.untilWeek} min={1} max={52} onChange={(untilWeek) => onChange({ early: { ...item.early!, untilWeek } })} />
                <span className="text-muted">nur</span>
                <Stepper label="Sätze am Anfang" value={item.early.sets} min={1} max={10} onChange={(sets) => onChange({ early: { ...item.early!, sets } })} />
                <span className="text-muted">Sätze</span>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-xl bg-raised p-3">
            <div className="flex items-center justify-between gap-3">
              <span>Steigerung vorschlagen</span>
              <Toggle
                label="Steigerung vorschlagen"
                hideLabel
                checked={item.next !== null}
                onChange={(on) => onChange({ next: on ? { atReps: item.repsMax ?? item.reps, text: '' } : null })}
              />
            </div>
            {item.next && (
              <>
                <NumberField
                  id={`${panel}-at`}
                  label="Wenn alle Sätze mindestens"
                  value={item.next.atReps}
                  min={1}
                  max={9999}
                  onChange={(atReps) => onChange({ next: { ...item.next!, atReps: atReps ?? 1 } })}
                />
                <div>
                  <label htmlFor={`${panel}-next`} className={fieldLabel}>
                    Dann vorschlagen
                  </label>
                  <input
                    id={`${panel}-next`}
                    className={`${textInput} w-full`}
                    value={item.next.text}
                    placeholder="z. B. Halte oben 3 Sek."
                    onChange={(event) => onChange({ next: { ...item.next!, text: event.target.value } })}
                  />
                </div>
              </>
            )}
          </div>

          <div>
            <label htmlFor={`${panel}-note`} className={fieldLabel}>
              Hinweis
            </label>
            <input id={`${panel}-note`} className={`${textInput} w-full`} value={item.note ?? ''} onChange={(event) => onChange({ note: event.target.value || null })} placeholder="z. B. Hantel in der Gegenhand" />
          </div>

          <div className="flex items-center gap-1">
            <button type="button" className={quietButton} onClick={() => onMove(-1)} disabled={index === 0} aria-label="Nach oben">
              <ArrowUp size={18} />
            </button>
            <button type="button" className={quietButton} onClick={() => onMove(1)} disabled={index === count - 1} aria-label="Nach unten">
              <ArrowDown size={18} />
            </button>
            <span className="flex-1" />
            <button type="button" className={`${quietButton} text-redpen`} onClick={onRemove}>
              <Trash2 size={18} />
              Entfernen
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

type NumberProps = {
  id: string
  label: string
  value: number | null
  min: number
  max: number
  step?: number
  optional?: boolean
  onChange: (value: number | null) => void
}

/** A number field that may be empty while typing; it reports only valid values. */
function NumberField({ id, label, value, min, max, step = 1, optional = false, onChange }: NumberProps) {
  const [text, setText] = useState(value === null ? '' : String(value))
  return (
    <div>
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        className={`${textInput} w-full tabular-nums`}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          const number = Number(event.target.value)
          if (event.target.value === '') {
            if (optional) onChange(null)
          } else if (Number.isInteger(number) && number >= min && number <= max) onChange(number)
        }}
        onBlur={() => setText(value === null ? '' : String(value))}
      />
    </div>
  )
}
