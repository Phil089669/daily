import type { DayKey } from './day.ts'

/**
 * One deep-work block. Everything is computed from timestamps, so a session is logged correctly even when the app
 * was closed while it ran.
 */
export type FocusSession = {
  id: string
  /** Logical day the session started on. */
  day: DayKey
  startedAt: string
  /** When it was stopped; null while it runs (or until the app notices that a timer ran out). */
  endedAt: string | null
  /** Length of a timer; null for the stopwatch. */
  plannedMinutes: number | null
  projectId: string | null
  label: string | null
}

export const focusPresets = [15, 25, 45, 60, 90]

/** A forgotten stopwatch stops counting after this long. */
export const stopwatchLimitMinutes = 6 * 60

const minuteMs = 60_000

/** When the session ends by itself: the timer's end, or the stopwatch limit. */
export function naturalEnd(session: FocusSession): Date {
  const start = new Date(session.startedAt).getTime()
  return new Date(start + (session.plannedMinutes ?? stopwatchLimitMinutes) * minuteMs)
}

/** Where the session stops counting, as of `now`. */
export function sessionEnd(session: FocusSession, now: Date): Date {
  if (session.endedAt) return new Date(session.endedAt)
  const natural = naturalEnd(session)
  return now < natural ? now : natural
}

export function isRunning(session: FocusSession, now: Date): boolean {
  return session.endedAt === null && now < naturalEnd(session)
}

/** Not stopped, but its time is up: it should be closed at its natural end. */
export function isOverdue(session: FocusSession, now: Date): boolean {
  return session.endedAt === null && now >= naturalEnd(session)
}

export function sessionMinutes(session: FocusSession, now: Date): number {
  return Math.max(0, (sessionEnd(session, now).getTime() - new Date(session.startedAt).getTime()) / minuteMs)
}

/** Seconds left on a timer, or seconds elapsed on a stopwatch. */
export function displaySeconds(session: FocusSession, now: Date): number {
  const elapsed = (sessionEnd(session, now).getTime() - new Date(session.startedAt).getTime()) / 1000
  return session.plannedMinutes === null ? Math.max(0, elapsed) : Math.max(0, session.plannedMinutes * 60 - elapsed)
}

/** "24:59" or "1:02:03". */
export function clockSeconds(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

/** Focus minutes per logical day. */
export function minutesByDay(sessions: FocusSession[], now: Date): Map<DayKey, number> {
  const totals = new Map<DayKey, number>()
  for (const session of sessions) totals.set(session.day, (totals.get(session.day) ?? 0) + sessionMinutes(session, now))
  return totals
}

/** Focus minutes per project (null = without project) between two days, both included. */
export function minutesByProject(sessions: FocusSession[], from: DayKey, to: DayKey, now: Date): Map<string | null, number> {
  const totals = new Map<string | null, number>()
  for (const session of sessions) {
    if (session.day < from || session.day > to) continue
    totals.set(session.projectId, (totals.get(session.projectId) ?? 0) + sessionMinutes(session, now))
  }
  return totals
}

/** "1:15 Std." or "45 Min.", short enough for rings and tiles. */
export function shortMinutes(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes))
  if (rounded < 60) return `${rounded} Min.`
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')} Std.`
}
