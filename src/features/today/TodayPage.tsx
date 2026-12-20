import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useSession } from '../../app/sessionContext.ts'
import { PageHeader } from '../../components/PageHeader.tsx'
import { PaneTabs } from '../../components/PaneTabs.tsx'
import { groupedRow, iconButton, primaryButton, quietButton, rowSeparator, widgetAction } from '../../components/styles.ts'
import { useUndo } from '../../components/undoContext.ts'
import { Widget } from '../../components/Widget.tsx'
import { tap } from '../../data/actions.ts'
import { useDayData, type DayData } from '../../data/dayHooks.ts'
import { useHabitData, type HabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { usePlanData, type PlanData } from '../../data/planHooks.ts'
import { setWorkoutDone } from '../../data/sportActions.ts'
import { useSchoolData, type SchoolData } from '../../data/schoolHooks.ts'
import { useSportData, type SportData } from '../../data/sportHooks.ts'
import { addDays, formatDay, logicalDay, startOfWeek, wallTime, type DayKey } from '../../domain/day.ts'
import { minutesByDay } from '../../domain/focus.ts'
import { itemsForDay, type DayItem } from '../../domain/habits.ts'
import { isConnected, isDone, todosBetween } from '../../domain/school.ts'
import { buildDayPlan, isProjectActive, nowAndNext, nowOnTimeline, upcoming, type PlanItem } from '../../domain/plan.ts'
import { streak } from '../../domain/streaks.ts'
import { useNow } from '../../hooks/useNow.ts'
import { usePane } from '../../hooks/usePane.ts'
import { useToday } from '../../hooks/useToday.ts'
import { describeProgress, describeStreak } from '../habits/describe.ts'
import { describeSportItem, sportForDay, type SportDayItem } from '../sport/day.ts'
import { BlockDaySheet } from './BlockDaySheet.tsx'
import { DayRings, type DayScore } from './DayRings.tsx'
import { DayTimeline } from './DayTimeline.tsx'
import { FocusWidget } from './FocusWidget.tsx'
import { HabitActions } from './HabitActions.tsx'
import { HabitRow } from './HabitRow.tsx'
import { NowCard } from './NowCard.tsx'
import { QuickCapture } from './QuickCapture.tsx'
import { Review } from './Review.tsx'
import { SchoolWidget } from './SchoolWidget.tsx'
import { QuantWidget } from '../quant/QuantWidget.tsx'
import { SportRow } from './SportRow.tsx'
import { TaskList } from './TaskList.tsx'
import { TopThree } from './TopThree.tsx'
import { Upcoming } from './Upcoming.tsx'

const dayPattern = /^\d{4}-\d{2}-\d{2}$/

export function TodayPage() {
  const data = useHabitData()
  const plan = usePlanData()
  const days = useDayData()
  const sport = useSportData()
  const school = useSchoolData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  const [params, setParams] = useSearchParams()
  const requested = params.get('tag')
  // Past days can be filled in; the future cannot.
  const day = requested && dayPattern.test(requested) && requested < today ? requested : today

  if (!data || !plan || !days || !sport || !school) return null
  const goTo = (target: DayKey) => setParams(target === today ? {} : { tag: target }, { replace: true })
  return <DayView data={data} plan={plan} days={days} sport={sport} school={school} day={day} today={today} goTo={goTo} />
}

type Group = { id: string; name: string | null; items: DayItem[] }

/** Items arrive sorted by category, so neighbours form the groups. */
function groupByCategory(items: DayItem[], data: HabitData): Group[] {
  const names = new Map(data.categories.map((category) => [category.id, category.name]))
  const groups: Group[] = []
  for (const item of items) {
    const id = item.habit.categoryId && names.has(item.habit.categoryId) ? item.habit.categoryId : ''
    let group = groups.at(-1)
    if (!group || group.id !== id) {
      group = { id, name: names.get(id) ?? null, items: [] }
      groups.push(group)
    }
    group.items.push(item)
  }
  return groups
}

function tapMessage(item: DayItem): string {
  const { habit, schedule, state } = item
  if (state.skipped) return `„${habit.name}“ nicht mehr ausgesetzt`
  if (schedule.target > 1) return `${habit.name}: ${state.count + 1} von ${schedule.target}`
  return state.count >= 1 ? `„${habit.name}“ nicht mehr erledigt` : `„${habit.name}“ erledigt`
}

function greeting(now: Date, timeZone: string, name: string): string {
  const hour = wallTime(now, timeZone).minutes / 60
  const text = hour >= 4 && hour < 11 ? 'Guten Morgen' : hour >= 11 && hour < 17 ? 'Hallo' : hour >= 17 && hour < 22 ? 'Guten Abend' : 'Gute Nacht'
  return name.trim() ? `${text}, ${name.trim()}` : text
}

function DaySwitcher({ day, today, goTo }: { day: DayKey; today: DayKey; goTo: (day: DayKey) => void }) {
  const isToday = day === today
  return (
    <div className="mb-1 flex shrink-0 items-center rounded-full bg-fill p-0.5" role="group" aria-label="Tag wählen">
      <button type="button" onClick={() => goTo(addDays(day, -1))} aria-label="Vorheriger Tag" className={`${iconButton} size-9`}>
        <ChevronLeft size={20} strokeWidth={2.4} />
      </button>
      <button
        type="button"
        onClick={() => goTo(today)}
        disabled={isToday}
        className="pressable h-9 rounded-full px-2.5 text-small font-semibold text-accent disabled:text-muted"
      >
        Heute
      </button>
      <button type="button" onClick={() => goTo(addDays(day, 1))} disabled={isToday} aria-label="Nächster Tag" className={`${iconButton} size-9`}>
        <ChevronRight size={20} strokeWidth={2.4} />
      </button>
    </div>
  )
}

type TodayPane = 'overview' | 'plan' | 'tasks' | 'summary'

const todayPanes: { value: TodayPane; label: string }[] = [
  { value: 'overview', label: 'Übersicht' },
  { value: 'plan', label: 'Plan' },
  { value: 'tasks', label: 'Aufgaben' },
  { value: 'summary', label: 'Bilanz' },
]

type DayViewProps = {
  data: HabitData
  plan: PlanData
  days: DayData
  sport: SportData
  school: SchoolData
  day: DayKey
  today: DayKey
  goTo: (day: DayKey) => void
}

function DayView({ data, plan, days, sport, school, day, today, goTo }: DayViewProps) {
  const session = useSession()
  const showUndo = useUndo()
  const navigate = useNavigate()
  const now = useNow()
  const [justTicked, setJustTicked] = useState<string | null>(null)
  const [actionsFor, setActionsFor] = useState<DayItem | null>(null)
  const [blockFor, setBlockFor] = useState<string | null>(null)

  const { dayStartMinutes, timeZone, markets, focusGoalMinutes, name } = data.settings
  const projects = useMemo(() => new Map(plan.projects.map((project) => [project.id, project])), [plan.projects])
  const taskMap = useMemo(() => new Map(plan.tasks.map((task) => [task.id, task])), [plan.tasks])
  const planItems = useMemo(
    () =>
      buildDayPlan({
        day,
        dayStartMinutes,
        timeZone,
        blocks: plan.blocks,
        changes: plan.changes,
        appointments: plan.appointments,
        projects: plan.projects,
        markets,
      }),
    [day, dayStartMinutes, timeZone, plan, markets],
  )
  const position = nowOnTimeline(now, dayStartMinutes, timeZone)
  const nowOffset = position.day === day ? position.offset : null
  const activeAppointments = plan.appointments.filter((appointment) => {
    const project = appointment.projectId ? projects.get(appointment.projectId) : undefined
    return !project || isProjectActive(project, today)
  })
  // By project in the order of the project list; loose tasks last.
  const projectRank = (projectId: string | null) => (projectId ? (projects.get(projectId)?.sortOrder ?? 1e9) : 1e9)
  const liveTasks = plan.tasks
    .filter((task) => {
      const project = task.projectId ? projects.get(task.projectId) : undefined
      return !project || isProjectActive(project, today)
    })
    .sort((a, b) => projectRank(a.projectId) - projectRank(b.projectId) || a.sortOrder - b.sortOrder)
  const visibleTasks = liveTasks.filter(
    (task) => !task.done || (task.doneAt !== null && logicalDay(new Date(task.doneAt), dayStartMinutes, timeZone) === today),
  )
  const openTaskList = liveTasks.filter((task) => !task.done)

  const items = useMemo(() => itemsForDay(data.habits, data.states, day), [data, day])
  const groups = groupByCategory(items, data)
  const showGroupNames = groups.some((group) => group.name !== null)
  const sportItems = sportForDay(sport, data.settings, day)
  // Workouts count like habits: in the summary, the rings and the week.
  const dueCount = items.length + sportItems.length
  const doneCount = items.filter((item) => item.done).length + sportItems.filter((item) => item.done).length
  const isToday = day === today
  // Past days have no task list, so no tab for it.
  const panes = isToday ? todayPanes : todayPanes.filter((candidate) => candidate.value !== 'tasks')
  const [pane, setPane] = usePane('today', panes.map((candidate) => candidate.value))
  const board = useRef<HTMLDivElement>(null)
  const entry = days.entries.get(day)
  const focusPerDay = minutesByDay(days.sessions, now)

  const scoreOf = (target: DayKey): DayScore => {
    const due = target === day ? items : itemsForDay(data.habits, data.states, target)
    const workouts = target === day ? sportItems : sportForDay(sport, data.settings, target)
    const top = (days.entries.get(target)?.top ?? []).map((id) => taskMap.get(id)).filter((task) => task !== undefined && !task.deleted)
    return {
      day: target,
      habits: {
        done: due.filter((item) => item.done).length + workouts.filter((item) => item.done).length,
        due: due.length + workouts.length,
      },
      focusMinutes: focusPerDay.get(target) ?? 0,
      top: { done: top.filter((task) => task!.done).length, chosen: top.length },
    }
  }
  const monday = startOfWeek(day)
  const week = Array.from({ length: 7 }, (_, index) => scoreOf(addDays(monday, index)))
  const score = week.find((entry) => entry.day === day) ?? scoreOf(day)

  const runningBlock = isToday ? (nowAndNext(planItems, position.offset).running.find((item) => item.source === 'block') ?? null) : null

  function selectPlanItem(item: PlanItem) {
    if (item.blockId) setBlockFor(item.blockId)
    else if (item.appointmentId) navigate(`/planen/termine/${item.appointmentId}`)
  }

  const skipEventsOf = (habitId: string) =>
    data.events.filter((event) => event.habitId === habitId && event.day === day && event.type === 'skip' && !event.deleted)

  async function onTap(item: DayItem) {
    const willBeDone =
      !item.state.skipped && !(item.schedule.target === 1 && item.state.count >= 1) && item.state.count + 1 >= item.schedule.target
    const message = tapMessage(item)
    const undo = await tap(store, item, day, skipEventsOf(item.habit.id))
    setJustTicked(willBeDone ? item.habit.id : null)
    showUndo(message, undo)
  }

  async function onTickWorkout(item: SportDayItem) {
    const done = !item.done
    const undo = await setWorkoutDone(store, day, item.workout.id, item.log, done)
    setJustTicked(done ? `sport:${item.workout.id}` : null)
    showUndo(done ? `„${item.workout.name}“ erledigt` : `„${item.workout.name}“ nicht mehr erledigt`, undo)
  }

  const stillLoading = session.status === 'signedIn' && !session.firstSyncDone && data.allHabits.length === 0
  const openTasks = openTaskList.length
  const schoolDue = todosBetween(school.items, addDays(today, -7), today).filter((item) => !isDone(item, school.marks)).length
  const summary = [
    dueCount > 0 ? (doneCount === dueCount ? 'Alle Gewohnheiten erledigt' : `${doneCount} von ${dueCount} Gewohnheiten`) : null,
    isToday && openTasks > 0 ? `${openTasks} ${openTasks === 1 ? 'Aufgabe' : 'Aufgaben'} offen` : null,
    isToday && schoolDue > 0 ? `${schoolDue} ${schoolDue === 1 ? 'Hausaufgabe' : 'Hausaufgaben'} fällig` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const habits = (
    <Widget
      id="habits"
      title="Gewohnheiten"
      icon={CheckCircle2}
      color="var(--chart-habits)"
      flush
      action={
        <Link to="/gewohnheiten" className={widgetAction}>
          Bearbeiten
        </Link>
      }
    >
      {groups.map((group) => (
        <div key={group.id}>
          {showGroupNames && <p className="px-4 pt-1 pb-0.5 text-caption font-semibold tracking-wide text-muted uppercase">{group.name ?? 'Sonstiges'}</p>}
          <ul aria-label={group.name ?? 'Gewohnheiten'}>
            {group.items.map((item) => (
              <HabitRow
                key={item.habit.id}
                item={item}
                detail={[describeProgress(item), describeStreak(streak(item.habit, data.states, today), item.schedule.frequency)]
                  .filter(Boolean)
                  .join(', ') || null}
                justTicked={justTicked === item.habit.id}
                onTap={() => void onTap(item)}
                onMore={() => setActionsFor(item)}
              />
            ))}
          </ul>
        </div>
      ))}
      {sportItems.length > 0 && (
        <div>
          {(showGroupNames || items.length > 0) && <p className="px-4 pt-1 pb-0.5 text-caption font-semibold tracking-wide text-muted uppercase">Sport</p>}
          <ul aria-label="Sport">
            {sportItems.map((item) => (
              <SportRow
                key={item.workout.id}
                item={item}
                day={day}
                detail={describeSportItem(item, sport)}
                justTicked={justTicked === `sport:${item.workout.id}`}
                onTick={() => void onTickWorkout(item)}
              />
            ))}
          </ul>
        </div>
      )}
      {stillLoading && <p className="px-4 pb-3 text-small text-muted">Deine Daten werden geladen …</p>}
      {!stillLoading && data.habits.length === 0 && (
        <div className="px-4 pb-3">
          <p className="mb-3 text-small text-muted">Noch keine Gewohnheiten.</p>
          <Link to="/gewohnheiten/neu" className={primaryButton}>
            <Plus size={20} />
            Gewohnheit anlegen
          </Link>
        </div>
      )}
      {data.habits.length > 0 && items.length === 0 && sportItems.length === 0 && (
        <ul>
          <li className={groupedRow}>
            <p className={`${rowSeparator} text-small text-muted`}>An diesem Tag ist keine Gewohnheit fällig.</p>
          </li>
        </ul>
      )}
    </Widget>
  )

  // Narrow screens show one tab at a time, each card in its tab's order; wide screens split the day (left) from the lists (right).
  const slot = (order: string, of: TodayPane, content: ReactNode) => (
    <div className={`${order} lg:order-none ${of === pane ? '' : 'max-lg:hidden'}`}>{content}</div>
  )

  return (
    <>
      <PageHeader
        title={isToday ? greeting(now, timeZone, name) : formatDay(day, { weekday: 'long' })}
        eyebrow={formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })}
        subtitle={summary ? <p className="mt-1 text-body text-muted">{summary}</p> : undefined}
        accessory={<DaySwitcher day={day} today={today} goTo={goTo} />}
        tabsBelow
        action={
          <Link to="/planen" aria-label="Planen" className={`${iconButton} md:hidden`}>
            <CalendarDays size={22} />
          </Link>
        }
      />

      {!isToday && (
        <div className="fade-in card mb-5 flex items-center justify-between gap-3 rounded-[1.375rem] py-1.5 pr-1.5 pl-4">
          <p className="text-small">Du trägst für {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })} nach.</p>
          <button type="button" onClick={() => goTo(today)} className={`${quietButton} shrink-0 font-semibold`}>
            Zu heute
          </button>
        </div>
      )}

      <PaneTabs name="today-pane" legend="Ansicht" panes={panes} value={pane} onChange={setPane} content={board} />

      <div ref={board} className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(21rem,1fr)] lg:items-start lg:gap-6">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          {isToday &&
            slot(
              'order-1',
              'overview',
              <NowCard
                items={planItems}
                offset={position.offset}
                dayStartMinutes={dayStartMinutes}
                now={now}
                timeZone={timeZone}
                markets={markets}
                hasTemplate={plan.blocks.length > 0}
                projects={projects}
              />,
            )}
          {/* Side by side only where each half still has room for a task title. */}
          <div className="contents 2xl:grid 2xl:grid-cols-2 2xl:items-start 2xl:gap-6">
            {slot(
              'order-3',
              'overview',
              <TopThree day={day} entry={entry} tasks={taskMap} choices={openTaskList} projects={projects} onUndoable={showUndo} />,
            )}
            {isToday &&
              slot(
                'order-9',
                'summary',
                <FocusWidget
                  open={days.open}
                  todayMinutes={focusPerDay.get(today) ?? 0}
                  goalMinutes={focusGoalMinutes}
                  today={today}
                  block={runningBlock}
                  offset={position.offset}
                  dayStartMinutes={dayStartMinutes}
                  projects={projects}
                  askScreenTime={days.entries.get(addDays(today, -1))?.screenMinutes == null}
                />,
              )}
          </div>
          {slot(
            'order-5',
            'plan',
            <DayTimeline items={planItems} dayStartMinutes={dayStartMinutes} nowOffset={nowOffset} projects={projects} onSelect={selectPlanItem} />,
          )}
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-6">
          {isToday && slot('order-6', 'tasks', <QuickCapture day={day} entry={entry} onUndoable={showUndo} />)}
          {slot(
            'order-8',
            'summary',
            <DayRings score={score} week={week} focusGoalMinutes={focusGoalMinutes} today={today} day={day} onSelectDay={goTo} />,
          )}
          {slot('order-2', 'overview', habits)}
          {isToday && isConnected(school.status) && slot('order-2', 'overview', <SchoolWidget school={school} today={today} />)}
          {isToday && slot('order-2', 'overview', <QuantWidget />)}
          {isToday && slot('order-4', 'plan', <Upcoming entries={upcoming(activeAppointments, today)} projects={projects} />)}
          {isToday && slot('order-7', 'tasks', <TaskList tasks={visibleTasks} projects={projects} onUndoable={showUndo} />)}
          {slot('order-10', 'summary', <Review day={day} entry={entry} isToday={isToday} onUndoable={showUndo} />)}
        </div>
      </div>

      <HabitActions
        item={actionsFor}
        day={day}
        isToday={isToday}
        skipEvents={actionsFor ? skipEventsOf(actionsFor.habit.id) : []}
        onClose={() => setActionsFor(null)}
        onUndoable={showUndo}
      />
      <BlockDaySheet
        block={plan.blocks.find((block) => block.id === blockFor) ?? null}
        day={day}
        changes={plan.changes}
        onClose={() => setBlockFor(null)}
        onUndoable={showUndo}
      />
    </>
  )
}
