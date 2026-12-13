import type { SchoolAccountStatus, SchoolItem, SchoolKind, SchoolSource, SchoolStatus } from '../../supabase/functions/_shared/school.ts'
import { addDays, daysBetween, formatDay, type DayKey } from './day.ts'

export type { SchoolAccountStatus, SchoolItem, SchoolKind, SchoolSource, SchoolStatus }

/** The app's own state of a school item: ticked off or not. The id is the item's id. */
export type SchoolMark = { id: string; done: boolean; doneAt: string | null }

export const noSchool: SchoolStatus = { untis: null, iserv: null }

function parseAccount(value: unknown): SchoolAccountStatus | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (typeof raw.server !== 'string' || typeof raw.username !== 'string') return null
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string) : null)
  return {
    server: raw.server,
    school: text('school') ?? '',
    username: raw.username,
    connectedAt: text('connectedAt') ?? '',
    lastSyncAt: text('lastSyncAt'),
    error: text('error'),
  }
}

/** The settings row "schoolStatus", which only the edge function writes. */
export function parseSchoolStatus(value: unknown): SchoolStatus {
  if (!value || typeof value !== 'object') return noSchool
  const raw = value as Record<string, unknown>
  return { untis: parseAccount(raw.untis), iserv: parseAccount(raw.iserv) }
}

export function isConnected(status: SchoolStatus): boolean {
  return status.untis !== null || status.iserv !== null
}

/** Homework and IServ tasks are the things to tick off. */
export function isTodo(item: SchoolItem): boolean {
  return item.kind === 'homework' || item.kind === 'task'
}

/** A tick in Daily wins; without one, homework Untis already lists as completed counts as done. */
export function isDone(item: SchoolItem, marks: Map<string, SchoolMark>): boolean {
  const mark = marks.get(item.id)
  return mark ? mark.done : item.status === 'completed'
}

const byTime = (a: SchoolItem, b: SchoolItem) =>
  a.day.localeCompare(b.day) || (a.startMinutes ?? -1) - (b.startMinutes ?? -1) || a.title.localeCompare(b.title, 'de')

/** Homework and tasks due in [from, to], earliest first. */
export function todosBetween(items: SchoolItem[], from: DayKey, to: DayKey): SchoolItem[] {
  return items.filter((item) => isTodo(item) && item.day >= from && item.day <= to).sort(byTime)
}

/** What is still to do: everything open from a week back on, earliest first. */
export function openTodos(items: SchoolItem[], marks: Map<string, SchoolMark>, today: DayKey): SchoolItem[] {
  return todosBetween(items, addDays(today, -7), '9999-12-31').filter((item) => !isDone(item, marks))
}

/** Exams from today on, the next first. */
export function upcomingExams(items: SchoolItem[], today: DayKey, days = 365): SchoolItem[] {
  const last = addDays(today, days)
  return items.filter((item) => item.kind === 'exam' && item.day >= today && item.day <= last).sort(byTime)
}

export function lessonsOn(items: SchoolItem[], day: DayKey): SchoolItem[] {
  return items.filter((item) => item.kind === 'lesson' && item.day === day).sort(byTime)
}

/** School days with lessons, from `from` on. */
export function lessonDays(items: SchoolItem[], from: DayKey): DayKey[] {
  return [...new Set(items.filter((item) => item.kind === 'lesson' && item.day >= from).map((item) => item.day))].sort()
}

/** IServ events and notices from `from` on, the nearest first. */
export function eventsFrom(items: SchoolItem[], from: DayKey): SchoolItem[] {
  return items.filter((item) => item.kind === 'event' && item.day >= from).sort(byTime)
}

export function recentNotices(items: SchoolItem[], today: DayKey, days = 14): SchoolItem[] {
  const first = addDays(today, -days)
  return items.filter((item) => item.kind === 'notice' && item.day >= first).sort((a, b) => byTime(b, a))
}

/** "heute", "morgen", "in 3 Tagen", "Mo, 22.12." or, for the past, "gestern" and "seit Mo, 15.12.". */
export function dueText(day: DayKey, today: DayKey): string {
  const days = daysBetween(today, day)
  if (days === 0) return 'heute'
  if (days === 1) return 'morgen'
  if (days === 2) return 'übermorgen'
  if (days === -1) return 'gestern'
  const date = formatDay(day, { weekday: 'short', day: 'numeric', month: 'numeric' })
  if (days < 0) return `seit ${date}`
  if (days < 7) return `in ${days} Tagen`
  return date
}

/** For homework: "bis heute", "bis morgen", "bis Donnerstag", "bis Mo, 22.12." or "überfällig seit gestern". */
export function deadlineText(day: DayKey, today: DayKey): string {
  const days = daysBetween(today, day)
  if (days < 0) return `überfällig ${days === -1 ? 'seit gestern' : dueText(day, today)}`
  if (days <= 1) return `bis ${dueText(day, today)}`
  if (days < 7) return `bis ${formatDay(day, { weekday: 'long' })}`
  return `bis ${dueText(day, today)}`
}

/** Days until an exam: 0 means today. */
export function daysUntil(day: DayKey, today: DayKey): number {
  return daysBetween(today, day)
}

export const sourceName: Record<SchoolSource, string> = { untis: 'Untis', iserv: 'IServ' }
