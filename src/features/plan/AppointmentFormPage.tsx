import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { fieldLabel, groupedList, groupedRow, primaryButton, quietButton, rowSeparator, textInput } from '../../components/styles.ts'
import { Toggle } from '../../components/Toggle.tsx'
import { useUndo } from '../../components/undoContext.ts'
import type { AppointmentRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { deleteAppointment, saveAppointment } from '../../data/planActions.ts'
import { usePlanData, type PlanData } from '../../data/planHooks.ts'
import { addDays, parseClock, type DayKey } from '../../domain/day.ts'
import { defaultWarnDays, isProjectActive, type BlockKind } from '../../domain/plan.ts'
import { useGoBack } from '../../hooks/useGoBack.ts'
import { useToday } from '../../hooks/useToday.ts'
import { KindPicker, ProjectSelect, TimeFields } from './fields.tsx'
import { timeValue } from './format.ts'

const warnOptions = [30, 14, 7, 3, 1]

export function AppointmentFormPage() {
  const { id } = useParams()
  const data = useHabitData()
  const plan = usePlanData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (!data || !plan) return null
  const appointment = id ? plan.appointments.find((candidate) => candidate.id === id) : undefined
  if (id && !appointment) {
    return (
      <>
        <PageHeader title="Termin" back="/planen/termine" />
        <p className="px-1 text-muted">Diesen Termin gibt es nicht mehr.</p>
      </>
    )
  }
  return <AppointmentForm key={appointment?.id ?? 'new'} appointment={appointment} plan={plan} today={today} />
}

type FormProps = { appointment: AppointmentRecord | undefined; plan: PlanData; today: DayKey }

function AppointmentForm({ appointment, plan, today }: FormProps) {
  const goBack = useGoBack('/planen/termine')
  const showUndo = useUndo()
  const [title, setTitle] = useState(appointment?.title ?? '')
  const [deadline, setDeadline] = useState(appointment?.deadline ?? false)
  const [day, setDay] = useState(appointment?.day ?? addDays(today, 1))
  const [allDay, setAllDay] = useState(appointment ? appointment.startMinute === null : false)
  const [start, setStart] = useState(timeValue(appointment?.startMinute ?? 9 * 60))
  const [end, setEnd] = useState(timeValue(appointment?.endMinute ?? null))
  const [kind, setKind] = useState<BlockKind>(appointment?.kind ?? 'other')
  const [projectId, setProjectId] = useState(appointment?.projectId ?? null)
  const [warnDays, setWarnDays] = useState(appointment?.warnDays ?? defaultWarnDays)
  const [note, setNote] = useState(appointment?.note ?? '')

  const startMinute = parseClock(start)
  const endMinute = end === '' ? null : parseClock(end)
  const projects = plan.projects.filter((project) => isProjectActive(project, today) || project.id === projectId)
  const canSave = title.trim() !== '' && /^\d{4}-\d{2}-\d{2}$/.test(day) && (allDay || startMinute !== null)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
    await saveAppointment(store, appointment, {
      title,
      day,
      startMinute: allDay ? null : startMinute,
      endMinute: allDay || endMinute === startMinute ? null : endMinute,
      kind,
      projectId,
      deadline,
      warnDays,
      note,
    })
    goBack()
  }

  return (
    <>
      <PageHeader title={appointment ? 'Termin bearbeiten' : 'Neuer Termin'} back="/planen/termine" />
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
            placeholder="z. B. Mathe-Prüfung, Bewerbung abgeben"
            required
            autoFocus={!appointment}
          />
        </div>

        <ul className={groupedList}>
          <li className={groupedRow}>
            <div className={rowSeparator}>
              <div className="min-w-0 flex-1">
                <p>Frist</p>
                <p className="text-small text-muted">Wird vorher heruntergezählt</p>
              </div>
              <Toggle label="Frist" hideLabel checked={deadline} onChange={setDeadline} />
            </div>
          </li>
          <li className={groupedRow}>
            <div className={rowSeparator}>
              <label htmlFor="day" className="flex-1">
                Datum
              </label>
              <input id="day" type="date" className={`${textInput} w-44`} value={day} onChange={(event) => setDay(event.target.value)} required />
            </div>
          </li>
          <li className={groupedRow}>
            <div className={rowSeparator}>
              <p className="flex-1">Ganztägig</p>
              <Toggle label="Ganztägig" hideLabel checked={allDay} onChange={setAllDay} />
            </div>
          </li>
        </ul>

        {!allDay && (
          <div>
            <TimeFields start={start} end={end} onStart={setStart} onEnd={setEnd} required={false} />
            <p className="mt-2 px-1 text-small text-muted">Ohne Ende ist es ein Zeitpunkt, z. B. eine Abgabe um 13:00.</p>
          </div>
        )}

        <fieldset>
          <legend className={fieldLabel}>Vorwarnung unter „Demnächst“</legend>
          <div className="flex flex-wrap gap-2">
            {warnOptions.map((days) => {
              const selected = warnDays.includes(days)
              return (
                <button
                  key={days}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setWarnDays(selected ? warnDays.filter((value) => value !== days) : [...warnDays, days])}
                  className={`pressable h-9 rounded-full px-3.5 text-small font-medium ${selected ? 'bg-accent text-white' : 'bg-fill'}`}
                >
                  {days === 1 ? '1 Tag' : `${days} Tage`}
                </button>
              )
            })}
          </div>
        </fieldset>

        <KindPicker value={kind} onChange={setKind} />
        <ProjectSelect id="project" projects={projects} value={projectId} onChange={setProjectId} />

        <div>
          <label htmlFor="note" className={fieldLabel}>
            Notiz
          </label>
          <textarea
            id="note"
            rows={3}
            className={`${textInput} h-auto w-full py-2.5`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={!canSave}>
            Speichern
          </button>
          {appointment && (
            <button
              type="button"
              className={`${quietButton} text-redpen`}
              onClick={async () => {
                showUndo(`„${appointment.title}“ gelöscht`, await deleteAppointment(store, appointment))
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
