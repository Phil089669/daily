import { Check, Lightbulb, Pause, Play, Plus, RotateCcw, SkipForward } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { fieldLabel, primaryButton, quietButton, secondaryButton, textInput } from '../../components/styles.ts'
import { useUndo } from '../../components/undoContext.ts'
import type { ExerciseRecord, WorkoutLogRecord, WorkoutRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { saveLogNote, saveRun, saveSet, setWorkoutDone } from '../../data/sportActions.ts'
import { useSportData, type SportData } from '../../data/sportHooks.ts'
import { formatDay, type DayKey } from '../../domain/day.ts'
import { clockSeconds } from '../../domain/focus.ts'
import { amountOf, lastSets, logId, pace, prescription, programWeek, runHistory, setProgress, suggestion, type SetLog, type WorkoutItem } from '../../domain/sport.ts'
import { useClock } from '../../hooks/useClock.ts'
import { useToday } from '../../hooks/useToday.ts'
import { useWakeLock } from '../../hooks/useWakeLock.ts'
import { playChime, playGong, unlockAudio } from '../../lib/gong.ts'
import { itemsFor } from './day.ts'
import { ExerciseMedia } from './ExerciseMedia.tsx'

const dayPattern = /^\d{4}-\d{2}-\d{2}$/

export function SessionPage() {
  const { day = '', workoutId = '' } = useParams()
  const data = useHabitData()
  const sport = useSportData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!data || !sport) return null
  const workout = sport.workoutMap.get(workoutId)
  if (!workout || !dayPattern.test(day) || day > today) {
    return (
      <>
        <PageHeader title="Einheit" back="/sport" />
        <p className="px-1 text-muted">{workout ? 'Einheiten in der Zukunft lassen sich noch nicht eintragen.' : 'Diese Einheit gibt es nicht mehr.'}</p>
      </>
    )
  }
  const week = Math.max(1, programWeek(data.settings.sportStart, day))
  const log = sport.logMap.get(logId(day, workout.id))
  return <Session key={`${day}~${workout.id}`} workout={workout} log={log} sport={sport} day={day} today={today} week={week} />
}

type SessionProps = { workout: WorkoutRecord; log: WorkoutLogRecord | undefined; sport: SportData; day: DayKey; today: DayKey; week: number }

function Session({ workout, log, sport, day, today, week }: SessionProps) {
  const showUndo = useUndo()
  const dayText = day === today ? 'Heute' : formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })
  const done = log?.done ?? false

  async function toggleDone() {
    const undo = await setWorkoutDone(store, day, workout.id, log, !done)
    showUndo(done ? `„${workout.name}“ wieder offen` : `„${workout.name}“ erledigt`, undo)
  }

  return (
    <>
      <PageHeader title={workout.name} eyebrow={`${dayText} · Woche ${week}`} subtitle={workout.subtitle ?? undefined} back="/sport" />
      {workout.kind === 'run' ? (
        <RunForm workout={workout} log={log} sport={sport} day={day} />
      ) : (
        <SetsSession workout={workout} log={log} sport={sport} day={day} week={week} />
      )}
      {workout.kind === 'sets' && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="button" className={done ? secondaryButton : primaryButton} onClick={() => void toggleDone()}>
            {done ? <RotateCcw size={18} /> : <Check size={20} />}
            {done ? 'Wieder öffnen' : 'Einheit abschließen'}
          </button>
          {done && log?.doneAt && (
            <p className="px-2 text-small text-muted">Erledigt um {new Date(log.doneAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</p>
          )}
        </div>
      )}
    </>
  )
}

/** One running countdown: a rest between sets, or a timed hold that ticks its set off at the end. */
type Countdown = {
  kind: 'rest' | 'hold'
  startedAt: number
  seconds: number
  /** Halfway signal for holds done per side. */
  switchAt: number | null
  set: SetLog | null
  restAfter: number
  paused: number | null
}

/** A countdown starting now. Outside the component, so reading the clock is plainly part of an event. */
function startCountdown(spec: Omit<Countdown, 'startedAt' | 'paused'>): Countdown {
  return { ...spec, startedAt: Date.now(), paused: null }
}

/** Pausing keeps the time already passed; resuming moves the start by the length of the pause. */
function togglePause(countdown: Countdown): Countdown {
  const now = Date.now()
  return countdown.paused === null
    ? { ...countdown, paused: now }
    : { ...countdown, startedAt: countdown.startedAt + (now - countdown.paused), paused: null }
}

function SetsSession({ workout, log, sport, day, week }: { workout: WorkoutRecord; log: WorkoutLogRecord | undefined; sport: SportData; day: DayKey; week: number }) {
  const items = itemsFor(workout, week, sport.exerciseMap)
  const [countdown, setCountdown] = useState<Countdown | null>(null)
  const now = useClock(countdown !== null && countdown.paused === null, 250)
  useWakeLock(countdown !== null)

  const elapsed = countdown ? ((countdown.paused ?? now.getTime()) - countdown.startedAt) / 1000 : 0
  const remaining = countdown ? Math.max(0, countdown.seconds - elapsed) : 0

  async function tick(entry: SetLog, restAfter: number) {
    await saveSet(store, day, workout.id, log, entry, items)
    // Read back what was stored: the screen may not show the new set yet.
    const saved = await store.db.workoutLogs.get(logId(day, workout.id))
    const progress = setProgress(saved, items)
    setCountdown(restAfter > 0 && progress.done < progress.total ? startCountdown({ kind: 'rest', seconds: restAfter, switchAt: null, set: null, restAfter: 0 }) : null)
  }

  const finish = useEffectEvent((ended: Countdown) => {
    playGong()
    if (ended.kind === 'hold' && ended.set) void tick(ended.set, ended.restAfter)
    else setCountdown(null)
  })

  // The side-switch chime and the end are timers, set again whenever the countdown changes (pause, +15 s).
  useEffect(() => {
    if (!countdown || countdown.paused !== null) return
    const passed = Date.now() - countdown.startedAt
    const timers: ReturnType<typeof setTimeout>[] = []
    if (countdown.switchAt !== null && passed < countdown.switchAt * 1000) timers.push(setTimeout(playChime, countdown.switchAt * 1000 - passed))
    timers.push(setTimeout(() => finish(countdown), Math.max(0, countdown.seconds * 1000 - passed)))
    return () => timers.forEach(clearTimeout)
  }, [countdown])

  function startHold(entry: SetLog, item: WorkoutItem, perSide: boolean) {
    unlockAudio()
    setCountdown(
      startCountdown({
        kind: 'hold',
        seconds: perSide ? item.reps * 2 : item.reps,
        switchAt: perSide ? item.reps : null,
        set: entry,
        restAfter: item.restSeconds,
      }),
    )
  }

  const warmup = workout.warmupIds.map((id) => sport.exerciseMap.get(id)).filter((exercise): exercise is ExerciseRecord => exercise !== undefined)

  return (
    <>
      {(workout.warmup || warmup.length > 0) && (
        <section className="card mb-4 rounded-[1.375rem] p-4">
          <h2 className="text-title font-semibold">Aufwärmen</h2>
          {workout.warmup && <p className="mt-1 text-small text-muted">{workout.warmup}</p>}
          {warmup.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {warmup.map((exercise) => (
                <Link key={exercise.id} to={`/sport/uebung/${encodeURIComponent(exercise.id)}`} className="pressable inline-flex h-9 items-center gap-2 rounded-full bg-fill pr-3.5 pl-1">
                  <ExerciseMedia media={exercise.media} name={exercise.name} thumb className="size-7 rounded-full bg-raised" />
                  <span className="text-small font-medium">{exercise.name}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {items.length === 0 ? (
        <div className="card rounded-[1.375rem] p-4">
          <p className="text-small text-muted">Diese Einheit hat noch keine Übungen.</p>
          <Link to={`/sport/einheiten/${encodeURIComponent(workout.id)}`} className={`${quietButton} -ml-3`}>
            <Plus size={18} />
            Übungen eintragen
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
          {items.map((item) => (
            <ExerciseBlock
              key={item.exerciseId}
              item={item}
              exercise={sport.exerciseMap.get(item.exerciseId)!}
              log={log}
              last={lastSets(sport.logs, item.exerciseId, day)}
              countdown={countdown}
              onTick={(entry) => void tick(entry, item.restSeconds)}
              onSave={(entry) => void saveSet(store, day, workout.id, log, entry, items)}
              onHold={(entry, perSide) => startHold(entry, item, perSide)}
            />
          ))}
        </div>
      )}

      <NoteField day={day} workoutId={workout.id} log={log} />

      {countdown && (
        <CountdownBar
          countdown={countdown}
          remaining={remaining}
          elapsed={elapsed}
          onAdd={() => setCountdown({ ...countdown, seconds: countdown.seconds + 15 })}
          onPause={() => setCountdown(togglePause(countdown))}
          onSkip={() => {
            // Stop the timers first, so the end cannot fire while the set is being saved.
            setCountdown(null)
            if (countdown.kind === 'hold' && countdown.set) void tick(countdown.set, countdown.restAfter)
          }}
          onCancel={() => setCountdown(null)}
        />
      )}
    </>
  )
}

type BlockProps = {
  item: WorkoutItem
  exercise: ExerciseRecord
  log: WorkoutLogRecord | undefined
  last: SetLog[]
  countdown: Countdown | null
  onTick: (entry: SetLog) => void
  onSave: (entry: SetLog) => void
  onHold: (entry: SetLog, perSide: boolean) => void
}

function ExerciseBlock({ item, exercise, log, last, countdown, onTick, onSave, onHold }: BlockProps) {
  const hint = suggestion(item, last)
  const sets = Array.from({ length: item.sets }, (_, index) => index)
  const lastText =
    last.length > 0
      ? `Letztes Mal: ${last.map((entry) => (entry.reps === null ? '–' : amountOf(entry.reps, item.measure))).join(' · ')}${
          last.some((entry) => entry.kg !== null) ? ` mit ${Math.max(...last.map((entry) => entry.kg ?? 0)).toLocaleString('de-DE')} kg` : ''
        }`
      : null
  const doneCount = sets.filter((index) => log?.sets.some((entry) => entry.exerciseId === item.exerciseId && entry.set === index && entry.done)).length

  return (
    <section className="card overflow-hidden rounded-[1.375rem]" aria-labelledby={`ex-${item.exerciseId}`}>
      <div className="flex items-center gap-3 p-4 pb-3">
        <Link to={`/sport/uebung/${encodeURIComponent(exercise.id)}`} className="pressable shrink-0 overflow-hidden rounded-xl" aria-label={`${exercise.name}: Anleitung`}>
          <ExerciseMedia media={exercise.media} name={exercise.name} thumb className="size-14 bg-fill" />
        </Link>
        <div className="min-w-0 flex-1">
          <h2 id={`ex-${item.exerciseId}`} className="font-semibold">
            <Link to={`/sport/uebung/${encodeURIComponent(exercise.id)}`}>{exercise.name}</Link>
          </h2>
          <p className="text-small text-muted">
            {prescription(item, exercise.perSide)}
            {exercise.tempo ? ` · ${exercise.tempo}` : ''}
          </p>
        </div>
        <span className="shrink-0 text-small font-semibold text-muted tabular-nums" aria-label={`${doneCount} von ${item.sets} Sätzen`}>
          {doneCount}/{item.sets}
        </span>
      </div>
      {item.note && <p className="-mt-1 px-4 pb-2 text-small text-muted">{item.note}</p>}
      {hint && (
        <p className="mx-4 mb-3 flex gap-2 rounded-xl bg-sport/12 px-3 py-2 text-small">
          <Lightbulb size={16} className="mt-0.5 shrink-0 text-sport" aria-hidden="true" />
          {hint}
        </p>
      )}
      {lastText && <p className="px-4 pb-2 text-small text-muted">{lastText}</p>}
      <ol>
        {sets.map((index) => (
          <SetRow
            key={index}
            index={index}
            item={item}
            exercise={exercise}
            entry={log?.sets.find((entry) => entry.exerciseId === item.exerciseId && entry.set === index)}
            previous={last.find((entry) => entry.set === index) ?? last.at(-1)}
            holding={countdown?.kind === 'hold' && countdown.set?.exerciseId === item.exerciseId && countdown.set.set === index}
            onTick={onTick}
            onSave={onSave}
            onHold={onHold}
          />
        ))}
      </ol>
    </section>
  )
}

type SetRowProps = {
  index: number
  item: WorkoutItem
  exercise: ExerciseRecord
  entry: SetLog | undefined
  previous: SetLog | undefined
  holding: boolean
  /** Ticks the set off and starts the rest. */
  onTick: (entry: SetLog) => void
  /** Saves the set as it is. */
  onSave: (entry: SetLog) => void
  onHold: (entry: SetLog, perSide: boolean) => void
}

const parseNumber = (text: string) => {
  const value = Number(text.replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 ? value : null
}

function SetRow({ index, item, exercise, entry, previous, holding, onTick, onSave, onHold }: SetRowProps) {
  const [reps, setReps] = useState(entry?.reps != null ? String(entry.reps) : '')
  const [kg, setKg] = useState(entry?.kg != null ? String(entry.kg).replace('.', ',') : '')
  const done = entry?.done ?? false
  const timed = item.measure === 'seconds'
  const suggestedReps = previous?.reps ?? item.reps
  const suggestedKg = previous?.kg ?? null
  const unit = item.measure === 'distance' ? 'm' : timed ? 'Sek' : 'Wdh.'

  const current = (isDone: boolean): SetLog => ({
    exerciseId: item.exerciseId,
    set: index,
    reps: parseNumber(reps) ?? (timed ? item.reps : suggestedReps),
    kg: exercise.weighted ? (parseNumber(kg) ?? suggestedKg) : null,
    done: isDone,
  })

  function toggle() {
    unlockAudio()
    if (done) onSave(current(false))
    else onTick(current(true))
  }

  // Saves edits to a ticked set when the field is left.
  const saveEdit = () => {
    if (done) onSave(current(true))
  }

  return (
    <li className={`flex min-h-14 items-center gap-2 border-t-[0.5px] border-rule px-4 py-2 transition-colors duration-200 ${done ? 'bg-sport/[0.07]' : ''}`}>
      <span className="w-12 shrink-0 text-small text-muted">Satz {index + 1}</span>
      {timed ? (
        <span className="min-w-0 flex-1 text-small">
          {amountOf(item.reps, 'seconds')}
          {exercise.perSide ? ` pro ${exercise.perSide}` : ''}
        </span>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <input
            value={reps}
            onChange={(event) => setReps(event.target.value)}
            onBlur={saveEdit}
            inputMode="numeric"
            placeholder={String(suggestedReps)}
            aria-label={`Satz ${index + 1}: ${unit}`}
            className={`${textInput} h-10 w-14 min-w-10 shrink text-center tabular-nums`}
          />
          <span className="shrink-0 text-small text-muted">{unit}</span>
          {exercise.weighted && (
            <>
              <input
                value={kg}
                onChange={(event) => setKg(event.target.value)}
                onBlur={saveEdit}
                inputMode="decimal"
                placeholder={suggestedKg !== null ? String(suggestedKg).replace('.', ',') : '0'}
                aria-label={`Satz ${index + 1}: Gewicht in kg`}
                className={`${textInput} ml-1 h-10 w-14 min-w-10 shrink text-center tabular-nums`}
              />
              <span className="shrink-0 text-small text-muted">kg</span>
            </>
          )}
        </div>
      )}
      {timed && !done && (
        <button
          type="button"
          onClick={() => onHold(current(true), exercise.perSide !== null)}
          disabled={holding}
          aria-label={`Satz ${index + 1}: Timer starten`}
          className="pressable inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-fill px-3 text-small font-semibold text-accent disabled:opacity-40"
        >
          <Play size={15} fill="currentColor" />
          {holding ? 'Läuft' : 'Timer'}
        </button>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={done}
        aria-label={`Satz ${index + 1} erledigt`}
        className={`pressable grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 ${done ? 'bg-sport text-white' : 'border-2 border-rule text-transparent'}`}
      >
        <Check size={20} strokeWidth={3} />
      </button>
    </li>
  )
}

function CountdownBar({
  countdown,
  remaining,
  elapsed,
  onAdd,
  onPause,
  onSkip,
  onCancel,
}: {
  countdown: Countdown
  remaining: number
  elapsed: number
  onAdd: () => void
  onPause: () => void
  onSkip: () => void
  onCancel: () => void
}) {
  const hold = countdown.kind === 'hold'
  const secondSide = countdown.switchAt !== null && elapsed >= countdown.switchAt
  const label = hold ? (countdown.switchAt === null ? 'Halten' : secondSide ? 'Zweite Seite' : 'Erste Seite') : 'Pause'
  const share = Math.min(1, elapsed / countdown.seconds)
  return (
    <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-20 mx-auto max-w-md md:bottom-6 md:left-[calc(var(--sidebar-w)+0.75rem)]" role="timer" aria-live="off">
      <div className="material overflow-hidden rounded-2xl shadow-lg ring-[0.5px] ring-rule">
        <div className="h-1 bg-fill" aria-hidden="true">
          <div className={`h-full ${hold ? 'bg-sport' : 'bg-accent'}`} style={{ width: `${share * 100}%` }} />
        </div>
        <div className="flex items-center gap-2 py-2 pr-2 pl-4">
          <div className="min-w-0 flex-1">
            <p className="text-small text-muted">{label}</p>
            <p className="text-[1.6rem] leading-tight font-semibold tabular-nums">{clockSeconds(Math.ceil(remaining))}</p>
          </div>
          {!hold && (
            <button type="button" onClick={onAdd} className="pressable h-10 rounded-full bg-fill px-3 text-small font-semibold" aria-label="15 Sekunden länger">
              +15 s
            </button>
          )}
          <button type="button" onClick={onPause} className="pressable grid size-10 place-items-center rounded-full bg-fill" aria-label={countdown.paused === null ? 'Anhalten' : 'Weiter'}>
            {countdown.paused === null ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
          </button>
          <button type="button" onClick={onSkip} className="pressable grid size-10 place-items-center rounded-full bg-fill" aria-label={hold ? 'Satz jetzt abschließen' : 'Pause überspringen'}>
            <SkipForward size={17} />
          </button>
          {hold && (
            <button type="button" onClick={onCancel} className="pressable h-10 rounded-full px-2 text-small text-muted">
              Abbrechen
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function NoteField({ day, workoutId, log }: { day: DayKey; workoutId: string; log: WorkoutLogRecord | undefined }) {
  const [note, setNote] = useState(log?.note ?? '')
  return (
    <div className="mt-6">
      <label htmlFor="session-note" className={fieldLabel}>
        Notiz
      </label>
      <textarea
        id="session-note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        onBlur={() => {
          if ((log?.note ?? '') !== note.trim()) void saveLogNote(store, day, workoutId, log, note)
        }}
        rows={2}
        placeholder="Wie lief es? Etwas, das du nächstes Mal ändern willst?"
        className={`${textInput} h-auto min-h-20 w-full py-2.5`}
      />
    </div>
  )
}

function RunForm({ workout, log, sport, day }: { workout: WorkoutRecord; log: WorkoutLogRecord | undefined; sport: SportData; day: DayKey }) {
  const showUndo = useUndo()
  const [minutes, setMinutes] = useState(log?.runMinutes != null ? String(log.runMinutes) : '')
  const [km, setKm] = useState(log?.runKm != null ? String(log.runKm).replace('.', ',') : '')
  const [pain, setPain] = useState<number | null>(log?.pain ?? null)
  const [note, setNote] = useState(log?.note ?? '')
  const runIds = new Set(sport.workouts.filter((candidate) => candidate.kind === 'run').map((candidate) => candidate.id))
  const previous = runHistory(sport.logs, runIds).filter((run) => run.day < day).at(-1)
  const minuteValue = parseNumber(minutes)
  const kmValue = parseNumber(km)
  const valid = (minuteValue === null || (Number.isInteger(minuteValue) && minuteValue <= 1440)) && (kmValue === null || kmValue <= 500)

  async function save() {
    if (!valid) return
    const undo = await saveRun(store, day, workout.id, log, { minutes: minuteValue, km: kmValue, pain, note })
    showUndo(`„${workout.name}“ eingetragen`, undo)
  }

  const currentPace = pace(minuteValue, kmValue)
  return (
    <div className="flex max-w-xl flex-col gap-6">
      {previous && (
        <p className="card rounded-[1.375rem] px-4 py-3 text-small text-muted">
          Letzter Lauf am {formatDay(previous.day, { weekday: 'long', day: 'numeric', month: 'long' })}:{' '}
          {[previous.minutes ? `${previous.minutes} Min` : null, previous.km ? `${previous.km.toLocaleString('de-DE')} km` : null, previous.pain !== null ? `Schmerz ${previous.pain}` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="run-minutes" className={fieldLabel}>
            Minuten
          </label>
          <input id="run-minutes" value={minutes} onChange={(event) => setMinutes(event.target.value)} inputMode="numeric" placeholder="30" className={`${textInput} w-full`} />
        </div>
        <div>
          <label htmlFor="run-km" className={fieldLabel}>
            Kilometer (optional)
          </label>
          <input id="run-km" value={km} onChange={(event) => setKm(event.target.value)} inputMode="decimal" placeholder="4,5" className={`${textInput} w-full`} />
        </div>
      </div>
      {currentPace && <p className="-mt-3 px-1 text-small text-muted">Tempo {currentPace}</p>}

      <fieldset>
        <legend className={fieldLabel}>Schmerz an Füßen und Waden (0 = keiner, 10 = stark)</legend>
        <div className="grid grid-cols-11 gap-1">
          {Array.from({ length: 11 }, (_, value) => (
            <button
              key={value}
              type="button"
              aria-pressed={pain === value}
              onClick={() => setPain(pain === value ? null : value)}
              className={`pressable h-11 rounded-lg text-small font-semibold tabular-nums ${pain === value ? 'bg-fg text-paper' : 'bg-fill'}`}
            >
              {value}
            </button>
          ))}
        </div>
        {pain !== null && pain >= 5 && (
          <p className="mt-2 px-1 text-small text-muted">Bei Schmerz ab 5 lieber eine Pause einlegen oder kürzer laufen, bis es besser wird.</p>
        )}
      </fieldset>

      <div>
        <label htmlFor="run-note" className={fieldLabel}>
          Notiz
        </label>
        <textarea id="run-note" value={note} onChange={(event) => setNote(event.target.value)} rows={2} className={`${textInput} h-auto min-h-20 w-full py-2.5`} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primaryButton} onClick={() => void save()} disabled={!valid}>
          <Check size={20} />
          {log?.done ? 'Aktualisieren' : 'Lauf speichern'}
        </button>
        {log?.done && (
          <button
            type="button"
            className={quietButton}
            onClick={async () => showUndo(`„${workout.name}“ wieder offen`, await setWorkoutDone(store, day, workout.id, log, false))}
          >
            Wieder öffnen
          </button>
        )}
      </div>
    </div>
  )
}
