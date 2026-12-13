import { Activity, CalendarDays, Check, ChevronRight, Dumbbell, Footprints, History, Library, Repeat, Timer } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { BarChart } from '../../components/charts/BarChart.tsx'
import { DotChart } from '../../components/charts/DotChart.tsx'
import { PageHeader } from '../../components/PageHeader.tsx'
import { PaneTabs } from '../../components/PaneTabs.tsx'
import { Sheet, SheetButton } from '../../components/Sheet.tsx'
import { StatTile } from '../../components/StatTile.tsx'
import { groupedRow, rowSeparator, widgetAction } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import { useHabitData, type HabitData } from '../../data/hooks.ts'
import { useSportData, type SportData } from '../../data/sportHooks.ts'
import { addDays, formatDay, startOfWeek, type DayKey } from '../../domain/day.ts'
import { shortMinutes } from '../../domain/focus.ts'
import { pace, prescription, programWeek, runHistory } from '../../domain/sport.ts'
import { usePane } from '../../hooks/usePane.ts'
import { useToday } from '../../hooks/useToday.ts'
import { weekdayShort } from '../plan/format.ts'
import { dayDatum, minuteTick } from '../stats/series.ts'
import { describeSportItem, sessionPath, sportForDay, type SportDayItem } from './day.ts'
import { ExerciseMedia } from './ExerciseMedia.tsx'
import { MiniRing } from './MiniRing.tsx'

type SportPane = 'today' | 'week' | 'history' | 'library'

const sportPanes: { value: SportPane; label: string }[] = [
  { value: 'today', label: 'Heute' },
  { value: 'week', label: 'Woche' },
  { value: 'history', label: 'Verlauf' },
  { value: 'library', label: 'Übungen' },
]
const sportPaneIds = sportPanes.map((candidate) => candidate.value)

export function SportPage() {
  const data = useHabitData()
  const sport = useSportData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!data || !sport) return null
  return <SportBoard data={data} sport={sport} today={today} />
}

const color = 'var(--chart-sport)'

function SportBoard({ data, sport, today }: { data: HabitData; sport: SportData; today: DayKey }) {
  const [pane, setPane] = usePane('sport', sportPaneIds)
  const [choosing, setChoosing] = useState(false)
  const navigate = useNavigate()
  const board = useRef<HTMLDivElement>(null)
  const { settings } = data
  const week = programWeek(settings.sportStart, today)
  const todayItems = sportForDay(sport, settings, today)
  const main = todayItems.filter((item) => !item.daily)
  const monday = startOfWeek(today)
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(monday, index))
  const weekItems = weekDays.map((day) => ({ day, items: sportForDay(sport, settings, day) }))

  const subtitle =
    week === 0
      ? `Das Programm startet am ${formatDay(settings.sportStart!, { weekday: 'long', day: 'numeric', month: 'long' })}.`
      : main.length === 0
        ? `Programmwoche ${week} · heute Ruhetag`
        : `Programmwoche ${week} · heute ${main.map((item) => item.workout.name).join(' und ')}`

  const shown = (of: SportPane, order: string) => `${order} lg:order-none ${of === pane ? '' : 'max-lg:hidden'}`

  return (
    <>
      <PageHeader title="Sport" subtitle={subtitle} tabsBelow />
      <PaneTabs name="sport-pane" legend="Ansicht" panes={sportPanes} value={pane} onChange={setPane} content={board} />

      <div ref={board} className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <Widget
            id="sport-today"
            title="Heute"
            icon={Dumbbell}
            color={color}
            className={shown('today', 'order-1')}
            flush
            action={
              <button type="button" className={widgetAction} onClick={() => setChoosing(true)}>
                Andere Einheit
              </button>
            }
          >
            <TodayList items={todayItems} sport={sport} today={today} week={week} />
          </Widget>

          <Widget
            id="sport-week"
            title="Wochenplan"
            icon={CalendarDays}
            color="var(--sys-blue)"
            className={shown('week', 'order-2')}
            flush
            action={
              <Link to="/sport/plan" className={widgetAction}>
                Bearbeiten
              </Link>
            }
          >
            <WeekList weekItems={weekItems} today={today} />
            <p className="px-4 pt-1 pb-3 text-small text-muted">
              {settings.sportStart
                ? `Programmstart am ${formatDay(settings.sportStart, { day: 'numeric', month: 'long', year: 'numeric' })}. Sprints kommen ab Woche 7 dazu, Einheit B ist ab Woche 4 komplett.`
                : 'Noch kein Programmstart festgelegt: Jeder Tag zählt als Woche 1. Lege den Start unter „Bearbeiten“ fest.'}
            </p>
          </Widget>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <HistoryCards sport={sport} weekItems={weekItems} today={today} shown={(order) => shown('history', order)} />
          <LibraryCards sport={sport} shown={(order) => shown('library', order)} />
        </div>
      </div>

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Einheit für heute">
        <div className="pb-2">
          {sport.workouts.map((workout) => (
            <SheetButton
              key={workout.id}
              onClick={() => {
                setChoosing(false)
                void navigate(sessionPath(today, workout.id))
              }}
            >
              <span className="min-w-0 flex-1 truncate">{workout.name}</span>
              {workout.subtitle && <span className="shrink-0 text-small text-muted">{workout.subtitle}</span>}
            </SheetButton>
          ))}
        </div>
      </Sheet>
    </>
  )
}

function TodayList({ items, sport, today, week }: { items: SportDayItem[]; sport: SportData; today: DayKey; week: number }) {
  if (items.length === 0) {
    return <p className="px-4 pb-4 text-small text-muted">{week === 0 ? 'Das Programm hat noch nicht begonnen.' : 'Heute ist Ruhetag. Erholung gehört zum Training.'}</p>
  }
  return (
    <ul className="pb-1">
      {items.map((item) => {
        const { workout, progress, done } = item
        const action = done ? 'Ansehen' : progress.done > 0 ? 'Weiter' : workout.kind === 'run' ? 'Eintragen' : 'Starten'
        return (
          <li key={workout.id}>
            <Link to={sessionPath(today, workout.id)} className="row-press flex items-center gap-3 px-4 py-2.5">
              <MiniRing done={done ? 1 : progress.done} total={done ? 1 : Math.max(1, progress.total)} checked={done} icon={workout.kind === 'run' ? Footprints : Dumbbell} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {workout.name}
                  {item.extra && <span className="font-normal text-muted"> · zusätzlich</span>}
                </span>
                <span className="block truncate text-small text-muted">{describeSportItem(item, sport)}</span>
              </span>
              <span className="shrink-0 rounded-full bg-fill px-3 py-1.5 text-small font-semibold text-accent">{action}</span>
            </Link>
            {!item.daily && !done && workout.kind === 'sets' && item.items.length > 1 && (
              <ol className="mx-4 mb-2 ml-[3.75rem] border-l-[0.5px] border-rule pl-3 text-small">
                {item.items.map((part) => {
                  const exercise = sport.exerciseMap.get(part.exerciseId)!
                  return (
                    <li key={part.exerciseId} className="flex justify-between gap-3 py-0.5">
                      <span className="truncate">{exercise.name}</span>
                      <span className="shrink-0 text-muted tabular-nums">{prescription(part, exercise.perSide)}</span>
                    </li>
                  )
                })}
              </ol>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function WeekList({ weekItems, today }: { weekItems: { day: DayKey; items: SportDayItem[] }[]; today: DayKey }) {
  return (
    <ul>
      {weekItems.map(({ day, items }, index) => {
        const main = items.filter((item) => !item.daily)
        const daily = items.filter((item) => item.daily)
        const isToday = day === today
        return (
          <li key={day} className={groupedRow}>
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-full text-small font-semibold ${isToday ? 'bg-sport text-white' : 'bg-fill'}`}
              aria-label={formatDay(day, { weekday: 'long' })}
            >
              {weekdayShort[index]}
            </span>
            <div className={rowSeparator}>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                {main.length === 0 && <span className="text-small text-muted">Ruhetag</span>}
                {main.map((item) => (
                  <Link
                    key={item.workout.id}
                    to={sessionPath(day, item.workout.id)}
                    className={`pressable inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-small font-medium ${item.done ? 'bg-sport/15' : day < today ? 'bg-fill text-muted' : 'bg-fill'}`}
                  >
                    {item.done && <Check size={14} strokeWidth={3} className="text-sport" aria-label="erledigt" />}
                    {item.workout.name}
                  </Link>
                ))}
              </div>
              {daily.length > 0 && (
                <span className="flex shrink-0 gap-1" aria-label={`${daily.map((item) => item.workout.name).join(', ')}: ${daily.every((item) => item.done) ? 'erledigt' : 'offen'}`}>
                  {daily.map((item) => (
                    <span key={item.workout.id} aria-hidden="true" className={`size-2.5 rounded-full ${item.done ? 'bg-sport' : 'border border-rule'}`} />
                  ))}
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function HistoryCards({ sport, weekItems, today, shown }: { sport: SportData; weekItems: { day: DayKey; items: SportDayItem[] }[]; today: DayKey; shown: (order: string) => string }) {
  const planned = weekItems.flatMap(({ items }) => items.filter((item) => !item.daily && !item.extra))
  const done = weekItems.flatMap(({ items }) => items.filter((item) => !item.daily && item.done))
  const elapsed = weekItems.filter(({ day }) => day <= today)
  const dailyDone = elapsed.filter(({ items }) => items.some((item) => item.daily) && items.filter((item) => item.daily).every((item) => item.done)).length
  const dailyName = weekItems.flatMap(({ items }) => items.filter((item) => item.daily)).at(0)?.workout.name
  const runIds = new Set(sport.workouts.filter((workout) => workout.kind === 'run').map((workout) => workout.id))
  const runs = runHistory(sport.logs, runIds)
  const weekStart = weekItems[0].day
  const weekRuns = runs.filter((run) => run.day >= weekStart && run.day <= today)
  const weekRunMinutes = weekRuns.reduce((sum, run) => sum + (run.minutes ?? 0), 0)
  const recentRuns = runs.slice(-12)
  const painRuns = recentRuns.filter((run) => run.pain !== null)
  const recent = [...sport.logs]
    .filter((log) => log.done || log.sets.some((entry) => entry.done))
    .reverse()
    .slice(0, 8)

  return (
    <>
      <div className={`grid grid-cols-3 gap-2 sm:gap-3 ${shown('order-3')}`}>
        <StatTile compact label="Einheiten" value={`${done.length}/${planned.length}`} detail="diese Woche" icon={Dumbbell} color={color} />
        <StatTile compact label="Laufen" value={shortMinutes(weekRunMinutes)} detail={weekRuns.length === 1 ? '1 Lauf' : `${weekRuns.length} Läufe`} icon={Footprints} color={color} />
        <StatTile compact label="Täglich" value={`${dailyDone}/${elapsed.length}`} detail={dailyName ?? 'Tage'} icon={Repeat} color={color} />
      </div>

      <Widget id="sport-runs" title="Laufen" icon={Activity} color={color} className={shown('order-4')}>
        {recentRuns.length === 0 ? (
          <p className="text-small text-muted">Noch kein Lauf eingetragen. Nach dem Joggen trägst du Minuten, Kilometer und Schmerz an Füßen und Waden ein.</p>
        ) : (
          <div className="flex flex-col gap-5">
            <BarChart
              title="Dauer der letzten Läufe"
              data={recentRuns.map((run) => dayDatum(run.day, run.minutes, 'date'))}
              name="Dauer"
              color={color}
              format={shortMinutes}
              formatTick={minuteTick}
            />
            {painRuns.length > 0 && (
              <div>
                <p className="mb-1 text-small font-semibold">Schmerz Füße und Waden</p>
                <DotChart
                  title="Schmerz Füße und Waden nach den letzten Läufen, 0 bis 10"
                  data={recentRuns.map((run) => dayDatum(run.day, run.pain, 'date'))}
                  name="Schmerz"
                  color="var(--sys-orange)"
                  min={0}
                  max={10}
                  ticks={[0, 5, 10]}
                  tickLabel={(value) => String(value)}
                  format={(value) => `${value} von 10`}
                />
              </div>
            )}
          </div>
        )}
      </Widget>

      <Widget id="sport-recent" title="Zuletzt" icon={History} color="var(--sys-gray)" flush className={shown('order-5')}>
        {recent.length === 0 ? (
          <p className="px-4 pb-3 text-small text-muted">Hier erscheinen deine Einheiten, sobald du die erste abhakst.</p>
        ) : (
          <ul>
            {recent.map((log) => {
              const workout = sport.workoutMap.get(log.workoutId)
              const sets = log.sets.filter((entry) => entry.done).length
              const detail = workout?.kind === 'run'
                ? [log.runMinutes ? `${log.runMinutes} Min` : null, log.runKm ? `${log.runKm.toLocaleString('de-DE')} km` : null, pace(log.runMinutes, log.runKm)].filter(Boolean).join(' · ')
                : sets > 0
                  ? `${sets} ${sets === 1 ? 'Satz' : 'Sätze'}`
                  : 'Erledigt'
              return (
                <li key={log.id} className={groupedRow}>
                  <Link to={sessionPath(log.day, log.workoutId)} className={rowSeparator}>
                    <span className="w-16 shrink-0 text-small text-muted">{formatDay(log.day, { weekday: 'short', day: 'numeric', month: 'numeric' })}</span>
                    <span className="min-w-0 flex-1 truncate">{workout?.name ?? 'Gelöschte Einheit'}</span>
                    <span className="shrink-0 text-small text-muted">{detail || 'Erledigt'}</span>
                    <ChevronRight size={16} className="shrink-0 text-muted/60" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Widget>
    </>
  )
}

function LibraryCards({ sport, shown }: { sport: SportData; shown: (order: string) => string }) {
  return (
    <>
      <Widget
        id="sport-workouts"
        title="Einheiten"
        icon={Timer}
        color="var(--sys-indigo)"
        flush
        className={shown('order-6')}
        action={
          <Link to="/sport/einheiten/neu" className={widgetAction}>
            Neu
          </Link>
        }
      >
        <ul>
          {sport.workouts.map((workout) => (
            <li key={workout.id} className={groupedRow}>
              <Link to={`/sport/einheiten/${encodeURIComponent(workout.id)}`} className={rowSeparator}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{workout.name}</span>
                  <span className="block truncate text-small text-muted">
                    {[workout.subtitle, workout.kind === 'run' ? 'Lauf' : workout.items.length === 0 ? 'Noch keine Übungen' : `${workout.items.length} Übungen`]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-muted/60" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Widget>

      <Widget
        id="sport-exercises"
        title="Übungen"
        icon={Library}
        color="var(--sys-teal)"
        flush
        className={shown('order-7')}
        action={
          <Link to="/sport/uebung/neu" className={widgetAction}>
            Neu
          </Link>
        }
      >
        <ul>
          {sport.exercises.map((exercise) => (
            <li key={exercise.id} className={groupedRow}>
              <ExerciseMedia media={exercise.media} name={exercise.name} thumb className="size-11 shrink-0 rounded-lg bg-fill" />
              <Link to={`/sport/uebung/${encodeURIComponent(exercise.id)}`} className={rowSeparator}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{exercise.name}</span>
                  {exercise.muscles && <span className="block truncate text-small text-muted">{exercise.muscles}</span>}
                </span>
                <ChevronRight size={16} className="shrink-0 text-muted/60" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <Link to="/sport/bildquellen" className="row-press flex min-h-11 items-center gap-2 border-t-[0.5px] border-rule px-4 text-small text-accent">
          Woher die Bilder kommen
        </Link>
      </Widget>
    </>
  )
}
