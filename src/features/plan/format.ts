import type { CSSProperties } from 'react'
import { clockText, formatDay, type DayKey } from '../../domain/day.ts'
import { kindColors, minutesOf, type BlockKind, type ColorName, type PlanItem } from '../../domain/plan.ts'

export const weekdayShort = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

export const colorLabels: Record<ColorName, string> = {
  red: 'Rot',
  orange: 'Orange',
  yellow: 'Gelb',
  green: 'Grün',
  mint: 'Mint',
  teal: 'Türkis',
  cyan: 'Cyan',
  blue: 'Blau',
  indigo: 'Indigo',
  purple: 'Lila',
  pink: 'Pink',
  brown: 'Braun',
  gray: 'Grau',
}

export function colorVar(color: ColorName): string {
  return `var(--sys-${color})`
}

/** Background in a system colour, for dots and bars. */
export function tint(color: ColorName): CSSProperties {
  return { backgroundColor: colorVar(color) }
}

export function kindColor(kind: BlockKind | 'market'): ColorName {
  return kindColors[kind]
}

/** "07:45" and "13:00" of an item, or null for all-day items. */
export function itemTimes(item: PlanItem, dayStartMinutes: number): { start: string; end: string | null } | null {
  if (item.start === null) return null
  return {
    start: clockText(minutesOf(item.start, dayStartMinutes)),
    end: item.end === null ? null : clockText(minutesOf(item.end, dayStartMinutes)),
  }
}

/** "Fr., 18. Dez." */
export function shortDate(day: DayKey): string {
  return formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' })
}

/** For <input type="time">. */
export function timeValue(minutes: number | null): string {
  return minutes === null ? '' : clockText(minutes)
}

/** A time of day in the user's zone, e.g. "15:30" or "Mo. 15:30" when it is not today. */
export function instantText(instant: Date, timeZone: string, now: Date): string {
  const time = instant.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone })
  const sameDay =
    instant.toLocaleDateString('de-DE', { timeZone }) === now.toLocaleDateString('de-DE', { timeZone }) ||
    instant.getTime() - now.getTime() < 12 * 3_600_000
  if (sameDay) return time
  const weekday = instant.toLocaleDateString('de-DE', { weekday: 'short', timeZone })
  return `${weekday} ${time}`
}
