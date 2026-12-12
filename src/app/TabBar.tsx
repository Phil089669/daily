import { CalendarDays, ChartNoAxesColumn, CircleCheck, Dumbbell, Hourglass, Settings } from 'lucide-react'
import type { ComponentType } from 'react'
import { Link, NavLink } from 'react-router'
import { useHabitData } from '../data/hooks.ts'
import { usePlanData } from '../data/planHooks.ts'
import { formatDay } from '../domain/day.ts'
import { isProjectActive } from '../domain/plan.ts'
import { tint } from '../features/plan/format.ts'
import { useToday } from '../hooks/useToday.ts'
import { ThinkIcon } from './icons'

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
  { to: '/denken', label: 'Denken', icon: ThinkIcon, color: 'var(--sys-purple)' },
  { to: '/fokus', label: 'Fokus', icon: Hourglass, color: 'var(--sys-indigo)' },
  { to: '/statistik', label: 'Statistik', icon: ChartNoAxesColumn, color: 'var(--sys-teal)' },
]

function linkClass({ isActive }: { isActive: boolean }) {
  return [
    'flex h-12.5 flex-col items-center justify-center gap-0.5 text-[0.625rem] font-medium',
    'md:h-10 md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-2 md:text-body md:font-normal md:text-fg',
    isActive ? 'text-accent md:bg-fill md:font-medium' : 'text-muted md:hover:bg-fill/50',
  ].join(' ')
}

function SideIcon({ icon: Icon, color }: { icon: Icon; color: string }) {
  return (
    <span aria-hidden="true" className="hidden size-7 shrink-0 place-items-center rounded-[0.4375rem] text-white shadow-sm md:grid" style={{ backgroundColor: color }}>
      <Icon size={17} strokeWidth={2.2} />
    </span>
  )
}

/** Translucent tab bar on phones (content scrolls underneath), a side bar from tablet width up. */
export function TabBar() {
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
                  <tab.icon size={25} strokeWidth={isActive ? 2.4 : 1.9} className="md:hidden" />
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
