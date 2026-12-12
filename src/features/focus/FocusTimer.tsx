import { Infinity as Endless, Play, Square, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Toggle } from '../../components/Toggle.tsx'
import { useUndo } from '../../components/undoContext.ts'
import { deleteFocus, startFocus, stopFocus } from '../../data/dayActions.ts'
import type { FocusSessionRecord, ProjectRecord } from '../../data/db.ts'
import { useFocusPrefs } from '../../data/focusPrefs.ts'
import { store } from '../../data/instance.ts'
import type { DayKey } from '../../domain/day.ts'
import { clockSeconds, displaySeconds, focusPresets, naturalEnd, sessionMinutes } from '../../domain/focus.ts'
import { useClock } from '../../hooks/useClock.ts'
import { unlockAudio } from '../../lib/gong.ts'
import { colorVar } from '../plan/format.ts'

type Props = {
  running: FocusSessionRecord | null
  open: FocusSessionRecord[]
  projects: ProjectRecord[]
  today: DayKey
  timeZone: string
}

const radius = 46

/** The big timer: choose length, project and what you work on, then start; while it runs, a ring counts down. */
export function FocusTimer({ running, open, projects, today, timeZone }: Props) {
  const [prefs, setPrefs] = useFocusPrefs()
  const [label, setLabel] = useState('')
  const [projectId, setProjectId] = useState<string | null>(null)
  const showUndo = useUndo()
  const now = useClock(running !== null)
  const project = projects.find((candidate) => candidate.id === (running ? running.projectId : projectId))
  const color = project ? colorVar(project.color) : 'var(--chart-focus)'

  const seconds = running ? displaySeconds(running, now) : (prefs.minutes ?? 0) * 60
  const progress = running
    ? running.plannedMinutes === null
      ? (sessionMinutes(running, now) % 60) / 60
      : 1 - seconds / (running.plannedMinutes * 60)
    : 1
  const circumference = 2 * Math.PI * radius

  async function start() {
    unlockAudio()
    await startFocus(store, open, { day: today, plannedMinutes: prefs.minutes, projectId, label })
    setLabel('')
  }

  async function discard(session: FocusSessionRecord) {
    const undo = await deleteFocus(store, session)
    showUndo('Fokusblock verworfen', undo)
  }

  const endsAt = running && running.plannedMinutes !== null ? naturalEnd(running).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone }) : null

  return (
    <section aria-label="Fokus-Timer" className="card flex flex-col items-center rounded-3xl px-5 pt-5 pb-5 sm:pt-6 lg:px-8 lg:pt-8">
      <div className="relative size-[12.5rem] sm:size-[15.5rem]">
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="5" stroke={color} strokeOpacity={0.18} />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
            stroke={color}
            strokeDasharray={`${Math.max(0.001, Math.min(1, progress)) * circumference} ${circumference}`}
            className="transition-[stroke-dasharray] duration-1000 ease-linear motion-reduce:transition-none"
          />
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <p
            className="text-[2.9rem] leading-none font-light tracking-tight tabular-nums sm:text-[3.4rem]"
            role="timer"
            aria-label={running ? (running.plannedMinutes === null ? 'Stoppuhr läuft' : `Noch ${clockSeconds(seconds)}`) : undefined}
          >
            {running || prefs.minutes !== null ? clockSeconds(seconds) : '0:00'}
          </p>
          <p className="mt-2 text-small text-muted">
            {running ? (endsAt ? `Endet um ${endsAt}` : 'Stoppuhr') : prefs.minutes === null ? 'Stoppuhr' : 'Timer'}
          </p>
        </div>
      </div>

      {running ? (
        <>
          <div className="mt-4 text-center">
            <p className="text-title font-semibold">{running.label ?? 'Fokus'}</p>
            {project && (
              <p className="mt-0.5 flex items-center justify-center gap-1.5 text-small text-muted">
                <span className="size-2 rounded-full" style={{ backgroundColor: colorVar(project.color) }} />
                {project.name}
              </p>
            )}
          </div>
          <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void discard(running)}
              className="pressable inline-flex h-13 items-center justify-center gap-2 rounded-full bg-fill font-semibold text-redpen"
            >
              <Trash2 size={18} />
              Verwerfen
            </button>
            <button
              type="button"
              onClick={() => void stopFocus(store, running)}
              className="pressable inline-flex h-13 items-center justify-center gap-2 rounded-full bg-focus font-semibold text-white"
            >
              <Square size={16} fill="currentColor" />
              Beenden
            </button>
          </div>
        </>
      ) : (
        <div className="mt-4 w-full max-w-md sm:mt-5">
          <div role="radiogroup" aria-label="Länge" className="grid grid-cols-6 gap-1.5 sm:gap-2">
            {[...focusPresets, null].map((minutes) => {
              const selected = prefs.minutes === minutes
              return (
                <button
                  key={minutes ?? 'stopwatch'}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={minutes === null ? 'Stoppuhr' : `${minutes} Minuten`}
                  onClick={() => setPrefs({ minutes })}
                  className={`pressable inline-flex h-10 items-center justify-center rounded-full text-small font-semibold tabular-nums ${
                    selected ? 'bg-focus text-white' : 'bg-fill'
                  }`}
                >
                  {minutes === null ? <Endless size={18} aria-hidden="true" /> : minutes}
                </button>
              )
            })}
          </div>

          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Woran arbeitest du?"
            aria-label="Woran arbeitest du?"
            enterKeyHint="go"
            onKeyDown={(event) => {
              if (event.key === 'Enter') void start()
            }}
            className="mt-4 h-12 w-full rounded-xl bg-fill px-4 text-center text-body placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent"
          />

          {projects.length > 0 && (
            // One swipeable row on phones instead of a block of wrapped chips; the edges fade to show there is more.
            <div
              role="radiogroup"
              aria-label="Projekt"
              className="no-scrollbar -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 [mask-image:linear-gradient(to_right,transparent,black_1.25rem,black_calc(100%-1.25rem),transparent)] lg:mx-0 lg:flex-wrap lg:justify-center lg:overflow-visible lg:px-0 lg:[mask-image:none]"
            >
              {[null, ...projects].map((candidate) => {
                const id = candidate?.id ?? null
                const selected = projectId === id
                return (
                  <button
                    key={id ?? 'none'}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setProjectId(id)}
                    className={`pressable inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-small whitespace-nowrap ${
                      selected ? 'bg-fg text-paper' : 'bg-fill text-fg'
                    }`}
                  >
                    {candidate && <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: colorVar(candidate.color) }} />}
                    {candidate?.name ?? 'Ohne Projekt'}
                  </button>
                )
              })}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-2 rounded-2xl bg-fill/60 px-4 py-2">
            <div className="flex items-center justify-between gap-3 text-small">
              <span>Bildschirm anlassen</span>
              <Toggle label="Bildschirm anlassen" hideLabel checked={prefs.keepAwake} onChange={(keepAwake) => setPrefs({ keepAwake })} />
            </div>
            <div className="flex items-center justify-between gap-3 text-small">
              <span>Gong am Ende</span>
              <Toggle label="Gong am Ende" hideLabel checked={prefs.gong} onChange={(gong) => setPrefs({ gong })} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void start()}
            className="pressable mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-focus text-title font-semibold text-white shadow-[0_0.5rem_1.5rem_color-mix(in_srgb,var(--chart-focus)_35%,transparent)]"
          >
            <Play size={20} fill="currentColor" />
            Starten
          </button>
        </div>
      )}
    </section>
  )
}
