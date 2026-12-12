import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useSession } from '../../app/sessionContext.ts'
import { PageHeader } from '../../components/PageHeader.tsx'
import { groupedList, groupHeader, iconButton, primaryButton, quietButton } from '../../components/styles.ts'
import { useUndo } from '../../components/undoContext.ts'
import { tap } from '../../data/actions.ts'
import { useHabitData, type HabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { usePlanData, type PlanData } from '../../data/planHooks.ts'
import { addDays, formatDay, logicalDay, type DayKey } from '../../domain/day.ts'
import { itemsForDay, type DayItem } from '../../domain/habits.ts'
import { buildDayPlan, isProjectActive, nowOnTimeline, upcoming, type PlanItem } from '../../domain/plan.ts'
import { streak } from '../../domain/streaks.ts'
import { useNow } from '../../hooks/useNow.ts'
import { useToday } from '../../hooks/useToday.ts'
import { describeProgress, describeStreak } from '../habits/describe.ts'
import { Agenda } from './Agenda.tsx'
import { BlockDaySheet } from './BlockDaySheet.tsx'
import { HabitActions } from './HabitActions.tsx'
import { HabitRow } from './HabitRow.tsx'
import { NowCard } from './NowCard.tsx'
import { TaskList } from './TaskList.tsx'
import { Upcoming } from './Upcoming.tsx'

const dayPattern = /^\d{4}-\d{2}-\d{2}$/

export function TodayPage() {
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  const [params, setParams] = useSearchParams()
  const requested = params.get('tag')
  // Past days can be filled in; the future cannot.
  const day = requested && dayPattern.test(requested) && requested < today ? requested : today

  if (!data || !plan) return null
  const goTo = (target: DayKey) => setParams(target === today ? {} : { tag: target }, { replace: true })
  return <DayView data={data} plan={plan} day={day} today={today} goTo={goTo} />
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

type DayViewProps = { data: HabitData; plan: PlanData; day: DayKey; today: DayKey; goTo: (day: DayKey) => void }

function DayView({ data, plan, day, today, goTo }: DayViewProps) {
  const session = useSession()
  const showUndo = useUndo()
  const navigate = useNavigate()
  const now = useNow()
  const [justTicked, setJustTicked] = useState<string | null>(null)
  const [actionsFor, setActionsFor] = useState<DayItem | null>(null)
  const [blockFor, setBlockFor] = useState<string | null>(null)

  const { dayStartMinutes, timeZone, markets } = data.settings
  const projects = useMemo(() => new Map(plan.projects.map((project) => [project.id, project])), [plan.projects])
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
  const visibleTasks = plan.tasks
    .filter((task) => {
      const project = task.projectId ? projects.get(task.projectId) : undefined
      if (project && !isProjectActive(project, today)) return false
      return !task.done || (task.doneAt !== null && logicalDay(new Date(task.doneAt), dayStartMinutes, timeZone) === today)
    })
    .sort((a, b) => projectRank(a.projectId) - projectRank(b.projectId) || a.sortOrder - b.sortOrder)

  function selectPlanItem(item: PlanItem) {
    if (item.blockId) setBlockFor(item.blockId)
    else if (item.appointmentId) navigate(`/planen/termine/${item.appointmentId}`)
  }

  const items = useMemo(() => itemsForDay(data.habits, data.states, day), [data, day])
  const groups = groupByCategory(items, data)
  const showGroupNames = groups.some((group) => group.name !== null)
  const doneCount = items.filter((item) => item.done).length
  const isToday = day === today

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

  const stillLoading = session.status === 'signedIn' && !session.firstSyncDone && data.allHabits.length === 0

  return (
    <>
      <PageHeader
        title={formatDay(day, { weekday: 'long' })}
        action={
          <Link to="/planen" aria-label="Planen" className={iconButton}>
            <CalendarDays size={22} />
          </Link>
        }
        subtitle={
          <div className="-my-1 flex items-center">
            <p className="mr-1 text-body text-muted">{formatDay(day, { day: 'numeric', month: 'long' })}</p>
            <button type="button" onClick={() => goTo(addDays(day, -1))} aria-label="Vorheriger Tag" className={iconButton}>
              <ChevronLeft size={22} />
            </button>
            <button type="button" onClick={() => goTo(addDays(day, 1))} disabled={isToday} aria-label="Nächster Tag" className={`${iconButton} disabled:invisible`}>
              <ChevronRight size={22} />
            </button>
          </div>
        }
      />

      {!isToday && (
        <div className="fade-in mb-6 flex items-center justify-between gap-3 rounded-xl bg-sheet py-1.5 pr-1.5 pl-4">
          <p className="text-small">Du trägst für {formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' })} nach.</p>
          <button type="button" onClick={() => goTo(today)} className={`${quietButton} shrink-0 font-semibold`}>
            Zu heute
          </button>
        </div>
      )}

      {isToday && (
        <NowCard
          items={planItems}
          offset={position.offset}
          dayStartMinutes={dayStartMinutes}
          now={now}
          timeZone={timeZone}
          markets={markets}
          hasTemplate={plan.blocks.length > 0}
          projects={projects}
        />
      )}
      {isToday && <Upcoming entries={upcoming(activeAppointments, today)} projects={projects} />}
      <Agenda items={planItems} dayStartMinutes={dayStartMinutes} nowOffset={nowOffset} projects={projects} onSelect={selectPlanItem} />

      {groups.map((group, index) => (
        <section key={group.id} aria-label={group.name ?? 'Gewohnheiten'} className="mb-6">
          <div className="flex items-baseline justify-between">
            <h2 className={groupHeader}>{showGroupNames ? (group.name ?? 'Sonstiges') : 'Gewohnheiten'}</h2>
            {index === 0 && (
              <p className="mb-1.5 px-4 text-small text-muted">
                {doneCount === items.length ? 'Alles erledigt' : `${doneCount} von ${items.length}`}
              </p>
            )}
          </div>
          <ul className={groupedList}>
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
        </section>
      ))}

      {stillLoading && <p className="px-1 text-muted">Deine Daten werden geladen …</p>}
      {!stillLoading && data.habits.length === 0 && (
        <div>
          <p className="mb-4 px-1 text-muted">Noch keine Gewohnheiten.</p>
          <Link to="/gewohnheiten/neu" className={primaryButton}>
            <Plus size={20} />
            Gewohnheit anlegen
          </Link>
        </div>
      )}
      {data.habits.length > 0 && items.length === 0 && <p className="mb-6 px-1 text-muted">An diesem Tag ist keine Gewohnheit fällig.</p>}

      {data.habits.length > 0 && (
        <Link to="/gewohnheiten" className={`${quietButton} -mt-4 mb-4`}>
          Gewohnheiten bearbeiten
        </Link>
      )}

      {isToday && <TaskList tasks={visibleTasks} projects={projects} onUndoable={showUndo} />}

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
