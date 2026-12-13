import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { groupedRow, rowSeparator } from '../../components/styles.ts'
import { TickBox } from '../../components/TickBox.tsx'
import type { DayKey } from '../../domain/day.ts'
import { sessionPath, type SportDayItem } from '../sport/day.ts'

type Props = {
  item: SportDayItem
  day: DayKey
  detail: string
  justTicked: boolean
  onTick: () => void
}

/** A workout among the habits: the circle ticks it off as a whole, the row opens the session. */
export function SportRow({ item, day, detail, justTicked, onTick }: Props) {
  const { workout, done } = item
  return (
    <li className={groupedRow}>
      <button
        type="button"
        onClick={onTick}
        aria-pressed={done}
        aria-label={`${workout.name} als erledigt markieren`}
        className="-my-px flex min-h-13 items-center self-stretch"
      >
        <TickBox done={done} skipped={false} count={null} animate={justTicked} />
      </button>
      <Link to={sessionPath(day, workout.id)} className={rowSeparator}>
        <span className="min-w-0 flex-1">
          <span className={`block transition-colors duration-200 ${done ? 'text-muted' : ''}`}>{workout.name}</span>
          <span className="block text-small text-muted">{detail}</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </li>
  )
}
