import { Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { dangerButton, fieldLabel, groupedList, groupedRow, groupHeader, primaryButton, quietButton, rowSeparator, secondaryButton, textInput } from '../../components/styles.ts'
import { TickBox } from '../../components/TickBox.tsx'
import { useUndo } from '../../components/undoContext.ts'
import type { ProjectRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { addTask, deleteProject, deleteTask, saveProject, setTaskDone } from '../../data/planActions.ts'
import { usePlanData, type PlanData } from '../../data/planHooks.ts'
import type { ColorName } from '../../domain/plan.ts'
import { useGoBack } from '../../hooks/useGoBack.ts'
import { ColorPicker } from './fields.tsx'

export function ProjectPage() {
  const { id } = useParams()
  const data = useHabitData()
  const plan = usePlanData()
  if (!data || !plan) return null
  const project = id ? plan.projects.find((candidate) => candidate.id === id) : undefined
  if (id && !project) {
    return (
      <>
        <PageHeader title="Projekt" back="/planen/projekte" />
        <p className="px-1 text-muted">Dieses Projekt gibt es nicht mehr.</p>
      </>
    )
  }
  return <ProjectForm key={project?.id ?? 'new'} project={project} plan={plan} />
}

function ProjectForm({ project, plan }: { project: ProjectRecord | undefined; plan: PlanData }) {
  const goBack = useGoBack('/planen/projekte')
  const navigate = useNavigate()
  const showUndo = useUndo()
  const [name, setName] = useState(project?.name ?? '')
  const [color, setColor] = useState<ColorName>(project?.color ?? 'blue')
  const [activeUntil, setActiveUntil] = useState(project?.activeUntil ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const dirty = !project || name !== project.name || color !== project.color || (activeUntil || null) !== project.activeUntil
  const canSave = name.trim() !== '' && dirty

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
    const saved = await saveProject(store, project, { name, color, activeUntil: activeUntil || null }, plan.projects.length)
    if (project) goBack()
    else navigate(`/planen/projekte/${saved.id}`, { replace: true })
  }

  return (
    <>
      <PageHeader title={project ? project.name : 'Neues Projekt'} back="/planen/projekte" />
      {project && <ProjectTasks project={project} plan={plan} />}
      {project && <h2 className={groupHeader}>Einstellungen</h2>}
      <form onSubmit={(event) => void save(event)} className="space-y-7">
        <div>
          <label htmlFor="name" className={fieldLabel}>
            Name
          </label>
          <input id="name" className={`${textInput} w-full`} value={name} onChange={(event) => setName(event.target.value)} required autoFocus={!project} />
        </div>
        <ColorPicker value={color} onChange={setColor} />
        <div>
          <label htmlFor="until" className={fieldLabel}>
            Aktiv bis (optional)
          </label>
          <input id="until" type="date" className={`${textInput} w-full`} value={activeUntil} onChange={(event) => setActiveUntil(event.target.value)} />
          <p className="mt-2 px-1 text-small text-muted">Danach verschwinden das Projekt, seine Blöcke und Aufgaben von selbst aus dem Tagesplan.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={!canSave}>
            {project ? 'Speichern' : 'Anlegen'}
          </button>
          {project && (
            <button type="button" className={`${quietButton} text-redpen`} onClick={() => setConfirmDelete(true)}>
              Löschen
            </button>
          )}
        </div>
      </form>

      {project && (
        <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`„${project.name}“ löschen?`}>
          <p className="mb-5 text-muted">Die Aufgaben des Projekts werden mit gelöscht. Blöcke und Termine bleiben, nur ohne Projekt.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={dangerButton}
              onClick={async () => {
                const undo = await deleteProject(store, project, plan.tasks)
                setConfirmDelete(false)
                showUndo(`„${project.name}“ gelöscht`, undo)
                goBack()
              }}
            >
              Löschen
            </button>
            <button type="button" className={secondaryButton} onClick={() => setConfirmDelete(false)}>
              Abbrechen
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}

function ProjectTasks({ project, plan }: { project: ProjectRecord; plan: PlanData }) {
  const showUndo = useUndo()
  const [title, setTitle] = useState('')
  const [justDone, setJustDone] = useState<string | null>(null)
  const tasks = plan.tasks.filter((task) => task.projectId === project.id)
  const open = tasks.filter((task) => !task.done)
  const done = tasks.filter((task) => task.done)

  async function add(event: FormEvent) {
    event.preventDefault()
    if (title.trim() === '') return
    await addTask(store, project.id, title, Date.now())
    setTitle('')
  }

  return (
    <section aria-labelledby="project-tasks" className="mb-10">
      <h2 id="project-tasks" className={groupHeader}>
        Aufgaben
      </h2>
      <ul className={groupedList}>
        {[...open, ...done].map((task) => (
          <li key={task.id} className={groupedRow}>
            <button
              type="button"
              aria-pressed={task.done}
              aria-label={task.title}
              className="-my-px flex min-h-12 items-center self-stretch"
              onClick={async () => {
                const undo = await setTaskDone(store, task, !task.done)
                setJustDone(task.done ? null : task.id)
                showUndo(task.done ? `„${task.title}“ wieder offen` : `„${task.title}“ erledigt`, undo)
              }}
            >
              <TickBox done={task.done} skipped={false} count={null} animate={justDone === task.id} />
            </button>
            <div className={rowSeparator}>
              <p className={`min-w-0 flex-1 ${task.done ? 'text-muted line-through' : ''}`}>{task.title}</p>
              <button
                type="button"
                aria-label={`${task.title} löschen`}
                className="pressable -my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted"
                onClick={async () => showUndo(`„${task.title}“ gelöscht`, await deleteTask(store, task))}
              >
                <X size={18} />
              </button>
            </div>
          </li>
        ))}
        <li className={groupedRow}>
          <form onSubmit={(event) => void add(event)} className={`${rowSeparator} -ml-1`}>
            <Plus size={22} aria-hidden="true" className="shrink-0 text-muted" />
            <input
              aria-label="Neue Aufgabe"
              placeholder="Neue Aufgabe"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              enterKeyHint="done"
              className="min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted"
            />
          </form>
        </li>
      </ul>
    </section>
  )
}
