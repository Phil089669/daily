import { describe, expect, it } from 'vitest'
import { average, dailyValues, emptyDayEntry, rollingAverage, type DayEntry } from './dayEntry.ts'
import {
  clockSeconds,
  displaySeconds,
  isOverdue,
  isRunning,
  minutesByDay,
  minutesByProject,
  sessionMinutes,
  shortMinutes,
  stopwatchLimitMinutes,
  type FocusSession,
} from './focus.ts'

const at = (time: string) => new Date(`2026-12-14T${time}:00+01:00`)

function session(overrides: Partial<FocusSession>): FocusSession {
  return {
    id: 's',
    day: '2026-12-14',
    startedAt: at('15:00').toISOString(),
    endedAt: null,
    plannedMinutes: 25,
    projectId: null,
    label: null,
    ...overrides,
  }
}

describe('focus sessions', () => {
  it('count a running timer up to now and count down what is left', () => {
    const timer = session({})
    expect(isRunning(timer, at('15:10'))).toBe(true)
    expect(sessionMinutes(timer, at('15:10'))).toBe(10)
    expect(displaySeconds(timer, at('15:10'))).toBe(15 * 60)
  })

  it('stop counting when the timer ran out, even if the app was closed', () => {
    const timer = session({})
    expect(isRunning(timer, at('16:00'))).toBe(false)
    expect(isOverdue(timer, at('16:00'))).toBe(true)
    expect(sessionMinutes(timer, at('16:00'))).toBe(25)
    expect(displaySeconds(timer, at('16:00'))).toBe(0)
  })

  it('log the real length when stopped early', () => {
    const stopped = session({ endedAt: at('15:12').toISOString() })
    expect(isRunning(stopped, at('15:13'))).toBe(false)
    expect(isOverdue(stopped, at('15:13'))).toBe(false)
    expect(sessionMinutes(stopped, at('17:00'))).toBe(12)
  })

  it('let a stopwatch count up to its limit', () => {
    const stopwatch = session({ plannedMinutes: null })
    expect(displaySeconds(stopwatch, at('15:30'))).toBe(30 * 60)
    expect(sessionMinutes(stopwatch, new Date(at('15:00').getTime() + 24 * 3_600_000))).toBe(stopwatchLimitMinutes)
  })

  it('add up minutes per day and per project', () => {
    const sessions = [
      session({ id: 'a', endedAt: at('15:25').toISOString(), projectId: 'p' }),
      session({ id: 'b', startedAt: at('16:00').toISOString(), plannedMinutes: 50, endedAt: at('16:50').toISOString(), projectId: 'p' }),
      session({ id: 'c', day: '2026-12-13', startedAt: '2026-12-13T09:00:00Z', endedAt: '2026-12-13T09:45:00Z' }),
    ]
    const now = at('18:00')
    expect(minutesByDay(sessions, now)).toEqual(
      new Map([
        ['2026-12-14', 75],
        ['2026-12-13', 45],
      ]),
    )
    expect(minutesByProject(sessions, '2026-12-14', '2026-12-14', now)).toEqual(new Map([['p', 75]]))
  })

  it('format clocks and short durations', () => {
    expect(clockSeconds(25 * 60)).toBe('25:00')
    expect(clockSeconds(59.2)).toBe('1:00')
    expect(clockSeconds(3723)).toBe('1:02:03')
    expect(shortMinutes(45)).toBe('45 Min.')
    expect(shortMinutes(75)).toBe('1:15 Std.')
  })
})

describe('day entries', () => {
  it('list values per day with gaps as null', () => {
    const entries = new Map<string, DayEntry>([
      ['2026-12-12', { ...emptyDayEntry('2026-12-12'), screenMinutes: 120 }],
      ['2026-12-14', { ...emptyDayEntry('2026-12-14'), screenMinutes: 90 }],
    ])
    expect(dailyValues(entries, '2026-12-12', '2026-12-14', (entry) => entry.screenMinutes)).toEqual([
      { day: '2026-12-12', value: 120 },
      { day: '2026-12-13', value: null },
      { day: '2026-12-14', value: 90 },
    ])
  })

  it('average only the days with a value', () => {
    expect(rollingAverage([120, null, 90, 60], 3)).toEqual([120, 120, 105, 75])
    expect(rollingAverage([null, null])).toEqual([null, null])
    expect(average([null, 2, 4])).toBe(3)
    expect(average([null])).toBeNull()
  })
})
