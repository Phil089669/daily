// The day plan: weekly blocks, one-off appointments and market hours on the timeline of a logical day.
// Pure, shared with the Edge Functions (Deno).

import { addDays, daysBetween, logicalDay, wallTime, weekdayIndex, type DayKey } from './day.ts'
import { exchangeZone, marketEvents, type MarketEvent, type MarketId } from './markets.ts'

export type BlockKind = 'school' | 'study' | 'trading' | 'project' | 'sport' | 'other'
export const blockKinds: BlockKind[] = ['school', 'study', 'trading', 'project', 'sport', 'other']
export const kindLabels: Record<BlockKind, string> = {
  school: 'Schule',
  study: 'Lernen',
  trading: 'Trading',
  project: 'Projekt',
  sport: 'Sport',
  other: 'Sonstiges',
}

export type ColorName =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'mint'
  | 'teal'
  | 'cyan'
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'gray'
export const colorNames: ColorName[] = ['red', 'orange', 'yellow', 'green', 'mint', 'teal', 'cyan', 'blue', 'indigo', 'purple', 'pink', 'brown', 'gray']
export const kindColors: Record<BlockKind | 'market', ColorName> = {
  school: 'blue',
  study: 'indigo',
  trading: 'orange',
  project: 'purple',
  sport: 'teal',
  other: 'gray',
  market: 'yellow',
}

/**
 * A recurring block of the week template. Times are wall-clock minutes after midnight; a time before the
 * day start (default 04:00) lies after midnight, so "Mo 22:00–01:00" belongs to Monday's logical day.
 */
export type Block = {
  id: string
  title: string
  kind: BlockKind
  /** Monday = 0 … Sunday = 6, as logical days. */
  weekdays: number[]
  startMinute: number
  endMinute: number
  projectId: string | null
  validFrom: DayKey | null
  validUntil: DayKey | null
}

/** A change of one block on one logical day. The id is `${blockId}:${day}`, so every device writes the same record. */
export type BlockChange = {
  id: string
  blockId: string
  day: DayKey
  cancelled: boolean
  startMinute: number | null
  endMinute: number | null
}

export function blockChangeId(blockId: string, day: DayKey): string {
  return `${blockId}:${day}`
}

/** A one-off date or deadline on a calendar day; without a start it lasts all day. */
export type Appointment = {
  id: string
  title: string
  day: DayKey
  startMinute: number | null
  endMinute: number | null
  kind: BlockKind
  projectId: string | null
  /** A deadline is counted down, an ordinary appointment just appears on its day. */
  deadline: boolean
  /** Days before when it appears under "Demnächst". */
  warnDays: number[]
  note: string | null
}

export const defaultWarnDays = [7, 1]

export type Project = {
  id: string
  name: string
  color: ColorName
  /** Last day the project is shown; afterwards it and its blocks disappear by themselves. */
  activeUntil: DayKey | null
  sortOrder: number
  archived: boolean
}

export type Task = {
  id: string
  projectId: string | null
  title: string
  done: boolean
  doneAt: string | null
  sortOrder: number
}

export function isProjectActive(project: Project, day: DayKey): boolean {
  return !project.archived && (project.activeUntil === null || day <= project.activeUntil)
}

// ---------------------------------------------------------------------------------------------------
// Timeline

export type PlanItem = {
  key: string
  source: 'block' | 'appointment' | 'market'
  title: string
  detail: string | null
  kind: BlockKind | 'market'
  /** Minutes after the start of the logical day (0 = day start, e.g. 04:00); null for all-day items. */
  start: number | null
  /** Null for points in time (a deadline at 13:00, a market opening) and all-day items. */
  end: number | null
  cancelled: boolean
  /** Changed for this day only. */
  changed: boolean
  deadline: boolean
  projectId: string | null
  blockId: string | null
  appointmentId: string | null
}

/** Minutes after the logical day start for a wall-clock time on the same logical day. */
export function offsetOf(minutes: number, dayStartMinutes: number): number {
  return (((minutes - dayStartMinutes) % 1440) + 1440) % 1440
}

/** Wall-clock minutes after midnight for an offset into the logical day. */
export function minutesOf(offset: number, dayStartMinutes: number): number {
  return (((offset + dayStartMinutes) % 1440) + 1440) % 1440
}

/** End offset after `start`; an end at or before the start runs past the next day start. */
export function endOffset(start: number, endMinute: number, dayStartMinutes: number): number {
  const end = offsetOf(endMinute, dayStartMinutes)
  return end <= start ? end + 1440 : end
}

/** Logical day and offset of a calendar day and wall-clock time. */
export function logicalPosition(calendarDay: DayKey, minutes: number, dayStartMinutes: number): { day: DayKey; offset: number } {
  return {
    day: minutes < dayStartMinutes ? addDays(calendarDay, -1) : calendarDay,
    offset: offsetOf(minutes, dayStartMinutes),
  }
}

export type PlanInput = {
  day: DayKey
  dayStartMinutes: number
  timeZone: string
  blocks: Block[]
  changes: BlockChange[]
  appointments: Appointment[]
  projects: Project[]
  markets: readonly MarketId[]
}

export function blockOccursOn(block: Block, day: DayKey, projects: Map<string, Project>): boolean {
  if (!block.weekdays.includes(weekdayIndex(day))) return false
  if (block.validFrom && day < block.validFrom) return false
  if (block.validUntil && day > block.validUntil) return false
  const project = block.projectId ? projects.get(block.projectId) : undefined
  return !project || isProjectActive(project, day)
}

function blockItems(input: PlanInput, projects: Map<string, Project>): PlanItem[] {
  const changes = new Map(input.changes.map((change) => [change.id, change]))
  return input.blocks
    .filter((block) => blockOccursOn(block, input.day, projects))
    .map((block) => {
      const change = changes.get(blockChangeId(block.id, input.day))
      const startMinute = change?.startMinute ?? block.startMinute
      const endMinute = change?.endMinute ?? block.endMinute
      const start = offsetOf(startMinute, input.dayStartMinutes)
      return {
        key: `block:${block.id}`,
        source: 'block',
        title: block.title,
        detail: null,
        kind: block.kind,
        start,
        end: endOffset(start, endMinute, input.dayStartMinutes),
        cancelled: change?.cancelled ?? false,
        changed: change !== undefined && !change.cancelled && (change.startMinute !== null || change.endMinute !== null),
        deadline: false,
        projectId: block.projectId,
        blockId: block.id,
        appointmentId: null,
      }
    })
}

function appointmentItems(input: PlanInput): PlanItem[] {
  const items: PlanItem[] = []
  for (const appointment of input.appointments) {
    const base = {
      key: `appointment:${appointment.id}`,
      source: 'appointment' as const,
      title: appointment.title,
      detail: appointment.note,
      kind: appointment.kind,
      cancelled: false,
      changed: false,
      deadline: appointment.deadline,
      projectId: appointment.projectId,
      blockId: null,
      appointmentId: appointment.id,
    }
    if (appointment.startMinute === null) {
      if (appointment.day === input.day) items.push({ ...base, start: null, end: null })
      continue
    }
    const position = logicalPosition(appointment.day, appointment.startMinute, input.dayStartMinutes)
    if (position.day !== input.day) continue
    items.push({
      ...base,
      start: position.offset,
      end: appointment.endMinute === null ? null : endOffset(position.offset, appointment.endMinute, input.dayStartMinutes),
    })
  }
  return items
}

function marketItems(input: PlanInput): PlanItem[] {
  if (input.markets.length === 0) return []
  // New York is 4 to 10 hours behind Europe: its previous, same and next day can reach into this logical day.
  const events: MarketEvent[] = []
  for (const offset of [-1, 0, 1]) events.push(...marketEvents(addDays(input.day, offset), input.markets))
  const items: PlanItem[] = []
  for (const event of events) {
    const base = {
      key: `market:${event.market}:${event.exchangeDay}:${event.title}`,
      source: 'market' as const,
      title: event.title,
      detail: event.detail,
      kind: 'market' as const,
      cancelled: false,
      changed: false,
      deadline: false,
      projectId: null,
      blockId: null,
      appointmentId: null,
    }
    if (event.allDay) {
      // A holiday note belongs to the calendar day it is named after.
      if (event.exchangeDay === input.day) items.push({ ...base, start: null, end: null })
      continue
    }
    const startWall = wallTime(event.start, input.timeZone)
    const position = logicalPosition(startWall.day, startWall.minutes, input.dayStartMinutes)
    if (position.day !== input.day) continue
    // Sessions are shorter than a day, so the wall-clock end alone places them.
    const end = event.end ? endOffset(position.offset, wallTime(event.end, input.timeZone).minutes, input.dayStartMinutes) : null
    items.push({ ...base, start: position.offset, end })
  }
  return items
}

const sourceRank: Record<PlanItem['source'], number> = { appointment: 0, block: 1, market: 2 }

/** Everything on the timeline of one logical day: all-day items first, then by time. */
export function buildDayPlan(input: PlanInput): PlanItem[] {
  const projects = new Map(input.projects.map((project) => [project.id, project]))
  const items = [...blockItems(input, projects), ...appointmentItems(input), ...marketItems(input)]
  return items.sort((a, b) => {
    if (a.start === null || b.start === null) {
      if (a.start !== b.start) return a.start === null ? -1 : 1
      return sourceRank[a.source] - sourceRank[b.source] || a.title.localeCompare(b.title, 'de')
    }
    return a.start - b.start || (a.end ?? a.start) - (b.end ?? b.start) || sourceRank[a.source] - sourceRank[b.source]
  })
}

/** The logical day and the minutes since its start at `now`. */
export function nowOnTimeline(now: Date, dayStartMinutes: number, timeZone: string): { day: DayKey; offset: number } {
  const wall = wallTime(now, timeZone)
  return { day: logicalDay(now, dayStartMinutes, timeZone), offset: offsetOf(wall.minutes, dayStartMinutes) }
}

/** Own items (no market hours) running at `offset`, and the next one to start. */
export function nowAndNext(items: PlanItem[], offset: number): { running: PlanItem[]; next: PlanItem | null } {
  const own = items.filter((item) => item.source !== 'market' && !item.cancelled && item.start !== null)
  const running = own.filter((item) => item.end !== null && item.start! <= offset && offset < item.end)
  const next = own.find((item) => item.start! > offset) ?? null
  return { running, next }
}

// ---------------------------------------------------------------------------------------------------
// Deadlines

export type Upcoming = { appointment: Appointment; daysLeft: number }

/** Appointments after `today` inside their warning window (the largest of their warn days), soonest first. */
export function upcoming(appointments: Appointment[], today: DayKey): Upcoming[] {
  return appointments
    .map((appointment) => ({ appointment, daysLeft: daysBetween(today, appointment.day) }))
    .filter(({ appointment, daysLeft }) => {
      if (daysLeft < 1) return false
      const window = Math.max(0, ...(appointment.warnDays.length > 0 ? appointment.warnDays : defaultWarnDays))
      return daysLeft <= window
    })
    .sort(
      (a, b) =>
        a.appointment.day.localeCompare(b.appointment.day) ||
        (a.appointment.startMinute ?? -1) - (b.appointment.startMinute ?? -1) ||
        a.appointment.title.localeCompare(b.appointment.title, 'de'),
    )
}

/** "heute", "morgen", "in 6 Tagen" */
export function countdownText(daysLeft: number): string {
  if (daysLeft === 0) return 'heute'
  if (daysLeft === 1) return 'morgen'
  if (daysLeft === 2) return 'übermorgen'
  if (daysLeft < 0) return daysLeft === -1 ? 'gestern' : `vor ${-daysLeft} Tagen`
  return `in ${daysLeft} Tagen`
}

/** "1 Std. 20 Min.", "45 Min." */
export function durationText(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes))
  const hours = Math.floor(rounded / 60)
  const rest = rounded % 60
  if (hours === 0) return `${rest} Min.`
  return rest === 0 ? `${hours} Std.` : `${hours} Std. ${rest} Min.`
}

/** The New York calendar day of an instant, for market status. */
export function exchangeDayOf(now: Date): DayKey {
  return wallTime(now, exchangeZone).day
}
