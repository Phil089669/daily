import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { clockText, type DayKey } from '../../domain/day.ts'
import { endOffset, kindLabels, minutesOf, offsetOf, type Block, type Project } from '../../domain/plan.ts'
import { kindColor, weekdayShort } from './format.ts'
import { hourRange, laneStyle, minVisualMinutes, placeInLanes, rem, surface } from './timeGrid.ts'

const weekdayLong = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

type Props = {
  blocks: Block[]
  projects: Map<string, Project>
  dayStartMinutes: number
  today: DayKey
  /** Weekday of today, Monday = 0. */
  todayIndex: number
  /** Minutes since the day start, for the line at the current time. */
  nowOffset: number
}

type Placed = { block: Block; start: number; end: number }

/** The whole week template at once, like a calendar's week view; for wide screens. */
export function WeekGrid({ blocks, projects, dayStartMinutes, today, todayIndex, nowOffset }: Props) {
  const spans: Placed[] = blocks.map((block) => {
    const start = offsetOf(block.startMinute, dayStartMinutes)
    return { block, start, end: endOffset(start, block.endMinute, dayStartMinutes) }
  })
  const { from, to, hours } = hourRange(
    spans.length > 0 ? spans.flatMap((span) => [span.start, span.end]) : [offsetOf(8 * 60, dayStartMinutes), offsetOf(18 * 60, dayStartMinutes)],
    dayStartMinutes,
  )
  const nowInside = nowOffset >= from && nowOffset <= to

  return (
    <section aria-label="Woche" className="card rounded-[1.375rem] pt-3 pb-3">
      <div className="sticky top-13 z-[4] mr-3 ml-1 grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] bg-sheet py-1.5">
        <span />
        {weekdayShort.map((label, index) => {
          const isToday = index === todayIndex
          return (
            <div key={label} className="group/day flex items-center justify-between gap-1 px-1.5">
              <p
                title={weekdayLong[index]}
                className={`grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-small font-semibold ${isToday ? 'bg-redpen text-white' : ''}`}
              >
                {label}
                {isToday && <span className="sr-only">, heute</span>}
              </p>
              <Link
                to={`/planen/block/neu?tag=${index}`}
                aria-label={`Block am ${weekdayLong[index]} hinzufügen`}
                className="pressable grid size-7 place-items-center rounded-full text-accent opacity-40 group-hover/day:opacity-100 focus-visible:opacity-100"
              >
                <Plus size={17} strokeWidth={2.4} />
              </Link>
            </div>
          )
        })}
      </div>

      <div className="relative mr-3 ml-1" style={{ height: rem(to - from) }}>
        {hours.map((offset) => (
          <div key={offset} aria-hidden="true" className="absolute inset-x-0 flex items-center" style={{ top: rem(offset - from) }}>
            <span className="w-12 shrink-0 -translate-y-px pr-2 text-right text-caption text-muted tabular-nums">
              {clockText(minutesOf(offset, dayStartMinutes))}
            </span>
            <span className="h-px flex-1 bg-rule/60" />
          </div>
        ))}

        <div className="absolute top-0 right-0 bottom-0 left-12 grid grid-cols-7">
          {weekdayShort.map((label, index) => {
            const day = spans.filter((span) => span.block.weekdays.includes(index)).sort((a, b) => a.start - b.start)
            const isToday = index === todayIndex
            return (
              <ul
                key={label}
                aria-label={weekdayLong[index]}
                className={`relative border-l-[0.5px] border-rule/60 px-0.5 ${isToday ? 'bg-accent/[0.04]' : ''}`}
              >
                {placeInLanes(day, (span) => ({ start: span.start, end: Math.max(span.end, span.start + minVisualMinutes) })).map(
                  ({ item, lane, lanes }) => (
                    <WeekBlock
                      key={item.block.id}
                      span={item}
                      lane={lane}
                      lanes={lanes}
                      from={from}
                      project={item.block.projectId ? projects.get(item.block.projectId) : undefined}
                      ended={item.block.validUntil !== null && item.block.validUntil < today}
                    />
                  ),
                )}
                {isToday && nowInside && (
                  <li aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-[3] flex -translate-y-1/2 items-center" style={{ top: rem(nowOffset - from) }}>
                    <span className="-ml-1 size-2 rounded-full bg-redpen" />
                    <span className="h-[2px] flex-1 bg-redpen" />
                  </li>
                )}
              </ul>
            )
          })}
        </div>
      </div>
    </section>
  )
}

type WeekBlockProps = { span: Placed; lane: number; lanes: number; from: number; project: Project | undefined; ended: boolean }

function WeekBlock({ span, lane, lanes, from, project, ended }: WeekBlockProps) {
  const { block } = span
  const height = Math.max(span.end - span.start, minVisualMinutes)
  const compact = height < 50
  const color = project?.color ?? kindColor(block.kind)
  const times = `${clockText(block.startMinute)}–${clockText(block.endMinute)}`
  return (
    <li
      className="absolute"
      style={{ top: rem(span.start - from), height: `calc(${rem(height)} - 2px)`, ...laneStyle(lane, lanes) }}
    >
      <Link
        to={`/planen/block/${block.id}`}
        aria-label={`${block.title}, ${times}, ${project?.name ?? kindLabels[block.kind]}${ended ? ', beendet' : ''}`}
        className={`row-press flex h-full flex-col overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 ${ended ? 'opacity-45' : ''}`}
        style={surface(color, 22)}
      >
        <p className={`text-caption leading-tight font-semibold ${compact ? 'truncate' : 'line-clamp-3'}`}>{block.title}</p>
        {!compact && <p className="mt-0.5 truncate text-[0.68rem] leading-tight text-fg/70 tabular-nums">{times}</p>}
      </Link>
    </li>
  )
}
