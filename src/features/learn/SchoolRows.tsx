import { ChevronRight, ExternalLink } from 'lucide-react'
import { groupedRow, rowSeparator } from '../../components/styles.ts'
import { TickBox } from '../../components/TickBox.tsx'
import { clockText, formatDay, type DayKey } from '../../domain/day.ts'
import { daysUntil, deadlineText, dueText, sourceName, type SchoolItem } from '../../domain/school.ts'

/** "08:00–08:45", "ab 18:00" or null. */
function timeText(item: SchoolItem): string | null {
  if (item.startMinutes === null) return null
  return item.endMinutes === null ? clockText(item.startMinutes) : `${clockText(item.startMinutes)}–${clockText(item.endMinutes)}`
}

function SubjectTag({ subject }: { subject: string | null }) {
  if (!subject) return null
  return <span className="mr-1.5 inline-block rounded-md bg-fill px-1.5 py-px text-caption font-semibold text-fg">{subject}</span>
}

type TodoProps = {
  item: SchoolItem
  done: boolean
  today: DayKey
  justTicked: boolean
  onTick: () => void
  onOpen: () => void
}

/** Homework or an IServ task: the circle ticks it off, the row opens the full text. */
export function SchoolTodoRow({ item, done, today, justTicked, onTick, onOpen }: TodoProps) {
  const overdue = !done && item.day < today
  return (
    <li className={groupedRow}>
      <button
        type="button"
        onClick={onTick}
        aria-pressed={done}
        aria-label={`${item.title} als erledigt markieren`}
        className="-my-px flex min-h-13 items-center self-stretch"
      >
        <TickBox done={done} skipped={false} count={null} animate={justTicked} />
      </button>
      <button type="button" onClick={onOpen} className={`${rowSeparator} text-left`}>
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 transition-colors duration-200 ${done ? 'text-muted' : ''}`}>{item.title}</span>
          <span className="mt-0.5 flex items-center text-small text-muted">
            <SubjectTag subject={item.subject} />
            <span className={`truncate ${overdue ? 'font-semibold text-redpen' : ''}`}>
              {deadlineText(item.day, today)} · {sourceName[item.source]}
            </span>
          </span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </button>
    </li>
  )
}

/** An exam with the days left in a big number, like "Demnächst" on Heute. */
export function ExamRow({ item, today, onOpen }: { item: SchoolItem; today: DayKey; onOpen: () => void }) {
  const days = daysUntil(item.day, today)
  const color = days <= 2 ? 'var(--redpen)' : days <= 7 ? 'var(--sys-orange)' : 'var(--sys-purple)'
  const when = [formatDay(item.day, { weekday: 'short', day: 'numeric', month: 'short' }), timeText(item), item.extra.room].filter(Boolean).join(' · ')
  return (
    <li className={groupedRow}>
      <button type="button" onClick={onOpen} className="-ml-4 flex min-w-0 flex-1 items-center gap-3.5 pl-4 text-left" aria-label={`${item.title}, ${dueText(item.day, today)}, ${when}`}>
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-content-center rounded-xl text-center leading-none"
          style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
        >
          {days === 0 ? (
            <span className="text-small font-bold">Heute</span>
          ) : (
            <>
              <span className="text-title font-bold tabular-nums">{days}</span>
              <span className="mt-0.5 text-[0.6rem] font-semibold tracking-wide uppercase">{days === 1 ? 'Tag' : 'Tage'}</span>
            </>
          )}
        </span>
        <span className={rowSeparator}>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 font-medium">{item.title}</span>
            <span className="block truncate text-small text-muted">{when}</span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
        </span>
      </button>
    </li>
  )
}

/** One lesson: time, subject, room; cancelled ones struck through in red, changed ones in orange. */
export function LessonRow({ item }: { item: SchoolItem }) {
  const cancelled = item.status === 'cancelled'
  const changed = item.status === 'irregular'
  const place = [item.extra.room, item.extra.teacher].filter(Boolean).join(' · ')
  // "Entfall" in the text says nothing the red label does not.
  const note = cancelled && item.details && /^entf/i.test(item.details) ? null : item.details
  return (
    <li className={groupedRow}>
      <span className="w-12 shrink-0 text-small leading-tight text-muted tabular-nums">
        {item.startMinutes !== null && clockText(item.startMinutes)}
        <br />
        {item.endMinutes !== null && clockText(item.endMinutes)}
      </span>
      <span className={rowSeparator}>
        <span className="min-w-0 flex-1">
          <span className={`block font-medium ${cancelled ? 'text-redpen line-through decoration-2' : ''}`}>{item.title}</span>
          {(place || note || cancelled || changed) && (
            <span className="block truncate text-small text-muted">
              {cancelled && <span className="font-semibold text-redpen">Entfällt · </span>}
              {changed && <span className="font-semibold text-[var(--sys-orange)]">Geändert · </span>}
              {[place, note].filter(Boolean).join(' · ')}
            </span>
          )}
        </span>
      </span>
    </li>
  )
}

/** An IServ event or notice. */
export function NoticeRow({ item, today, onOpen }: { item: SchoolItem; today: DayKey; onOpen: () => void }) {
  const when = item.kind === 'event' ? [dueText(item.day, today), timeText(item), item.extra.location].filter(Boolean).join(' · ') : dueText(item.day, today)
  return (
    <li className={groupedRow}>
      <button type="button" onClick={onOpen} className={`${rowSeparator} text-left`}>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2">{item.title}</span>
          <span className="block truncate text-small text-muted">
            {item.subject ? `${item.subject} · ` : ''}
            {when}
          </span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
      </button>
    </li>
  )
}

/** The full text of an item, with a link to IServ when there is one. */
export function SchoolItemDetails({ item, today }: { item: SchoolItem; today: DayKey }) {
  const facts = [
    item.subject,
    item.kind === 'lesson' || item.kind === 'exam' || item.kind === 'event'
      ? [formatDay(item.day, { weekday: 'long', day: 'numeric', month: 'long' }), timeText(item)].filter(Boolean).join(', ')
      : item.kind === 'notice'
        ? dueText(item.day, today)
        : `fällig ${dueText(item.day, today)} (${formatDay(item.day, { weekday: 'short', day: 'numeric', month: 'numeric' })})`,
    item.extra.room,
    item.extra.teacher,
    item.extra.location,
    sourceName[item.source],
  ].filter(Boolean)
  return (
    <div>
      <p className="text-small text-muted">{facts.join(' · ')}</p>
      {item.details && item.details !== item.title && <p className="mt-3 whitespace-pre-line">{item.details}</p>}
      {item.url && (
        <a href={item.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 font-semibold text-accent">
          <ExternalLink size={18} aria-hidden="true" />
          In IServ öffnen
        </a>
      )}
    </div>
  )
}
