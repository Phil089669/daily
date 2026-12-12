import { Link } from 'react-router'
import { groupedList, groupedRow, groupHeader, rowSeparator } from '../../components/styles.ts'
import { clockText } from '../../domain/day.ts'
import { countdownText, type Project, type Upcoming as UpcomingEntry } from '../../domain/plan.ts'
import { kindColor, shortDate, tint } from '../plan/format.ts'

type Props = { entries: UpcomingEntry[]; projects: Map<string, Project> }

/** Deadlines and appointments of the next days, counted down. */
export function Upcoming({ entries, projects }: Props) {
  if (entries.length === 0) return null
  return (
    <section aria-labelledby="upcoming" className="mb-6">
      <h2 id="upcoming" className={groupHeader}>
        Demnächst
      </h2>
      <ul className={groupedList}>
        {entries.map(({ appointment, daysLeft }) => {
          const project = appointment.projectId ? projects.get(appointment.projectId) : undefined
          const when = [shortDate(appointment.day), appointment.startMinute !== null ? clockText(appointment.startMinute) : null, project?.name]
            .filter(Boolean)
            .join(' · ')
          const urgent = daysLeft <= 1
          const soon = daysLeft <= 3
          return (
            <li key={appointment.id} className={groupedRow}>
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={tint(project?.color ?? kindColor(appointment.kind))} />
              <Link to={`/planen/termine/${appointment.id}`} className={rowSeparator}>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2">{appointment.title}</p>
                  <p className="truncate text-small text-muted">{when}</p>
                </div>
                <span
                  className={`shrink-0 text-small font-semibold ${urgent ? 'text-redpen' : soon ? 'text-[var(--sys-orange)]' : 'text-muted'}`}
                >
                  {countdownText(daysLeft)}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
