import { Activity } from 'lucide-react'
import { Link } from 'react-router'
import { Rings, type RingValue } from '../../components/charts/Rings.tsx'
import { widgetAction } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import { weekdayIndex, type DayKey } from '../../domain/day.ts'
import { shortMinutes } from '../../domain/focus.ts'
import { weekdayShort } from '../plan/format.ts'

export type DayScore = {
  day: DayKey
  habits: { done: number; due: number }
  focusMinutes: number
  top: { done: number; chosen: number }
}

type Props = {
  score: DayScore
  week: DayScore[]
  focusGoalMinutes: number
  today: DayKey
  /** The day shown on the page. */
  day: DayKey
  onSelectDay: (day: DayKey) => void
}

const share = (done: number, total: number) => (total === 0 ? 0 : done / total)

function ringsOf(score: DayScore, focusGoalMinutes: number): RingValue[] {
  return [
    { label: 'Gewohnheiten', progress: share(score.habits.done, score.habits.due), color: 'var(--chart-habits)' },
    { label: 'Fokus', progress: share(score.focusMinutes, focusGoalMinutes), color: 'var(--chart-focus)' },
    { label: 'Top 3', progress: share(score.top.done, score.top.chosen || 3), color: 'var(--chart-top)' },
  ]
}

/** Three rings for the day, like Apple's activity rings, and the week as small rings underneath. */
export function DayRings({ score, week, focusGoalMinutes, today, day, onSelectDay }: Props) {
  const rows = [
    {
      label: 'Gewohnheiten',
      color: 'var(--chart-habits)',
      value: score.habits.due === 0 ? '–' : `${score.habits.done}/${score.habits.due}`,
      detail: score.habits.due === 0 ? 'nichts fällig' : score.habits.done === score.habits.due ? 'alle erledigt' : 'erledigt',
    },
    { label: 'Fokus', color: 'var(--chart-focus)', value: shortMinutes(score.focusMinutes), detail: `von ${shortMinutes(focusGoalMinutes)}` },
    {
      label: 'Top 3',
      color: 'var(--chart-top)',
      value: score.top.chosen === 0 ? '–' : `${score.top.done}/${score.top.chosen}`,
      detail: score.top.chosen === 0 ? 'noch nicht gewählt' : 'erledigt',
    },
  ]
  const summary = rows.map((row) => `${row.label} ${row.value} ${row.detail}`).join(', ')

  return (
    <Widget
      id="day-rings"
      title="Dein Tag"
      icon={Activity}
      color="var(--chart-habits)"
      action={
        <Link to="/statistik" className={widgetAction}>
          Statistik
        </Link>
      }
    >
      <div className="flex items-center gap-5">
        <Rings rings={ringsOf(score, focusGoalMinutes)} size={7.4} label={summary} />
        <dl className="flex min-w-0 flex-1 flex-col gap-2.5">
          {rows.map((row) => (
            <div key={row.label} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-caption font-semibold text-muted uppercase tracking-wide">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: row.color }} />
                {row.label}
              </dt>
              <dd className="truncate">
                <span className="text-title font-bold">{row.value}</span> <span className="text-small text-muted">{row.detail}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <ol className="mt-4 grid grid-cols-7 gap-1 border-t-[0.5px] border-rule pt-3" aria-label="Diese Woche">
        {week.map((entry) => {
          const future = entry.day > today
          const isShown = entry.day === day
          const isToday = entry.day === today
          const label = weekdayShort[weekdayIndex(entry.day)]
          return (
            <li key={entry.day}>
              <button
                type="button"
                disabled={future}
                onClick={() => onSelectDay(entry.day)}
                aria-current={isShown ? 'date' : undefined}
                aria-label={`${label}${isToday ? ', heute' : ''}${future ? '' : `: Gewohnheiten ${entry.habits.done} von ${entry.habits.due}, Fokus ${shortMinutes(entry.focusMinutes)}`}`}
                className={`pressable flex w-full flex-col items-center gap-1.5 rounded-xl py-1.5 ${isShown ? 'bg-fill' : ''} disabled:opacity-100`}
              >
                <span
                  className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-caption font-semibold ${
                    isToday ? 'bg-redpen text-white' : future ? 'text-muted' : ''
                  }`}
                >
                  {label}
                </span>
                <Rings rings={ringsOf(entry, focusGoalMinutes)} size={2.1} thickness={0.15} empty={future} />
              </button>
            </li>
          )
        })}
      </ol>
    </Widget>
  )
}
