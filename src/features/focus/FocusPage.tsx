import { CalendarRange, Clock3, FolderKanban, ListChecks, Target, Timer, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { BarChart } from '../../components/charts/BarChart.tsx'
import { PageHeader } from '../../components/PageHeader.tsx'
import { PaneTabs } from '../../components/PaneTabs.tsx'
import { StatTile } from '../../components/StatTile.tsx'
import { useUndo } from '../../components/undoContext.ts'
import { Widget } from '../../components/Widget.tsx'
import { deleteFocus } from '../../data/dayActions.ts'
import { useDayData } from '../../data/dayHooks.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { usePlanData } from '../../data/planHooks.ts'
import { addDays, startOfWeek } from '../../domain/day.ts'
import { isRunning, minutesByDay, minutesByProject, sessionMinutes, shortMinutes } from '../../domain/focus.ts'
import { isProjectActive } from '../../domain/plan.ts'
import { useClock } from '../../hooks/useClock.ts'
import { usePane } from '../../hooks/usePane.ts'
import { useToday } from '../../hooks/useToday.ts'
import { colorVar } from '../plan/format.ts'
import { dayDatum, lastDays, minuteTick } from '../stats/series.ts'
import { FocusTimer } from './FocusTimer.tsx'
import { ScreenTime } from './ScreenTime.tsx'

type FocusPane = 'timer' | 'history' | 'screen'

const focusPanes: { value: FocusPane; label: string }[] = [
  { value: 'timer', label: 'Timer' },
  { value: 'history', label: 'Verlauf' },
  { value: 'screen', label: 'Bildschirmzeit' },
]
const focusPaneIds = focusPanes.map((candidate) => candidate.value)

export function FocusPage() {
  const habitData = useHabitData()
  const plan = usePlanData()
  const days = useDayData()
  const today = useToday(habitData?.settings.dayStartMinutes, habitData?.settings.timeZone)
  const now = useClock((days?.open.length ?? 0) > 0, 15_000)
  const showUndo = useUndo()
  const [pane, setPane] = usePane('focus', focusPaneIds)
  const board = useRef<HTMLDivElement>(null)
  if (!habitData || !plan || !days) return null

  const { focusGoalMinutes, screenGoalMinutes, timeZone } = habitData.settings
  const running = days.open.find((session) => isRunning(session, now)) ?? null
  const projects = new Map(plan.projects.map((project) => [project.id, project]))
  const activeProjects = plan.projects.filter((project) => isProjectActive(project, today))

  const perDay = minutesByDay(days.sessions, now)
  const todayMinutes = perDay.get(today) ?? 0
  const monday = startOfWeek(today)
  const week = Array.from({ length: 7 }, (_, index) => addDays(monday, index))
  const weekMinutes = week.reduce((sum, day) => sum + (perDay.get(day) ?? 0), 0)
  // The same stretch of last week, so a Monday is not compared with a whole week.
  const lastWeekMinutes = week.filter((day) => day <= today).reduce((sum, day) => sum + (perDay.get(addDays(day, -7)) ?? 0), 0)
  const last7 = lastDays(today, 7).reduce((sum, day) => sum + (perDay.get(day) ?? 0), 0) / 7
  const byProject = [...minutesByProject(days.sessions, monday, addDays(monday, 6), now)].sort((a, b) => b[1] - a[1])
  const projectTotal = byProject.reduce((sum, [, minutes]) => sum + minutes, 0)
  const todaySessions = days.sessions.filter((session) => session.day === today).reverse()
  const timeText = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone })

  const delta = weekMinutes - lastWeekMinutes
  // Narrow screens show one tab at a time; wide screens keep the timer on the left and everything else on the right.
  const shown = (of: FocusPane, order: string) => `${order} lg:order-none ${of === pane ? '' : 'max-lg:hidden'}`

  return (
    <>
      <PageHeader
        title="Fokus"
        subtitle={`Heute ${shortMinutes(todayMinutes)} von ${shortMinutes(focusGoalMinutes)}${todayMinutes >= focusGoalMinutes ? ' · Ziel erreicht' : ''}`}
        tabsBelow
      />

      <PaneTabs name="focus-pane" legend="Ansicht" panes={focusPanes} value={pane} onChange={setPane} content={board} />

      <div ref={board} className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-6">
        <div className={`lg:sticky lg:top-16 ${shown('timer', 'order-1')}`}>
          <FocusTimer running={running} open={days.open} projects={activeProjects} today={today} timeZone={timeZone} />
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <div className={`grid grid-cols-3 gap-2 sm:gap-3 ${shown('history', 'order-3')}`}>
            <StatTile compact label="Heute" value={shortMinutes(todayMinutes)} detail={`Ziel ${shortMinutes(focusGoalMinutes)}`} icon={Target} color="var(--chart-focus)" />
            <StatTile
              compact
              label="Woche"
              value={shortMinutes(weekMinutes)}
              detail={lastWeekMinutes === 0 && weekMinutes === 0 ? 'noch nichts' : `${delta >= 0 ? '+' : '−'}${shortMinutes(Math.abs(delta))} zur Vorwoche`}
              tone={delta > 0 ? 'good' : delta < 0 ? 'bad' : 'neutral'}
              icon={CalendarRange}
              color="var(--chart-focus)"
            />
            <StatTile compact label="Ø pro Tag" value={shortMinutes(last7)} detail="letzte 7 Tage" icon={Clock3} color="var(--chart-focus)" />
          </div>

          <Widget id="focus-week" title="Diese Woche" icon={Timer} color="var(--chart-focus)" className={shown('history', 'order-4')}>
            <BarChart
              title="Fokuszeit pro Tag in dieser Woche"
              data={week.map((day) => dayDatum(day, day > today ? null : (perDay.get(day) ?? 0), 'weekday'))}
              name="Fokus"
              color="var(--chart-focus)"
              format={shortMinutes}
              formatTick={minuteTick}
              reference={{ label: `Ziel ${shortMinutes(focusGoalMinutes)}`, value: focusGoalMinutes }}
              highlight={today}
            />
          </Widget>

          <Widget id="focus-projects" title="Nach Projekt" icon={FolderKanban} color="var(--sys-purple)" className={shown('history', 'order-5')}>
            {byProject.length === 0 ? (
              <p className="text-small text-muted">Diese Woche noch keine Fokuszeit. Wähle beim Start ein Projekt, dann siehst du hier, wohin deine Zeit geht.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {byProject.map(([projectId, minutes]) => {
                  const project = projectId ? projects.get(projectId) : undefined
                  const color = project ? colorVar(project.color) : 'var(--sys-gray)'
                  return (
                    <li key={projectId ?? 'none'}>
                      <div className="mb-1 flex items-baseline justify-between gap-2 text-small">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                          <span className="truncate">{project?.name ?? 'Ohne Projekt'}</span>
                        </span>
                        <span className="shrink-0 text-muted">{shortMinutes(minutes)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-fill" aria-hidden="true">
                        <div className="h-full rounded-full" style={{ width: `${(minutes / projectTotal) * 100}%`, backgroundColor: color }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Widget>

          <Widget id="focus-today" title="Heute" icon={ListChecks} color="var(--sys-blue)" flush className={shown('timer', 'order-2')}>
            {todaySessions.length === 0 ? (
              <p className="px-4 pb-3 text-small text-muted">Noch kein Fokusblock heute.</p>
            ) : (
              <ul>
                {todaySessions.map((session) => {
                  const project = session.projectId ? projects.get(session.projectId) : undefined
                  const open = session.endedAt === null
                  return (
                    <li key={session.id} className="group/row flex items-center gap-3 pl-4">
                      <span
                        aria-hidden="true"
                        className="h-9 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: project ? colorVar(project.color) : 'var(--chart-focus)' }}
                      />
                      <div className="flex min-w-0 flex-1 items-center gap-3 border-b-[0.5px] border-rule py-2.5 pr-2 group-last/row:border-b-0">
                        <div className="min-w-0 flex-1">
                          <p className="truncate">{session.label ?? project?.name ?? 'Fokus'}</p>
                          <p className="truncate text-small text-muted">
                            {timeText(session.startedAt)}–{open ? 'läuft' : timeText(session.endedAt!)}
                            {session.label && project ? ` · ${project.name}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold">{shortMinutes(sessionMinutes(session, now))}</span>
                        <button
                          type="button"
                          aria-label="Fokusblock löschen"
                          onClick={async () => showUndo('Fokusblock gelöscht', await deleteFocus(store, session))}
                          className="pressable grid size-10 shrink-0 place-items-center rounded-full text-muted"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Widget>

          <div className={shown('screen', 'order-6')}>
            <ScreenTime entries={days.entries} today={today} goalMinutes={screenGoalMinutes} />
          </div>
        </div>
      </div>
    </>
  )
}
