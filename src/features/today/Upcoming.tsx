import { Link } from 'react-router'
import { groupedList, groupedRow, groupHeader, rowSeparator } from '../../components/styles.ts'
import { clockText } from '../../domain/day.ts'
import { countdownText, type Project, type Upcoming as UpcomingEntry } from '../../domain/plan.ts'
import { colorVar, kindColor, shortDate } from '../plan/format.ts'

type Props = { entries: UpcomingEntry[]; projects: Map<string, Project> }

/** Deadlines and appointments of the next days, counted down in large numbers. */
export function Upcoming({ entries, projects }: Props) {
  if (entries.length === 0) return null
  return (
    <section aria-labelledby="upcoming" className="mb-6 lg:mb-8">
      <h2 id="upcoming" className={groupHeader}>
        Demnächst
      </h2>
      <ul className={groupedList}>
        {entries.map(({ appointment, daysLeft }) => {
          const project = appointment.projectId ? projects.get(appointment.projectId) : undefined
          const color = daysLeft <= 1 ? 'var(--redpen)' : daysLeft <= 3 ? 'var(--sys-orange)' : colorVar(project?.color ?? kindColor(appointment.kind))
          const when = [shortDate(appointment.day), appointment.startMinute !== null ? clockText(appointment.startMinute) : null, project?.name]
            .filter(Boolean)
            .join(' · ')
          return (
            <li key={appointment.id} className={groupedRow}>
              <Link
                to={`/planen/termine/${appointment.id}`}
                aria-label={`${appointment.title}, ${countdownText(daysLeft)}, ${when}`}
                className="-ml-4 flex min-w-0 flex-1 items-center gap-3.5 pl-4"
              >
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-content-center rounded-xl text-center leading-none"
                  style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                >
                  <span className="text-title font-bold tabular-nums">{daysLeft}</span>
                  <span className="mt-0.5 text-[0.6rem] font-semibold tracking-wide uppercase">{daysLeft === 1 ? 'Tag' : 'Tage'}</span>
                </span>
                <span className={rowSeparator}>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium">{appointment.title}</span>
                    <span className="block truncate text-small text-muted">
                      {appointment.deadline && <span className="font-semibold text-redpen">Frist · </span>}
                      {when}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
