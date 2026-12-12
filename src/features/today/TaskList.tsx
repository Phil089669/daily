import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { groupedList, groupedRow, groupHeader, rowSeparator } from '../../components/styles.ts'
import { TickBox } from '../../components/TickBox.tsx'
import type { Undo } from '../../data/actions.ts'
import type { TaskRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { addTask, setTaskDone } from '../../data/planActions.ts'
import type { Project } from '../../domain/plan.ts'
import { tint } from '../plan/format.ts'

type Props = {
  /** Open tasks, and those done today so they do not vanish under the finger. */
  tasks: TaskRecord[]
  projects: Map<string, Project>
  onUndoable: (message: string, undo: Undo) => void
}

const collapsedCount = 5

/** Open to-dos from all active projects, plus quick ones without a project. */
export function TaskList({ tasks, projects, onUndoable }: Props) {
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [justDone, setJustDone] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const shown = showAll ? tasks : tasks.slice(0, collapsedCount)

  async function toggle(task: TaskRecord) {
    const undo = await setTaskDone(store, task, !task.done)
    setJustDone(task.done ? null : task.id)
    onUndoable(task.done ? `„${task.title}“ wieder offen` : `„${task.title}“ erledigt`, undo)
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    if (title.trim() === '') {
      setAdding(false)
      return
    }
    await addTask(store, null, title, Date.now())
    setTitle('')
  }

  return (
    <section aria-labelledby="tasks" className="mb-6 lg:mb-8">
      <div className="flex items-baseline justify-between">
        <h2 id="tasks" className={groupHeader}>
          Aufgaben
        </h2>
        <Link to="/planen/projekte" className="mb-1.5 px-4 text-small text-accent">
          Projekte
        </Link>
      </div>
      <ul className={groupedList}>
        {shown.map((task) => {
          const project = task.projectId ? projects.get(task.projectId) : undefined
          return (
            <li key={task.id} className={groupedRow}>
              <button
                type="button"
                onClick={() => void toggle(task)}
                aria-pressed={task.done}
                aria-label={project ? `${task.title}, ${project.name}` : task.title}
                className="-my-px flex min-h-12 items-center self-stretch"
              >
                <TickBox done={task.done} skipped={false} count={null} animate={justDone === task.id} />
              </button>
              <div className={rowSeparator}>
                <button type="button" onClick={() => void toggle(task)} className="min-w-0 flex-1 text-left" tabIndex={-1} aria-hidden="true">
                  <span className={`block transition-colors duration-200 ${task.done ? 'text-muted line-through' : ''}`}>{task.title}</span>
                  {project && (
                    <span className="flex items-center gap-1.5 text-small text-muted">
                      <span className="size-2 rounded-full" style={tint(project.color)} />
                      {project.name}
                    </span>
                  )}
                </button>
              </div>
            </li>
          )
        })}
        {shown.length < tasks.length && (
          <li className={groupedRow}>
            <button type="button" onClick={() => setShowAll(true)} className={`${rowSeparator} text-accent`}>
              {tasks.length - shown.length} weitere anzeigen
            </button>
          </li>
        )}
        <li className={groupedRow}>
          {adding ? (
            <form onSubmit={(event) => void add(event)} className={`${rowSeparator} -ml-1`}>
              <Plus size={22} aria-hidden="true" className="shrink-0 text-muted" />
              <input
                autoFocus
                aria-label="Neue Aufgabe"
                placeholder="Neue Aufgabe"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onBlur={() => {
                  if (title.trim() === '') setAdding(false)
                }}
                enterKeyHint="done"
                className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted"
              />
            </form>
          ) : (
            <button type="button" onClick={() => setAdding(true)} className={`${rowSeparator} -ml-1 text-accent`}>
              <Plus size={22} aria-hidden="true" className="shrink-0" />
              Aufgabe hinzufügen
            </button>
          )}
        </li>
      </ul>
    </section>
  )
}
