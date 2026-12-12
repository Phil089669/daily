import { Ellipsis } from 'lucide-react'
import { groupedRow, rowSeparator } from '../../components/styles.ts'
import { TickBox } from '../../components/TickBox.tsx'
import type { DayItem } from '../../domain/habits.ts'

type Props = {
  item: DayItem
  detail: string | null
  justTicked: boolean
  onTap: () => void
  onMore: () => void
}

/** The whole row is one tap target; the button on the right opens more actions. */
export function HabitRow({ item, detail, justTicked, onTap, onMore }: Props) {
  const { habit, schedule, state, done } = item
  const isCounter = schedule.target > 1
  return (
    <li className={groupedRow}>
      <button
        type="button"
        onClick={onTap}
        aria-pressed={isCounter ? undefined : done}
        aria-label={detail ? `${habit.name}, ${detail}` : habit.name}
        className="-my-px flex min-h-13 items-center self-stretch"
      >
        <TickBox done={done} skipped={state.skipped} count={isCounter ? state.count : null} target={schedule.target} animate={justTicked} />
      </button>
      <div className={rowSeparator}>
        <button type="button" onClick={onTap} className="min-w-0 flex-1 text-left" tabIndex={-1} aria-hidden="true">
          <span className={`block transition-colors duration-200 ${done ? 'text-muted' : ''}`}>{habit.name}</span>
          {detail && <span className="block text-small text-muted">{detail}</span>}
        </button>
        <button type="button" onClick={onMore} aria-label={`Mehr zu ${habit.name}`} className="pressable -my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted">
          <Ellipsis size={20} />
        </button>
      </div>
    </li>
  )
}
