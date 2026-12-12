import { ChartNoAxesColumn, CircleCheck, Dumbbell, Hourglass, Settings } from 'lucide-react'
import type { ComponentType } from 'react'
import { NavLink } from 'react-router'
import { ThinkIcon } from './icons'

type Tab = {
  to: string
  label: string
  icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
}

const tabs: Tab[] = [
  { to: '/', label: 'Heute', icon: CircleCheck },
  { to: '/sport', label: 'Sport', icon: Dumbbell },
  { to: '/denken', label: 'Denken', icon: ThinkIcon },
  { to: '/fokus', label: 'Fokus', icon: Hourglass },
  { to: '/statistik', label: 'Statistik', icon: ChartNoAxesColumn },
]

function linkClass({ isActive }: { isActive: boolean }) {
  return [
    'flex h-12.5 flex-col items-center justify-center gap-0.5 text-[0.625rem] font-medium',
    'md:h-11 md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-body md:font-normal',
    isActive ? 'text-accent md:bg-fill' : 'text-muted md:text-fg md:hover:bg-fill/60',
  ].join(' ')
}

/** Translucent tab bar on phones (content scrolls underneath), side bar from tablet width up. */
export function TabBar() {
  return (
    <nav
      aria-label="Bereiche"
      className="material fixed inset-x-0 bottom-0 z-20 border-t-[0.5px] border-rule pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-t-0 md:border-r-[0.5px] md:bg-sheet md:px-3 md:pt-10 md:pb-6"
    >
      <p className="hidden px-3 pb-6 text-title font-bold md:block">Daily</p>
      <ul className="grid grid-cols-5 md:flex md:flex-col md:gap-0.5">
        {tabs.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} end={to === '/'} className={linkClass}>
              {({ isActive }) => (
                <>
                  <Icon size={25} strokeWidth={isActive ? 2.4 : 1.9} className="md:size-5.5" />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="mt-auto hidden md:block">
        <NavLink to="/einstellungen" className={linkClass}>
          <Settings size={22} />
          <span>Einstellungen</span>
        </NavLink>
      </div>
    </nav>
  )
}
