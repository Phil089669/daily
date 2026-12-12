import { CalendarClock, ChevronRight, FolderKanban, LayoutList, Repeat } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { groupedList, groupedRow, groupHeader, rowSeparator } from '../../components/styles.ts'
import { Toggle } from '../../components/Toggle.tsx'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { usePlanData } from '../../data/planHooks.ts'
import { saveSetting } from '../../data/settings.ts'
import { marketIds, marketLabels, type MarketId } from '../../domain/markets.ts'
import { isProjectActive } from '../../domain/plan.ts'
import { useToday } from '../../hooks/useToday.ts'

const marketHints: Record<MarketId, string> = {
  us: 'NYSE und Nasdaq, mit US-Feiertagen und verkürzten Tagen',
  cme: 'Tägliche Pause und Wochenende, z. B. ES, NQ, Gold',
}

function NavRow({ to, icon, color, label, detail }: { to: string; icon: ReactNode; color: string; label: string; detail?: string }) {
  return (
    <li className={groupedRow}>
      <span aria-hidden="true" className="grid size-7.5 shrink-0 place-items-center rounded-[0.4375rem] text-white" style={{ backgroundColor: color }}>
        {icon}
      </span>
      <Link to={to} className={`${rowSeparator} justify-between`}>
        <span>{label}</span>
        <span className="flex items-center gap-1 text-muted">
          {detail}
          <ChevronRight size={18} strokeWidth={2.4} className="text-muted/70" />
        </span>
      </Link>
    </li>
  )
}

/** Everything that feeds the day plan. */
export function PlanPage() {
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!data || !plan) return null

  const upcomingCount = plan.appointments.filter((appointment) => appointment.day >= today).length
  const activeProjects = plan.projects.filter((project) => isProjectActive(project, today)).length

  function toggleMarket(market: MarketId, on: boolean) {
    const next = marketIds.filter((id) => (id === market ? on : data!.settings.markets.includes(id)))
    void saveSetting(store, 'markets', next)
  }

  return (
    <>
      <PageHeader title="Planen" back="/" backOnPhoneOnly />

      <section className="mb-8">
        <ul className={groupedList}>
          <NavRow to="/planen/woche" icon={<Repeat size={17} />} color="var(--sys-blue)" label="Wochenvorlage" detail={`${plan.blocks.length}`} />
          <NavRow to="/planen/termine" icon={<CalendarClock size={17} />} color="var(--sys-red)" label="Termine und Fristen" detail={`${upcomingCount}`} />
          <NavRow to="/planen/projekte" icon={<FolderKanban size={17} />} color="var(--sys-purple)" label="Projekte" detail={`${activeProjects}`} />
          <NavRow to="/gewohnheiten" icon={<LayoutList size={17} />} color="var(--sys-green)" label="Gewohnheiten" detail={`${data.habits.length}`} />
        </ul>
      </section>

      <section aria-labelledby="markets" className="mb-8">
        <h2 id="markets" className={groupHeader}>
          Börsenzeiten im Tagesplan
        </h2>
        <ul className={groupedList}>
          {marketIds.map((market) => (
            <li key={market} className={groupedRow}>
              <div className={rowSeparator}>
                <div className="min-w-0 flex-1">
                  <p>{marketLabels[market]}</p>
                  <p className="text-small text-muted">{marketHints[market]}</p>
                </div>
                <Toggle label={marketLabels[market]} hideLabel checked={data.settings.markets.includes(market)} onChange={(on) => toggleMarket(market, on)} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-1.5 px-4 text-small text-muted">Zeiten in deiner Zeitzone, auch während der Wochen, in denen die USA und Europa die Uhr unterschiedlich umstellen.</p>
      </section>
    </>
  )
}
