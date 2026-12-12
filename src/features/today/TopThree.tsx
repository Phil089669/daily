import { Plus, Star, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Sheet } from '../../components/Sheet.tsx'
import { groupedRow, rowSeparator, textInput } from '../../components/styles.ts'
import { TickBox } from '../../components/TickBox.tsx'
import { Widget } from '../../components/Widget.tsx'
import type { Undo } from '../../data/actions.ts'
import { updateDay } from '../../data/dayActions.ts'
import type { DayEntryRecord, TaskRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { addTask, setTaskDone } from '../../data/planActions.ts'
import type { DayKey } from '../../domain/day.ts'
import { maxTop } from '../../domain/dayEntry.ts'
import type { Project } from '../../domain/plan.ts'
import { tint } from '../plan/format.ts'

type Props = {
  day: DayKey
  entry: DayEntryRecord | undefined
  /** All tasks, so chosen ones still show after they were ticked. */
  tasks: Map<string, TaskRecord>
  /** Open tasks to choose from, in display order. */
  choices: TaskRecord[]
  projects: Map<string, Project>
  onUndoable: (message: string, undo: Undo) => void
}

/** The three things that matter most today, picked from the task list. */
export function TopThree({ day, entry, tasks, choices, projects, onUndoable }: Props) {
  const [picking, setPicking] = useState(false)
  const [title, setTitle] = useState('')
  const [justDone, setJustDone] = useState<string | null>(null)
  const chosen = (entry?.top ?? []).map((id) => tasks.get(id)).filter((task): task is TaskRecord => task !== undefined && !task.deleted)
  const chosenIds = new Set(chosen.map((task) => task.id))
  const free = maxTop - chosen.length

  async function choose(taskId: string) {
    const undo = await updateDay(store, day, entry, { top: [...chosen.map((task) => task.id), taskId] })
    setPicking(false)
    onUndoable('Zu „Wichtig heute“ hinzugefügt', undo)
  }

  async function remove(task: TaskRecord) {
    const undo = await updateDay(store, day, entry, { top: chosen.filter((other) => other.id !== task.id).map((other) => other.id) })
    onUndoable(`„${task.title}“ nicht mehr wichtig`, undo)
  }

  async function toggle(task: TaskRecord) {
    const undo = await setTaskDone(store, task, !task.done)
    setJustDone(task.done ? null : task.id)
    onUndoable(task.done ? `„${task.title}“ wieder offen` : `„${task.title}“ erledigt`, undo)
  }

  async function create(event: FormEvent) {
    event.preventDefault()
    if (title.trim() === '') return
    const task = await addTask(store, null, title)
    setTitle('')
    await choose(task.id)
  }

  return (
    <Widget id="top-three" title="Wichtig heute" icon={Star} color="var(--chart-top)" flush>
      {chosen.length === 0 && <p className="px-4 pb-2 text-small text-muted">Welche drei Dinge sollen heute auf jeden Fall passieren?</p>}
      <ol>
        {chosen.map((task, index) => {
          const project = task.projectId ? projects.get(task.projectId) : undefined
          return (
            <li key={task.id} className={groupedRow}>
              <button
                type="button"
                onClick={() => void toggle(task)}
                aria-pressed={task.done}
                aria-label={`${index + 1}. ${task.title}`}
                className="-my-px flex min-h-12 items-center self-stretch"
              >
                <TickBox done={task.done} skipped={false} count={null} animate={justDone === task.id} />
              </button>
              <div className={rowSeparator}>
                <div className="min-w-0 flex-1">
                  <p className={`line-clamp-2 transition-colors duration-200 ${task.done ? 'text-muted line-through' : 'font-medium'}`}>{task.title}</p>
                  {project && (
                    <p className="flex items-center gap-1.5 text-small text-muted">
                      <span aria-hidden="true" className="size-2 rounded-full" style={tint(project.color)} />
                      {project.name}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void remove(task)}
                  aria-label={`„${task.title}“ aus „Wichtig heute“ entfernen`}
                  className="pressable -mr-2 grid size-10 shrink-0 place-items-center rounded-full text-muted"
                >
                  <X size={17} />
                </button>
              </div>
            </li>
          )
        })}
        {free > 0 && (
          <li className={groupedRow}>
            <button type="button" onClick={() => setPicking(true)} className={`${rowSeparator} -ml-1 text-accent`}>
              <Plus size={22} aria-hidden="true" className="shrink-0" />
              {chosen.length === 0 ? 'Wichtigste Aufgabe wählen' : `Noch ${free} wählen`}
            </button>
          </li>
        )}
      </ol>

      <Sheet open={picking} onClose={() => setPicking(false)} title="Wichtig heute">
        <form onSubmit={(event) => void create(event)} className="mb-4 flex gap-2">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Neue Aufgabe"
            aria-label="Neue Aufgabe"
            enterKeyHint="done"
            className={`${textInput} min-w-0 flex-1`}
          />
          <button type="submit" disabled={title.trim() === ''} className="pressable h-11 shrink-0 rounded-xl bg-accent px-4 font-semibold text-white disabled:opacity-40">
            Hinzufügen
          </button>
        </form>
        {choices.filter((task) => !chosenIds.has(task.id)).length === 0 ? (
          <p className="text-small text-muted">Keine offenen Aufgaben. Leg oben eine neue an.</p>
        ) : (
          <ul className="-mx-1 max-h-[50dvh] overflow-y-auto">
            {choices
              .filter((task) => !chosenIds.has(task.id))
              .map((task) => {
                const project = task.projectId ? projects.get(task.projectId) : undefined
                return (
                  <li key={task.id}>
                    <button type="button" onClick={() => void choose(task.id)} className="row-press flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left">
                      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={project ? tint(project.color) : { backgroundColor: 'var(--muted)' }} />
                      <span className="min-w-0 flex-1">
                        <span className="block">{task.title}</span>
                        {project && <span className="block text-small text-muted">{project.name}</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
          </ul>
        )}
      </Sheet>
    </Widget>
  )
}
