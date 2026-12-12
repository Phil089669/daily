import type { BarDatum } from '../../components/charts/BarChart.tsx'
import { addDays, formatDay, weekdayIndex, type DayKey } from '../../domain/day.ts'
import { weekdayShort } from '../plan/format.ts'

/** `count` days ending with `to`, oldest first. */
export function lastDays(to: DayKey, count: number): DayKey[] {
  return Array.from({ length: count }, (_, index) => addDays(to, index - count + 1))
}

/** A day for a chart: "Mo" under weeks, "14." under longer ranges. */
export function dayDatum(day: DayKey, value: number | null, labelStyle: 'weekday' | 'date'): BarDatum {
  return {
    key: day,
    label: labelStyle === 'weekday' ? weekdayShort[weekdayIndex(day)] : `${Number(day.slice(8))}.`,
    longLabel: formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' }),
    value,
  }
}

/** Axis ticks for minutes: "0", "30 Min.", "1 Std.", "1,5 Std." */
export function minuteTick(minutes: number): string {
  if (minutes === 0) return '0'
  if (minutes < 60) return `${minutes} Min.`
  const hours = minutes / 60
  return `${hours.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Std.`
}
