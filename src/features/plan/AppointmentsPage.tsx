import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { groupedList, groupedRow, groupHeader, primaryButton, quietButton, rowSeparator } from '../../components/styles.ts'
import type { AppointmentRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { usePlanData } from '../../data/planHooks.ts'
import { clockText, daysBetween, formatDay } from '../../domain/day.ts'
import { countdownText, type Project } from '../../domain/plan.ts'
import { useToday } from '../../hooks/useToday.ts'
import { kindColor, shortDate, tint } from './format.ts'

function byMonth(appointments: AppointmentRecord[]): { month: string; items: AppointmentRecord[] }[] {
  const groups: { month: string; items: AppointmentRecord[] }[] = []
  for (const appointment of appointments) {
    const month = formatDay(`${appointment.day.slice(0, 8)}01`, { month: 'long', year: 'numeric' })
    const group = groups.at(-1)
    if (group?.month === month) group.items.push(appointment)
    else groups.push({ month, items: [appointment] })
  }
  return groups
}

export function AppointmentsPage() {
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  const [showPast, setShowPast] = useState(false)
  if (!data || !plan) return null

  const projects = new Map(plan.projects.map((project) => [project.id, project]))
  const future = plan.appointments.filter((appointment) => appointment.day >= today)
  const past = plan.appointments.filter((appointment) => appointment.day < today).reverse()

  return (
    <>
      <PageHeader
        title="Termine und Fristen"
        back="/planen"
        action={
          <Link to="/planen/termine/neu" aria-label="Termin hinzufügen" className="pressable grid size-11 place-items-center rounded-full text-accent">
            <Plus size={24} />
          </Link>
        }
      />

      {future.length === 0 && (
        <div className="mb-8 px-1">
          <p className="mb-4 text-muted">Keine anstehenden Termine.</p>
          <Link to="/planen/termine/neu" className={primaryButton}>
            <Plus size={20} />
            Termin hinzufügen
          </Link>
        </div>
      )}

      {byMonth(future).map((group) => (
        <section key={group.month} className="mb-6" aria-label={group.month}>
          <h2 className={groupHeader}>{group.month}</h2>
          <AppointmentList items={group.items} projects={projects} today={today} />
        </section>
      ))}

      {past.length > 0 &&
        (showPast ? (
          <section className="mb-6" aria-labelledby="past">
            <h2 id="past" className={groupHeader}>
              Vergangen
            </h2>
            <AppointmentList items={past} projects={projects} today={today} />
          </section>
        ) : (
          <button type="button" className={`${quietButton} -ml-1`} onClick={() => setShowPast(true)}>
            Vergangene anzeigen ({past.length})
          </button>
        ))}
    </>
  )
}

function AppointmentList({ items, projects, today }: { items: AppointmentRecord[]; projects: Map<string, Project>; today: string }) {
  return (
    <ul className={groupedList}>
      {items.map((appointment) => {
        const project = appointment.projectId ? projects.get(appointment.projectId) : undefined
        const daysLeft = daysBetween(today, appointment.day)
        const when = [
          shortDate(appointment.day),
          appointment.startMinute !== null
            ? `${clockText(appointment.startMinute)}${appointment.endMinute !== null ? `–${clockText(appointment.endMinute)}` : ''}`
            : null,
          project?.name,
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <li key={appointment.id} className={groupedRow}>
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={tint(project?.color ?? kindColor(appointment.kind))} />
            <Link to={`/planen/termine/${appointment.id}`} className={rowSeparator}>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2">{appointment.title}</p>
                <p className="truncate text-small text-muted">
                  {appointment.deadline && <span className="font-semibold text-redpen">Frist · </span>}
                  {when}
                </p>
              </div>
              <span className="shrink-0 text-small text-muted">{countdownText(daysLeft)}</span>
              <ChevronRight size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-muted/60" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
