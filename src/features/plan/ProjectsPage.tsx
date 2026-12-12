import { ChevronRight, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { groupedList, groupedRow, groupHeader, primaryButton, rowSeparator } from '../../components/styles.ts'
import type { ProjectRecord, TaskRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { usePlanData } from '../../data/planHooks.ts'
import { daysBetween } from '../../domain/day.ts'
import { countdownText, isProjectActive } from '../../domain/plan.ts'
import { useToday } from '../../hooks/useToday.ts'
import { shortDate, tint } from './format.ts'

export function ProjectsPage() {
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!data || !plan) return null

  const active = plan.projects.filter((project) => isProjectActive(project, today))
  const ended = plan.projects.filter((project) => !isProjectActive(project, today))

  return (
    <>
      <PageHeader
        title="Projekte"
        back="/planen"
        action={
          <Link to="/planen/projekte/neu" aria-label="Projekt hinzufügen" className="pressable grid size-11 place-items-center rounded-full text-accent">
            <Plus size={24} />
          </Link>
        }
      />
      {active.length === 0 && (
        <div className="mb-8 px-1">
          <p className="mb-4 text-muted">Noch keine Projekte. Ein Projekt sammelt Blöcke, Termine und offene Aufgaben.</p>
          <Link to="/planen/projekte/neu" className={primaryButton}>
            <Plus size={20} />
            Projekt anlegen
          </Link>
        </div>
      )}
      {active.length > 0 && <ProjectList projects={active} tasks={plan.tasks} today={today} />}
      {ended.length > 0 && (
        <section className="mt-8" aria-labelledby="ended">
          <h2 id="ended" className={groupHeader}>
            Beendet
          </h2>
          <ProjectList projects={ended} tasks={plan.tasks} today={today} />
          <p className="mt-1.5 px-4 text-small text-muted">Beendete Projekte und ihre Blöcke erscheinen nicht mehr im Tagesplan.</p>
        </section>
      )}
    </>
  )
}

function ProjectList({ projects, tasks, today }: { projects: ProjectRecord[]; tasks: TaskRecord[]; today: string }) {
  return (
    <ul className={groupedList}>
      {projects.map((project) => {
        const open = tasks.filter((task) => task.projectId === project.id && !task.done).length
        const until = project.activeUntil
        const detail = [
          open > 0 ? `${open} offen` : null,
          until && until >= today ? `bis ${shortDate(until)} (${countdownText(daysBetween(today, until))})` : null,
          project.archived ? 'archiviert' : until && until < today ? `endete ${shortDate(until)}` : null,
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <li key={project.id} className={groupedRow}>
            <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={tint(project.color)} />
            <Link to={`/planen/projekte/${project.id}`} className={rowSeparator}>
              <div className="min-w-0 flex-1">
                <p className="truncate">{project.name}</p>
                {detail && <p className="truncate text-small text-muted">{detail}</p>}
              </div>
              <ChevronRight size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-muted/60" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
