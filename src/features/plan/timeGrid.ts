import type { CSSProperties } from 'react'
import type { ColorName } from '../../domain/plan.ts'
import { colorVar } from './format.ts'

// Shared by the day timeline and the week grid: minutes on the plan become rem, so the grid grows with the text size.

/** Height of one hour. */
export const hourRem = 3.4
/** Short entries still get room for one line of text. */
export const minVisualMinutes = 26

export const rem = (minutes: number) => `${(minutes * hourRem) / 60}rem`

/** A block's background: its colour mixed into the card, with a solid edge on the left. */
export function surface(color: ColorName, strength: number): CSSProperties {
  return {
    backgroundColor: `color-mix(in srgb, ${colorVar(color)} ${strength}%, var(--sheet))`,
    borderLeftColor: colorVar(color),
  }
}

export type Laned<T> = { item: T; lane: number; lanes: number }

/** Side-by-side columns for overlapping entries, as in a calendar's day view. Entries must be sorted by start. */
export function placeInLanes<T>(items: T[], span: (item: T) => { start: number; end: number }): Laned<T>[] {
  const placed: Laned<T>[] = []
  let cluster: { item: T; lane: number }[] = []
  let clusterEnd = -Infinity
  const laneEnds: number[] = []

  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((entry) => entry.lane + 1))
    for (const entry of cluster) placed.push({ ...entry, lanes })
    cluster = []
    laneEnds.length = 0
  }

  for (const item of items) {
    const { start, end } = span(item)
    if (start >= clusterEnd) flush()
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = end
    cluster.push({ item, lane })
    clusterEnd = Math.max(clusterEnd, end)
  }
  flush()
  return placed
}

/** Left offset and width of a lane, with a small gap between neighbours. */
export function laneStyle(lane: number, lanes: number): CSSProperties {
  return {
    left: `calc(${(lane / lanes) * 100}% + ${lane > 0 ? 2 : 0}px)`,
    width: `calc(${100 / lanes}% - ${lane > 0 ? 2 : 0}px)`,
  }
}

/**
 * The visible stretch of the day, in minutes since the day start: from the full hour before the earliest edge to
 * the full hour after the latest one, at least three hours. Full hours are wall-clock hours.
 */
export function hourRange(edges: number[], dayStartMinutes: number): { from: number; to: number; hours: number[] } {
  const toHour = (offset: number, up: boolean) => {
    const wall = offset + dayStartMinutes
    const rounded = up ? Math.ceil(wall / 60) * 60 : Math.floor(wall / 60) * 60
    return rounded - dayStartMinutes
  }
  let from = toHour(Math.min(...edges), false)
  let to = toHour(Math.max(...edges), true)
  if (to - from < 180) to = from + 180
  from = Math.max(from, toHour(0, false))
  to = Math.max(to, from + 60)
  const hours: number[] = []
  for (let offset = from; offset <= to; offset += 60) hours.push(offset)
  return { from, to, hours }
}
