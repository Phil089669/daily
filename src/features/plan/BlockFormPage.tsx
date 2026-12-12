import { useState, type FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { fieldLabel, primaryButton, quietButton, textInput } from '../../components/styles.ts'
import { useUndo } from '../../components/undoContext.ts'
import type { BlockRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { deleteBlock, saveBlock } from '../../data/planActions.ts'
import { usePlanData, type PlanData } from '../../data/planHooks.ts'
import { parseClock, type DayKey } from '../../domain/day.ts'
import { isProjectActive, type BlockKind } from '../../domain/plan.ts'
import { useGoBack } from '../../hooks/useGoBack.ts'
import { useToday } from '../../hooks/useToday.ts'
import { KindPicker, ProjectSelect, TimeFields, WeekdayPicker } from './fields.tsx'
import { timeValue } from './format.ts'

export function BlockFormPage() {
  const { id } = useParams()
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  const [params] = useSearchParams()
  if (!data || !plan) return null
  const block = id ? plan.blocks.find((candidate) => candidate.id === id) : undefined
  if (id && !block) {
    return (
      <>
        <PageHeader title="Block" back="/planen/woche" />
        <p className="px-1 text-muted">Diesen Block gibt es nicht mehr.</p>
      </>
    )
  }
  const weekday = Number(params.get('tag'))
  const initialDays = Number.isInteger(weekday) && params.has('tag') && weekday >= 0 && weekday <= 6 ? [weekday] : [0, 1, 2, 3, 4]
  return <BlockForm key={block?.id ?? 'new'} block={block} plan={plan} today={today} initialDays={initialDays} />
}

type FormProps = { block: BlockRecord | undefined; plan: PlanData; today: DayKey; initialDays: number[] }

function BlockForm({ block, plan, today, initialDays }: FormProps) {
  const goBack = useGoBack('/planen/woche')
  const showUndo = useUndo()
  const [title, setTitle] = useState(block?.title ?? '')
  const [kind, setKind] = useState<BlockKind>(block?.kind ?? 'school')
  const [weekdays, setWeekdays] = useState(block?.weekdays ?? initialDays)
  const [start, setStart] = useState(timeValue(block?.startMinute ?? 8 * 60))
  const [end, setEnd] = useState(timeValue(block?.endMinute ?? 9 * 60))
  const [projectId, setProjectId] = useState(block?.projectId ?? null)
  const [validFrom, setValidFrom] = useState(block?.validFrom ?? '')
  const [validUntil, setValidUntil] = useState(block?.validUntil ?? '')

  const startMinute = parseClock(start)
  const endMinute = parseClock(end)
  const projects = plan.projects.filter((project) => isProjectActive(project, today) || project.id === projectId)
  const canSave =
    title.trim() !== '' && weekdays.length > 0 && startMinute !== null && endMinute !== null && startMinute !== endMinute && !(validFrom && validUntil && validUntil < validFrom)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
    await saveBlock(store, block, {
      title,
      kind,
      weekdays,
      startMinute: startMinute!,
      endMinute: endMinute!,
      projectId,
      validFrom: validFrom || null,
      validUntil: validUntil || null,
    })
    goBack()
  }

  return (
    <>
      <PageHeader title={block ? 'Block bearbeiten' : 'Neuer Block'} back="/planen/woche" />
      <form onSubmit={(event) => void save(event)} className="space-y-7">
        <div>
          <label htmlFor="title" className={fieldLabel}>
            Titel
          </label>
          <input
            id="title"
            className={`${textInput} w-full`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="z. B. Schule, Mathe lernen, Trading"
            required
            autoFocus={!block}
          />
        </div>
        <KindPicker value={kind} onChange={setKind} />
        <WeekdayPicker value={weekdays} onChange={setWeekdays} />
        <div>
          <TimeFields start={start} end={end} onStart={setStart} onEnd={setEnd} />
          {startMinute !== null && endMinute !== null && endMinute < startMinute && (
            <p className="mt-2 px-1 text-small text-muted">Endet nach Mitternacht.</p>
          )}
        </div>
        <ProjectSelect id="project" projects={projects} value={projectId} onChange={setProjectId} />
        <div>
          <p className={fieldLabel}>Gültig (optional)</p>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" aria-label="Gültig ab" className={`${textInput} w-full`} value={validFrom} onChange={(event) => setValidFrom(event.target.value)} />
            <input type="date" aria-label="Gültig bis" className={`${textInput} w-full`} value={validUntil} onChange={(event) => setValidUntil(event.target.value)} />
          </div>
          <p className="mt-2 px-1 text-small text-muted">Zum Beispiel nur bis zu den Ferien. Ohne Datum gilt der Block immer.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={!canSave}>
            Speichern
          </button>
          {block && (
            <button
              type="button"
              className={`${quietButton} text-redpen`}
              onClick={async () => {
                showUndo(`„${block.title}“ gelöscht`, await deleteBlock(store, block))
                goBack()
              }}
            >
              Löschen
            </button>
          )}
        </div>
      </form>
    </>
  )
}
