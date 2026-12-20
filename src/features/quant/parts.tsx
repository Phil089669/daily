import { Check, Circle, Lock, RotateCcw } from 'lucide-react'
import { addDays, type DayKey } from '../../domain/day.ts'


/** ▮▮▮▯▯ difficulty in mono. */
export function Difficulty({ level }: { level: number }) {
  return (
    <span className="q-mono inline-flex gap-0.5" aria-label={`Schwierigkeit ${level} von 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} aria-hidden="true" className={`h-2.5 w-1 rounded-[1px] ${i <= level ? 'bg-[var(--q-amber)]' : 'bg-[var(--q-dim)]/40'}`} />
      ))}
    </span>
  )
}

export function StatusDot({ solved, due, locked, tried }: { solved: boolean; due?: boolean; locked?: boolean; tried?: boolean }) {
  if (locked) return <Lock size={14} className="text-[var(--q-dim)]" aria-label="gesperrt" />
  if (due) return <RotateCcw size={14} className="text-[var(--q-amber)]" aria-label="Wiederholung fällig" />
  if (solved)
    return (
      <span className="grid size-4 place-items-center rounded-full bg-[var(--q-amber)] text-[#1a0f06]" aria-label="gelöst">
        <Check size={11} strokeWidth={3} />
      </span>
    )
  return <Circle size={14} className={tried ? 'text-[var(--q-amber)]' : 'text-[var(--q-dim)]'} aria-label={tried ? 'versucht' : 'offen'} />
}

/** Thin progress bar with a mono percentage. */
export function ShareBar({ share }: { share: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-[var(--q-dim)]/30">
        <div className="h-full rounded-full bg-[var(--q-amber)]" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <span className="q-mono w-10 text-right text-[0.75rem] text-[var(--q-muted)]">{Math.round(share * 100)}%</span>
    </div>
  )
}

/** The last weeks as a tape of cells, brighter on days with more solves. */
export function ActivityTape({ perDay, today, weeks = 14 }: { perDay: Map<DayKey, number>; today: DayKey; weeks?: number }) {
  const days: DayKey[] = []
  for (let i = weeks * 7 - 1; i >= 0; i--) days.push(addDays(today, -i))
  const cols: DayKey[][] = []
  for (let i = 0; i < days.length; i += 7) cols.push(days.slice(i, i + 7))
  return (
    <div className="flex gap-[3px]" role="img" aria-label={`Gelöste Aufgaben der letzten ${weeks} Wochen`}>
      {cols.map((col, c) => (
        <div key={c} className="flex flex-1 flex-col gap-[3px]">
          {col.map((day) => {
            const n = perDay.get(day) ?? 0
            const alpha = n === 0 ? 0.07 : Math.min(1, 0.3 + n * 0.18)
            return (
              <span
                key={day}
                title={`${day}: ${n}`}
                className={`aspect-square w-full rounded-[2px] ${day === today ? 'ring-1 ring-[var(--q-amber-2)]' : ''}`}
                style={{ background: n === 0 ? `rgb(255 220 190 / ${alpha})` : `rgb(255 159 74 / ${alpha})` }}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}
