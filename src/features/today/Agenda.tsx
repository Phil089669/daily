import { ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { groupedList, groupedRow, groupHeader, rowSeparator } from '../../components/styles.ts'
import { clockText } from '../../domain/day.ts'
import { kindLabels, minutesOf, type PlanItem, type Project } from '../../domain/plan.ts'
import { itemTimes, kindColor, tint } from '../plan/format.ts'

type Props = {
  items: PlanItem[]
  dayStartMinutes: number
  /** Minutes since the day start, only when the day shown is today. */
  nowOffset: number | null
  projects: Map<string, Project>
  onSelect: (item: PlanItem) => void
}

function subtitle(item: PlanItem, projects: Map<string, Project>): string | null {
  const parts: string[] = []
  if (item.cancelled) parts.push('Fällt heute aus')
  else if (item.changed) parts.push('Nur heute geändert')
  const project = item.projectId ? projects.get(item.projectId) : undefined
  if (project) parts.push(project.name)
  else if (item.kind !== 'market' && item.source === 'block') parts.push(kindLabels[item.kind])
  if (item.detail) parts.push(item.detail)
  return parts.length > 0 ? parts.join(' · ') : null
}

/** The day as a list in time order, with a red line at the current time. */
export function Agenda({ items, dayStartMinutes, nowOffset, projects, onSelect }: Props) {
  if (items.length === 0) return null
  // The line goes before the first item that starts later; all-day items stay above it.
  const lineBefore = nowOffset === null ? -1 : items.findIndex((item) => item.start !== null && item.start > nowOffset)
  const lineIndex = nowOffset === null ? -1 : lineBefore === -1 ? items.length : lineBefore

  return (
    <section aria-labelledby="agenda" className="mb-6">
      <h2 id="agenda" className={groupHeader}>
        Tagesplan
      </h2>
      <ul className={groupedList}>
        {items.map((item, index) => {
          const times = itemTimes(item, dayStartMinutes)
          const past = nowOffset !== null && item.start !== null && (item.end ?? item.start) <= nowOffset
          const running = nowOffset !== null && item.start !== null && item.end !== null && item.start <= nowOffset && nowOffset < item.end
          const interactive = item.source !== 'market'
          const text = subtitle(item, projects)
          const project = item.projectId ? projects.get(item.projectId) : undefined
          const content = (
            <>
              <div className="w-11 shrink-0 text-right leading-tight">
                {times ? (
                  <>
                    <p className={`text-small font-medium ${running ? 'text-accent' : ''}`}>{times.start}</p>
                    {times.end && <p className="text-caption text-muted">{times.end}</p>}
                  </>
                ) : (
                  <p className="text-caption text-muted">ganztägig</p>
                )}
              </div>
              <span
                aria-hidden="true"
                className={`w-1 self-stretch rounded-full ${item.source === 'market' ? 'opacity-50' : ''}`}
                style={tint(project?.color ?? kindColor(item.kind))}
              />
              <div className="min-w-0 flex-1 text-left">
                <p className={`line-clamp-2 ${item.cancelled ? 'text-muted line-through' : item.source === 'market' ? 'text-muted' : ''}`}>{item.title}</p>
                {(text || item.deadline) && (
                  <p className="truncate text-small text-muted">
                    {item.deadline && <span className="font-semibold text-redpen">Frist{text ? ' · ' : ''}</span>}
                    {text}
                  </p>
                )}
              </div>
              {interactive && <ChevronRight size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 self-center text-muted/60" />}
            </>
          )
          return (
            <Fragment key={item.key}>
              {index === lineIndex && <NowLine offset={nowOffset!} dayStartMinutes={dayStartMinutes} />}
              <li className={`${groupedRow} ${past && !running ? 'opacity-55' : ''}`}>
                {interactive ? (
                  <button type="button" onClick={() => onSelect(item)} className={`${rowSeparator} items-stretch`}>
                    {content}
                  </button>
                ) : (
                  <div className={`${rowSeparator} items-stretch`}>{content}</div>
                )}
              </li>
            </Fragment>
          )
        })}
        {lineIndex === items.length && <NowLine offset={nowOffset!} dayStartMinutes={dayStartMinutes} />}
      </ul>
    </section>
  )
}

function NowLine({ offset, dayStartMinutes }: { offset: number; dayStartMinutes: number }) {
  return (
    <li className="flex h-6 items-center gap-2 pr-4 pl-4" aria-label={`Jetzt, ${clockText(minutesOf(offset, dayStartMinutes))}`}>
      <span className="w-11 shrink-0 text-right text-caption font-semibold text-redpen">{clockText(minutesOf(offset, dayStartMinutes))}</span>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-redpen" />
      <span aria-hidden="true" className="-ml-2 h-[1.5px] flex-1 bg-redpen" />
    </li>
  )
}
