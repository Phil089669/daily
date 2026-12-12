import { ChevronRight, Infinity as Endless, Play, Square, Timer } from 'lucide-react'
import { Link } from 'react-router'
import { widgetAction } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import { startFocus, stopFocus } from '../../data/dayActions.ts'
import type { FocusSessionRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { clockText, type DayKey } from '../../domain/day.ts'
import { clockSeconds, displaySeconds, isRunning, sessionMinutes, shortMinutes } from '../../domain/focus.ts'
import { minutesOf, type PlanItem, type Project } from '../../domain/plan.ts'
import { useClock } from '../../hooks/useClock.ts'
import { unlockAudio } from '../../lib/gong.ts'
import { colorVar } from '../plan/format.ts'

type Props = {
  open: FocusSessionRecord[]
  todayMinutes: number
  goalMinutes: number
  today: DayKey
  /** The block that runs now, to focus on it until it ends. */
  block: PlanItem | null
  /** Minutes since the day start. */
  offset: number
  dayStartMinutes: number
  projects: Map<string, Project>
  /** Yesterday's screen time is still missing. */
  askScreenTime: boolean
}

const quick = [25, 50, null] as const

/** Focus at a glance: the running timer, or today's total and one-tap starts. */
export function FocusWidget({ open, todayMinutes, goalMinutes, today, block, offset, dayStartMinutes, projects, askScreenTime }: Props) {
  const now = useClock(open.length > 0)
  const running = open.find((session) => isRunning(session, now)) ?? null
  const progress = Math.min(1, todayMinutes / goalMinutes)

  async function start(plannedMinutes: number | null, projectId: string | null = null, label: string | null = null) {
    unlockAudio()
    await startFocus(store, open, { day: today, plannedMinutes, projectId, label })
  }

  const blockMinutes = block?.end != null ? Math.round(block.end - offset) : 0
  const runningProject = running?.projectId ? projects.get(running.projectId) : undefined

  return (
    <Widget
      id="focus-widget"
      title="Fokus"
      icon={Timer}
      color="var(--chart-focus)"
      action={
        <Link to="/fokus" className={widgetAction}>
          Öffnen
        </Link>
      }
    >
      {running ? (
        <div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[2.6rem] leading-none font-light tracking-tight tabular-nums" role="timer">
                {clockSeconds(displaySeconds(running, now))}
              </p>
              <p className="mt-1.5 truncate text-small text-muted">
                {running.label ?? runningProject?.name ?? 'Fokus'}
                {running.plannedMinutes === null ? ' · Stoppuhr' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void stopFocus(store, running)}
              className="pressable inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-focus px-4 font-semibold text-white"
            >
              <Square size={14} fill="currentColor" />
              Beenden
            </button>
          </div>
          {running.plannedMinutes !== null && (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fill" aria-hidden="true">
              <div
                className="h-full rounded-full bg-focus transition-[width] duration-1000 ease-linear"
                style={{ width: `${(sessionMinutes(running, now) / running.plannedMinutes) * 100}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <div>
          <p className="text-small text-muted">
            Heute <span className="text-title font-bold text-fg">{shortMinutes(todayMinutes)}</span> von {shortMinutes(goalMinutes)}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill" aria-hidden="true">
            <div className="h-full rounded-full bg-focus" style={{ width: `${progress * 100}%` }} />
          </div>

          {block && blockMinutes >= 5 && (
            <button
              type="button"
              onClick={() => void start(Math.min(600, blockMinutes), block.projectId, block.title)}
              className="pressable mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left"
              style={{ backgroundColor: `color-mix(in srgb, ${colorVar(block.projectId ? (projects.get(block.projectId)?.color ?? 'indigo') : 'indigo')} 16%, transparent)` }}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-focus text-white">
                <Play size={14} fill="currentColor" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-small font-semibold">{block.title}</span>
                <span className="block text-caption text-muted">
                  Fokus bis {block.end != null ? clockText(minutesOf(block.end, dayStartMinutes)) : ''} · {shortMinutes(blockMinutes)}
                </span>
              </span>
            </button>
          )}

          <div className="mt-3 grid grid-cols-3 gap-2">
            {quick.map((minutes) => (
              <button
                key={minutes ?? 'stopwatch'}
                type="button"
                onClick={() => void start(minutes)}
                aria-label={minutes === null ? 'Stoppuhr starten' : `${minutes} Minuten starten`}
                className="pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-fill text-small font-semibold"
              >
                {minutes === null ? <Endless size={17} aria-hidden="true" /> : `${minutes} Min.`}
              </button>
            ))}
          </div>
        </div>
      )}

      {askScreenTime && (
        <Link to="/fokus" className="pressable mt-3 flex items-center gap-2 rounded-xl bg-screen/12 px-3 py-2 text-small">
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-screen" />
          <span className="flex-1">Bildschirmzeit von gestern eintragen</span>
          <ChevronRight size={16} aria-hidden="true" className="text-muted" />
        </Link>
      )}
    </Widget>
  )
}
