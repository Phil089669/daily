import { ChevronRight, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { groupedList, groupedRow, primaryButton, rowSeparator } from '../../components/styles.ts'
import { useHabitData } from '../../data/hooks.ts'
import { usePlanData } from '../../data/planHooks.ts'
import { clockText, weekdayIndex } from '../../domain/day.ts'
import { kindLabels, nowOnTimeline, offsetOf } from '../../domain/plan.ts'
import { useNow } from '../../hooks/useNow.ts'
import { useToday } from '../../hooks/useToday.ts'
import { kindColor, tint, weekdayShort } from './format.ts'
import { WeekGrid } from './WeekGrid.tsx'

const weekdayLong = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

/** The week template: one weekday at a time on phones, the whole week as a grid on wide screens. */
export function WeekPage() {
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  const [params, setParams] = useSearchParams()
  const now = useNow()
  if (!data || !plan) return null

  const requested = Number(params.get('tag'))
  const weekday = Number.isInteger(requested) && params.has('tag') && requested >= 0 && requested <= 6 ? requested : weekdayIndex(today)
  const dayStart = data.settings.dayStartMinutes
  const blocks = plan.blocks
    .filter((block) => block.weekdays.includes(weekday))
    .sort((a, b) => offsetOf(a.startMinute, dayStart) - offsetOf(b.startMinute, dayStart))
  const projects = new Map(plan.projects.map((project) => [project.id, project]))

  return (
    <>
      <PageHeader
        title="Wochenvorlage"
        back="/planen"
        action={
          <Link to={`/planen/block/neu?tag=${weekday}`} aria-label="Block hinzufügen" className="pressable grid size-11 place-items-center rounded-full text-accent">
            <Plus size={24} />
          </Link>
        }
      />
      <div className="hidden lg:block">
        <WeekGrid
          blocks={plan.blocks}
          projects={projects}
          dayStartMinutes={dayStart}
          today={today}
          todayIndex={weekdayIndex(today)}
          nowOffset={nowOnTimeline(now, dayStart, data.settings.timeZone).offset}
        />
      </div>

      <div className="mb-5 lg:hidden">
        <Segmented
          name="weekday"
          legend="Wochentag"
          value={String(weekday)}
          onChange={(value) => setParams({ tag: value }, { replace: true })}
          options={weekdayShort.map((label, index) => ({ value: String(index), label }))}
        />
      </div>

      {blocks.length > 0 ? (
        <ul className={`${groupedList} lg:hidden`} aria-label={weekdayLong[weekday]}>
          {blocks.map((block) => {
            const project = block.projectId ? projects.get(block.projectId) : undefined
            const ended = block.validUntil !== null && block.validUntil < today
            return (
              <li key={block.id} className={`${groupedRow} ${ended ? 'opacity-55' : ''}`}>
                <Link to={`/planen/block/${block.id}`} className={`${rowSeparator} items-stretch`}>
                  <div className="w-11 shrink-0 text-right leading-tight">
                    <p className="text-small font-medium">{clockText(block.startMinute)}</p>
                    <p className="text-caption text-muted">{clockText(block.endMinute)}</p>
                  </div>
                  <span aria-hidden="true" className="w-1 self-stretch rounded-full" style={tint(project?.color ?? kindColor(block.kind))} />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2">{block.title}</p>
                    <p className="truncate text-small text-muted">
                      {[project?.name ?? kindLabels[block.kind], ended ? 'beendet' : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <ChevronRight size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 self-center text-muted/60" />
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="px-1 lg:hidden">
          <p className="mb-4 text-muted">Am {weekdayLong[weekday]} ist noch nichts geplant.</p>
          <Link to={`/planen/block/neu?tag=${weekday}`} className={primaryButton}>
            <Plus size={20} />
            Block hinzufügen
          </Link>
        </div>
      )}
      <p className="mt-4 px-1 text-small text-muted">
        Einzelne Tage änderst du direkt im Tagesplan unter „Heute“: Block antippen, dann ausfallen lassen oder verschieben.
      </p>
    </>
  )
}
