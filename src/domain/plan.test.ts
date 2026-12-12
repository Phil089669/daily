import { describe, expect, it } from 'vitest'
import { clockText, zonedInstant } from './day.ts'
import {
  blockChangeId,
  buildDayPlan,
  countdownText,
  durationText,
  minutesOf,
  nowAndNext,
  nowOnTimeline,
  upcoming,
  type Appointment,
  type Block,
  type PlanInput,
  type Project,
} from './plan.ts'

const hm = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3))

function block(overrides: Partial<Block> & Pick<Block, 'id' | 'title'>): Block {
  return {
    kind: 'other',
    weekdays: [0, 1, 2, 3, 4],
    startMinute: hm('08:00'),
    endMinute: hm('09:00'),
    projectId: null,
    validFrom: null,
    validUntil: null,
    ...overrides,
  }
}

function appointment(overrides: Partial<Appointment> & Pick<Appointment, 'id' | 'title' | 'day'>): Appointment {
  return { startMinute: null, endMinute: null, kind: 'other', projectId: null, deadline: false, warnDays: [7, 1], note: null, ...overrides }
}

function input(overrides: Partial<PlanInput>): PlanInput {
  return {
    day: '2026-12-14',
    dayStartMinutes: 240,
    timeZone: 'Europe/Berlin',
    blocks: [],
    changes: [],
    appointments: [],
    projects: [],
    markets: [],
    ...overrides,
  }
}

/** Items as "HH:MM–HH:MM title" in wall-clock time, for readable expectations. */
function show(plan: ReturnType<typeof buildDayPlan>, dayStart = 240): string[] {
  return plan.map((item) => {
    if (item.start === null) return `ganztägig ${item.title}`
    const start = clockText(minutesOf(item.start, dayStart))
    const end = item.end === null ? '' : `–${clockText(minutesOf(item.end, dayStart))}`
    return `${start}${end} ${item.title}${item.cancelled ? ' (fällt aus)' : ''}`
  })
}

describe('day plan', () => {
  it('places blocks of the weekday in time order', () => {
    const plan = buildDayPlan(
      input({
        blocks: [
          block({ id: 'b', title: 'Lernen', startMinute: hm('16:00'), endMinute: hm('17:30') }),
          block({ id: 'a', title: 'Schule', startMinute: hm('07:45'), endMinute: hm('13:00') }),
          block({ id: 'c', title: 'Training', weekdays: [5] }),
        ],
      }),
    )
    expect(show(plan)).toEqual(['07:45–13:00 Schule', '16:00–17:30 Lernen'])
  })

  it('keeps late-night times on the logical day', () => {
    const plan = buildDayPlan(
      input({
        blocks: [
          block({ id: 'late', title: 'Nachtschicht', startMinute: hm('23:30'), endMinute: hm('01:00') }),
          block({ id: 'early', title: 'Frühsport', startMinute: hm('06:00'), endMinute: hm('06:30') }),
        ],
      }),
    )
    expect(show(plan)).toEqual(['06:00–06:30 Frühsport', '23:30–01:00 Nachtschicht'])
    expect(plan[1].end! - plan[1].start!).toBe(90)
  })

  it('applies changes for one day and shows cancelled blocks', () => {
    const blocks = [block({ id: 'a', title: 'Schule' }), block({ id: 'b', title: 'Lernen', startMinute: hm('15:00'), endMinute: hm('16:00') })]
    const changes = [
      { id: blockChangeId('a', '2026-12-14'), blockId: 'a', day: '2026-12-14', cancelled: true, startMinute: null, endMinute: null },
      { id: blockChangeId('b', '2026-12-14'), blockId: 'b', day: '2026-12-14', cancelled: false, startMinute: hm('17:00'), endMinute: hm('18:00') },
      { id: blockChangeId('b', '2026-12-15'), blockId: 'b', day: '2026-12-15', cancelled: true, startMinute: null, endMinute: null },
    ]
    const plan = buildDayPlan(input({ blocks, changes }))
    expect(show(plan)).toEqual(['08:00–09:00 Schule (fällt aus)', '17:00–18:00 Lernen'])
    expect(plan[1].changed).toBe(true)
  })

  it('respects validity and hides blocks of ended projects', () => {
    const projects: Project[] = [{ id: 'contest', name: 'Wettbewerb', color: 'orange', activeUntil: '2026-12-18', sortOrder: 0, archived: false }]
    const blocks = [
      block({ id: 'a', title: 'Projekt-Check', projectId: 'contest' }),
      block({ id: 'b', title: 'Ab Januar', validFrom: '2027-01-04' }),
    ]
    expect(show(buildDayPlan(input({ blocks, projects, day: '2026-12-18' })))).toEqual(['08:00–09:00 Projekt-Check'])
    expect(show(buildDayPlan(input({ blocks, projects, day: '2026-12-21' })))).toEqual([])
    expect(show(buildDayPlan(input({ blocks, projects, day: '2027-01-04' })))).toEqual(['08:00–09:00 Ab Januar'])
  })

  it('puts appointments on their day; early-morning ones on the day before', () => {
    const appointments = [
      appointment({ id: '1', title: 'Wettbewerbsende', day: '2026-12-14', startMinute: hm('13:00') }),
      appointment({ id: '2', title: 'Ganzer Tag', day: '2026-12-14' }),
      appointment({ id: '3', title: 'Nachts', day: '2026-12-15', startMinute: hm('02:00'), endMinute: hm('03:00') }),
    ]
    expect(show(buildDayPlan(input({ appointments })))).toEqual(['ganztägig Ganzer Tag', '13:00 Wettbewerbsende', '02:00–03:00 Nachts'])
  })

  it('adds market hours in local time', () => {
    const plan = buildDayPlan(input({ markets: ['us', 'cme'] }))
    expect(show(plan)).toEqual(['15:30–22:00 US-Börse', '23:00–00:00 CME-Pause'])
  })

  it('shows the Sunday-night CME open on Sunday and holidays as all-day notes', () => {
    expect(show(buildDayPlan(input({ day: '2026-12-20', markets: ['us', 'cme'] })))).toEqual(['00:00 CME öffnet'])
    expect(show(buildDayPlan(input({ day: '2026-12-25', markets: ['us'] })))).toEqual(['ganztägig US-Börse geschlossen: Weihnachten'])
  })
})

describe('now and next', () => {
  const plan = buildDayPlan(
    input({
      blocks: [
        block({ id: 'a', title: 'Schule', startMinute: hm('07:45'), endMinute: hm('13:00') }),
        block({ id: 'b', title: 'Lernen', startMinute: hm('16:00'), endMinute: hm('17:00') }),
      ],
      markets: ['us'],
    }),
  )

  it('finds the running block and the next one, ignoring market hours', () => {
    const now = nowOnTimeline(zonedInstant('2026-12-14', hm('10:00'), 'Europe/Berlin'), 240, 'Europe/Berlin')
    expect(now).toEqual({ day: '2026-12-14', offset: 360 })
    const { running, next } = nowAndNext(plan, now.offset)
    expect(running.map((item) => item.title)).toEqual(['Schule'])
    expect(next?.title).toBe('Lernen')
  })

  it('has nothing running in a gap and nothing next at night', () => {
    expect(nowAndNext(plan, hm('14:00') - 240).running).toEqual([])
    expect(nowAndNext(plan, hm('23:00') - 240)).toEqual({ running: [], next: null })
  })

  it('counts the hour after midnight to the previous logical day', () => {
    const now = nowOnTimeline(zonedInstant('2026-12-15', hm('01:00'), 'Europe/Berlin'), 240, 'Europe/Berlin')
    expect(now).toEqual({ day: '2026-12-14', offset: 21 * 60 })
  })
})

describe('upcoming deadlines', () => {
  it('lists appointments inside their warning window, soonest first', () => {
    const list = upcoming(
      [
        appointment({ id: 'a', title: 'Abgabe', day: '2026-12-18', startMinute: hm('13:00'), deadline: true }),
        appointment({ id: 'b', title: 'Zu weit', day: '2026-12-30' }),
        appointment({ id: 'c', title: 'Heute', day: '2026-12-12' }),
        appointment({ id: 'd', title: 'Lang vorher', day: '2027-01-02', warnDays: [30] }),
        appointment({ id: 'e', title: 'Morgen', day: '2026-12-13', warnDays: [] }),
      ],
      '2026-12-12',
    )
    expect(list.map((entry) => `${entry.appointment.title} ${entry.daysLeft}`)).toEqual(['Morgen 1', 'Abgabe 6', 'Lang vorher 21'])
  })

  it('words countdowns and durations', () => {
    expect([0, 1, 2, 6, -1, -3].map(countdownText)).toEqual(['heute', 'morgen', 'übermorgen', 'in 6 Tagen', 'gestern', 'vor 3 Tagen'])
    expect([45, 60, 80, 0].map(durationText)).toEqual(['45 Min.', '1 Std.', '1 Std. 20 Min.', '0 Min.'])
  })
})
