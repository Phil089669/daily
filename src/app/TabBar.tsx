import { CalendarDays, ChartNoAxesColumn, CircleCheck, Dumbbell, GraduationCap, Hourglass, Settings, Sigma } from 'lucide-react'
import type { ComponentType } from 'react'
import { Link, NavLink } from 'react-router'
import { useDayData } from '../data/dayHooks.ts'
import { useHabitData } from '../data/hooks.ts'
import { usePlanData } from '../data/planHooks.ts'
import { formatDay } from '../domain/day.ts'
import { clockSeconds, displaySeconds, isRunning } from '../domain/focus.ts'
import { isProjectActive } from '../domain/plan.ts'
import { colorVar, tint } from '../features/plan/format.ts'
import { useClock } from '../hooks/useClock.ts'
import { useToday } from '../hooks/useToday.ts'

type Icon = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>

type Tab = {
  to: string
  label: string
  icon: Icon
  /** Tile colour in the side bar, as in the iOS Settings app. */
  color: string
  /** Only in the side bar; the phone tab bar keeps its five tabs. */
  wideOnly?: boolean
}

const tabs: Tab[] = [
  { to: '/', label: 'Heute', icon: CircleCheck, color: 'var(--sys-blue)' },
  { to: '/planen', label: 'Planen', icon: CalendarDays, color: 'var(--sys-red)', wideOnly: true },
  { to: '/sport', label: 'Sport', icon: Dumbbell, color: 'var(--sys-orange)' },
  { to: '/lernen', label: 'Lernen', icon: GraduationCap, color: 'var(--sys-purple)' },
  { to: '/quant', label: 'Quant Lab', icon: Sigma, color: 'var(--sys-orange)', wideOnly: true },
  { to: '/fokus', label: 'Fokus', icon: Hourglass, color: 'var(--sys-indigo)' },
  { to: '/statistik', label: 'Statistik', icon: ChartNoAxesColumn, color: 'var(--sys-teal)' },
]

function linkClass({ isActive }: { isActive: boolean }) {
  return [
    'flex h-12.5 flex-col items-center justify-center gap-0.5 text-[0.625rem] font-medium',
    'md:h-10 md:flex-row md:justify-start md:gap-3 md:rounded-full md:px-1.5 md:text-body md:font-normal md:text-fg',
    isActive ? 'text-accent md:card md:font-medium' : 'text-muted md:hover:bg-fill/60',
  ].join(' ')
}

function SideIcon({ icon: Icon, color }: { icon: Icon; color: string }) {
  return (
    <span aria-hidden="true" className="chip-ring hidden size-7.5 shrink-0 place-items-center rounded-full bg-fill md:grid" style={{ color }}>
      <Icon size={15} strokeWidth={2.2} />
    </span>
  )
}

/** Translucent tab bar on phones (content scrolls underneath), a side bar from tablet width up. */
export function TabBar() {
  const days = useDayData()
  const focusing = (days?.open.length ?? 0) > 0
  return (
    <nav
      aria-label="Bereiche"
      className="material fixed inset-x-0 bottom-0 z-20 border-t-[0.5px] border-rule pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:flex md:h-dvh md:w-[var(--sidebar-w)] md:shrink-0 md:flex-col md:overflow-y-auto md:border-t-0 md:border-r-[0.5px] md:bg-sidebar md:px-3 md:pt-7 md:pb-5 md:[-webkit-backdrop-filter:none] md:[backdrop-filter:none]"
    >
      <SideBarHeader />
      <ul className="grid grid-cols-5 md:flex md:flex-col md:gap-0.5">
        {tabs.map((tab) => (
          <li key={tab.to} className={tab.wideOnly ? 'hidden md:block' : undefined}>
            <NavLink to={tab.to} end={tab.to === '/'} className={linkClass}>
              {({ isActive }) => (
                <>
                  <span className="relative md:hidden">
                    <tab.icon size={25} strokeWidth={isActive ? 2.4 : 1.9} />
                    {tab.to === '/fokus' && focusing && (
                      <span aria-label="Fokus läuft" className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-focus ring-2 ring-[var(--bar)]" />
                    )}
                  </span>
                  <SideIcon icon={tab.icon} color={tab.color} />
                  <span>{tab.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <SideBarProjects />
      <div className="mt-auto hidden pt-4 md:block">
        <SideBarFocus />
        <NavLink to="/einstellungen" className={linkClass}>
          <SideIcon icon={Settings} color="var(--sys-gray)" />
          <span>Einstellungen</span>
        </NavLink>
      </div>
    </nav>
  )
}

function SideBarHeader() {
  const data = useHabitData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  return (
    <Link to="/" className="mb-6 hidden items-center gap-3 px-2 md:flex">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-10 rounded-[0.6rem] shadow-md" />
      <span>
        <span className="block text-title leading-tight font-bold">Daily</span>
        <span className="block text-small text-muted">{formatDay(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </span>
    </Link>
  )
}

/** Active projects, like the lists in Reminders. */
function SideBarProjects() {
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!plan) return null
  const projects = plan.projects.filter((project) => isProjectActive(project, today))
  if (projects.length === 0) return null
  return (
    <section aria-labelledby="sidebar-projects" className="mt-7 hidden md:block">
      <h2 id="sidebar-projects" className="mb-1 px-2 text-caption font-semibold tracking-wide text-muted uppercase">
        Projekte
      </h2>
      <ul className="flex flex-col gap-0.5">
        {projects.map((project) => {
          const open = plan.tasks.filter((task) => task.projectId === project.id && !task.done).length
          return (
            <li key={project.id}>
              <NavLink
                to={`/planen/projekte/${project.id}`}
                className={({ isActive }) =>
                  `flex h-9 items-center gap-3 rounded-lg px-2 text-small ${isActive ? 'bg-fill font-medium' : 'hover:bg-fill/50'}`
                }
              >
                <span aria-hidden="true" className="ml-2 size-2.5 shrink-0 rounded-full" style={tint(project.color)} />
                <span className="ml-1.5 min-w-0 flex-1 truncate">{project.name}</span>
                {open > 0 && <span className="text-muted">{open}</span>}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The running focus timer, visible from every page. */
function SideBarFocus() {
  const days = useDayData()
  const plan = usePlanData()
  const now = useClock((days?.open.length ?? 0) > 0)
  const running = days?.open.find((session) => isRunning(session, now))
  if (!running) return null
  const project = running.projectId ? plan?.projects.find((candidate) => candidate.id === running.projectId) : undefined
  const color = project ? colorVar(project.color) : 'var(--chart-focus)'
  return (
    <Link
      to="/fokus"
      className="pressable mb-3 flex items-center gap-3 rounded-xl px-3 py-2.5"
      style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)` }}
    >
      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full" style={{ backgroundColor: color }}>
        <Hourglass size={15} strokeWidth={2.4} className="text-white" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-title leading-tight font-semibold tabular-nums">{clockSeconds(displaySeconds(running, now))}</span>
        <span className="block truncate text-caption text-muted">{running.label ?? project?.name ?? 'Fokus läuft'}</span>
      </span>
    </Link>
  )
}
