import { CalendarDays, CalendarPlus } from 'lucide-react'
import { Link } from 'react-router'
import { quietButton, widgetAction } from '../../components/styles.ts'
import { clockText } from '../../domain/day.ts'
import { kindLabels, minutesOf, type ColorName, type PlanItem, type Project } from '../../domain/plan.ts'
import { colorVar, itemTimes, kindColor } from '../plan/format.ts'
import { hourRange, laneStyle, minVisualMinutes, placeInLanes, rem, surface } from '../plan/timeGrid.ts'

type Props = {
  items: PlanItem[]
  dayStartMinutes: number
  /** Minutes since the day start, only when the day shown is today. */
  nowOffset: number | null
  projects: Map<string, Project>
  onSelect: (item: PlanItem) => void
}

/** The day as a timetable: blocks sized by their length, market hours in their own lane, a red line at the current time. */
export function DayTimeline({ items, dayStartMinutes, nowOffset, projects, onSelect }: Props) {
  const allDay = items.filter((item) => item.start === null)
  const timed = items.filter((item) => item.start !== null)
  const ranges = timed.filter((item) => item.source !== 'market' && item.end !== null)
  const points = timed.filter((item) => item.source !== 'market' && item.end === null)
  const market = timed.filter((item) => item.source === 'market')

  const colorOf = (item: PlanItem): ColorName =>
    (item.projectId ? projects.get(item.projectId)?.color : undefined) ?? kindColor(item.kind)

  if (timed.length === 0 && allDay.length === 0) {
    return (
      <section aria-labelledby="timeline" className="card rounded-[1.375rem] p-5">
        <h2 id="timeline" className="text-title font-semibold">
          Tagesplan
        </h2>
        <p className="mt-1 text-small text-muted">Für diesen Tag ist nichts geplant.</p>
        <Link to="/planen/woche" className={`${quietButton} -ml-3 mt-1 font-semibold`}>
          <CalendarPlus size={19} />
          Wochenvorlage öffnen
        </Link>
      </section>
    )
  }

  const edges = timed.flatMap((item) => [item.start!, item.end ?? item.start! + 30])
  if (nowOffset !== null) edges.push(nowOffset)
  const { from, to, hours } = hourRange(edges, dayStartMinutes)

  const hasMarket = market.length > 0
  const nowInside = nowOffset !== null && nowOffset >= from && nowOffset <= to

  return (
    <section aria-labelledby="timeline" className="card rounded-[1.375rem] pt-3.5 pb-3">
      <div className="mb-3 flex items-center gap-2.5 px-4">
        <span aria-hidden="true" className="chip-ring grid size-8 shrink-0 place-items-center rounded-full bg-fill text-[var(--sys-teal)]">
          <CalendarDays size={16} strokeWidth={2.3} />
        </span>
        <h2 id="timeline" className="flex-1 text-title font-semibold">
          Tagesplan
        </h2>
        <Link to="/planen/woche" className={widgetAction}>
          Vorlage
        </Link>
      </div>

      {allDay.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-1.5 px-4">
          {allDay.map((item) => {
            const interactive = item.source !== 'market'
            const content = (
              <>
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: colorVar(colorOf(item)) }} />
                {item.deadline && <span className="font-semibold text-redpen">Frist</span>}
                <span className="truncate">{item.title}</span>
              </>
            )
            const className = 'flex max-w-full items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-small'
            return (
              <li key={item.key} className="max-w-full">
                {interactive ? (
                  <button type="button" onClick={() => onSelect(item)} className={`pressable ${className}`}>
                    {content}
                  </button>
                ) : (
                  <span className={`${className} text-muted`}>{content}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {timed.length > 0 && (
        <div className="relative mr-3 ml-1" style={{ height: rem(to - from) }}>
          {/* Hour lines */}
          {hours.map((offset) => (
            <div key={offset} aria-hidden="true" className="absolute inset-x-0 flex items-center" style={{ top: rem(offset - from) }}>
              <span className="w-12 shrink-0 -translate-y-px pr-2 text-right text-caption text-muted tabular-nums">
                {clockText(minutesOf(offset, dayStartMinutes))}
              </span>
              <span className="h-px flex-1 bg-rule/60" />
            </div>
          ))}

          <div className={`absolute top-0 bottom-0 left-12 ${hasMarket ? 'right-[3.75rem]' : 'right-0'}`}>
            {placeInLanes(ranges, (item) => ({ start: item.start!, end: Math.max(item.end!, item.start! + minVisualMinutes) })).map(({ item, lane, lanes }) => (
              <Block
                key={item.key}
                item={item}
                color={colorOf(item)}
                project={item.projectId ? projects.get(item.projectId) : undefined}
                top={item.start! - from}
                height={Math.max(item.end! - item.start!, minVisualMinutes)}
                lane={lane}
                lanes={lanes}
                dayStartMinutes={dayStartMinutes}
                past={nowOffset !== null && item.end! <= nowOffset}
                running={nowOffset !== null && item.start! <= nowOffset && nowOffset < item.end!}
                onSelect={onSelect}
              />
            ))}
            {points.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelect(item)}
                className="pressable absolute inset-x-0 z-[2] flex -translate-y-1/2 items-center gap-1.5"
                style={{ top: rem(item.start! - from) }}
                aria-label={`${clockText(minutesOf(item.start!, dayStartMinutes))}, ${item.deadline ? 'Frist: ' : ''}${item.title}`}
              >
                <span
                  className="flex min-w-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-semibold text-white shadow-md"
                  style={{ backgroundColor: item.deadline ? 'var(--redpen)' : colorVar(colorOf(item)) }}
                >
                  <span className="tabular-nums">{clockText(minutesOf(item.start!, dayStartMinutes))}</span>
                  <span className="truncate">{item.title}</span>
                </span>
                <span aria-hidden="true" className="h-0.5 flex-1 rounded-full opacity-60" style={{ backgroundColor: item.deadline ? 'var(--redpen)' : colorVar(colorOf(item)) }} />
              </button>
            ))}
          </div>

          {hasMarket && (
            <div className="absolute top-0 right-0 bottom-0 w-14" aria-label="Börsenzeiten" role="list">
              {market.map((item) => {
                const times = itemTimes(item, dayStartMinutes)
                const label = item.title.startsWith('US') ? 'US' : 'CME'
                if (item.end === null) {
                  return (
                    <div
                      key={item.key}
                      role="listitem"
                      aria-label={`${times?.start} ${item.title}`}
                      title={`${times?.start} ${item.title}`}
                      className="absolute inset-x-0 flex -translate-y-1/2 items-center justify-center"
                      style={{ top: rem(item.start! - from) }}
                    >
                      <span className="rounded-full bg-fill px-1.5 py-0.5 text-[0.65rem] font-semibold text-muted">
                        {item.title.includes('öffnet') ? `${label} auf` : `${label} zu`}
                      </span>
                    </div>
                  )
                }
                const pause = item.title.includes('Pause')
                return (
                  <div
                    key={item.key}
                    role="listitem"
                    aria-label={`${item.title}, ${times?.start} bis ${times?.end}${item.detail ? `, ${item.detail}` : ''}`}
                    title={`${item.title} ${times?.start}–${times?.end}${item.detail ? ` · ${item.detail}` : ''}`}
                    className={`absolute inset-x-0.5 overflow-hidden rounded-md border-l-2 px-1 py-0.5 ${pause ? 'striped' : ''}`}
                    style={{
                      top: rem(item.start! - from),
                      height: rem(Math.max(item.end - item.start!, minVisualMinutes)),
                      ...(pause ? { borderLeftColor: 'var(--muted)' } : surface('yellow', 18)),
                    }}
                  >
                    <p className="text-[0.65rem] leading-tight font-semibold">{pause ? 'CME' : label}</p>
                    <p className="text-[0.6rem] leading-tight text-muted">{pause ? 'Pause' : times?.start}</p>
                  </div>
                )
              })}
            </div>
          )}

          {nowInside && (
            <div
              aria-label={`Jetzt, ${clockText(minutesOf(nowOffset, dayStartMinutes))}`}
              className="pointer-events-none absolute inset-x-0 z-[3] flex -translate-y-1/2 items-center"
              style={{ top: rem(nowOffset - from) }}
            >
              <span className="w-12 shrink-0 pr-1 text-right">
                <span className="rounded-full bg-redpen px-1.5 py-0.5 text-[0.65rem] font-bold text-white tabular-nums">
                  {clockText(minutesOf(nowOffset, dayStartMinutes))}
                </span>
              </span>
              <span aria-hidden="true" className="h-[2px] flex-1 bg-redpen" />
            </div>
          )}
        </div>
      )}
    </section>
  )
}

type BlockProps = {
  item: PlanItem
  color: ColorName
  project: Project | undefined
  top: number
  height: number
  lane: number
  lanes: number
  dayStartMinutes: number
  past: boolean
  running: boolean
  onSelect: (item: PlanItem) => void
}

function Block({ item, color, project, top, height, lane, lanes, dayStartMinutes, past, running, onSelect }: BlockProps) {
  const times = itemTimes(item, dayStartMinutes)
  const compact = height < 45
  const meta = [
    `${times?.start}–${times?.end}`,
    item.cancelled ? 'fällt aus' : item.changed ? 'nur heute' : null,
    project?.name ?? (item.source === 'block' ? kindLabels[item.kind as keyof typeof kindLabels] : null),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      aria-label={`${item.title}, ${meta}`}
      className={`row-press absolute overflow-hidden rounded-lg border-l-[3px] text-left transition-opacity ${
        compact ? 'flex items-center gap-2 px-2' : 'flex flex-col justify-start px-2.5 py-1.5'
      } ${item.cancelled ? 'striped' : ''} ${past && !running ? 'opacity-55' : ''} ${running ? 'shadow-lg ring-1' : ''}`}
      style={{
        top: rem(top),
        height: `calc(${rem(height)} - 2px)`,
        ...laneStyle(lane, lanes),
        ...(item.cancelled ? { borderLeftColor: colorVar(color), backgroundColor: 'var(--sheet)' } : surface(color, running ? 34 : 22)),
        ...(running ? { ['--tw-ring-color' as string]: colorVar(color) } : {}),
      }}
    >
      <p className={`w-full min-w-0 text-small leading-tight font-semibold ${compact ? 'truncate' : 'line-clamp-2'} ${item.cancelled ? 'text-muted line-through' : ''}`}>
        {item.title}
      </p>
      <p className={`truncate text-caption leading-tight text-fg/70 ${compact ? 'shrink-0' : 'mt-0.5 w-full'}`}>{compact ? times?.start : meta}</p>
    </button>
  )
}
