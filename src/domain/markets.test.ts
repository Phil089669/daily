import { describe, expect, it } from 'vitest'
import { wallTime } from './day.ts'
import { easterSunday, marketEvents, marketStatus, usDay, usHolidays } from './markets.ts'

// NYSE Group, "2026, 2027 and 2028 Holiday and Early Closings Calendar" (press release, 23 Dec 2025).
const official: Record<number, string[]> = {
  2026: ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25'],
  2027: ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'],
  2028: ['2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25'],
}
const officialEarly = ['2026-11-27', '2026-12-24', '2027-11-26', '2028-07-03', '2028-11-24']

const berlin = 'Europe/Berlin'
const local = (date: Date) => wallTime(date, berlin)

describe('US holidays', () => {
  it.each(Object.keys(official).map(Number))('match the NYSE calendar for %i', (year) => {
    expect([...usHolidays(year).keys()].sort()).toEqual(official[year])
  })

  it('finds early closes and nothing else', () => {
    const early: string[] = []
    for (const year of [2026, 2027, 2028]) {
      for (let day = new Date(Date.UTC(year, 0, 1)); day.getUTCFullYear() === year; day.setUTCDate(day.getUTCDate() + 1)) {
        const key = day.toISOString().slice(0, 10)
        const info = usDay(key)
        if (info.type === 'open' && info.close !== 16 * 60) early.push(key)
      }
    }
    expect(early).toEqual(officialEarly)
  })

  it('computes Easter', () => {
    expect([2024, 2025, 2026, 2027, 2028].map(easterSunday)).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16'])
  })
})

describe('market events in Berlin time', () => {
  it('opens at 15:30 and closes at 22:00 on a normal day', () => {
    const [session] = marketEvents('2026-12-14', ['us'])
    expect(local(session.start)).toEqual({ day: '2026-12-14', minutes: 15 * 60 + 30 })
    expect(local(session.end!)).toEqual({ day: '2026-12-14', minutes: 22 * 60 })
  })

  it('opens at 14:30 between the US and the European clock change', () => {
    const [session] = marketEvents('2026-03-09', ['us'])
    expect(local(session.start).minutes).toBe(14 * 60 + 30)
    expect(local(session.end!).minutes).toBe(21 * 60)
  })

  it('closes at 19:00 on Christmas Eve', () => {
    const [session] = marketEvents('2026-12-24', ['us'])
    expect(local(session.end!).minutes).toBe(19 * 60)
    expect(session.detail).toBe('Verkürzter Handel')
  })

  it('names the holiday instead of a session', () => {
    const [note] = marketEvents('2026-12-25', ['us'])
    expect(note.allDay).toBe(true)
    expect(note.title).toBe('US-Börse geschlossen: Weihnachten')
  })

  it('pauses CME futures 23:00–00:00 and closes them on Friday', () => {
    const [pause] = marketEvents('2026-12-15', ['cme'])
    expect(local(pause.start)).toEqual({ day: '2026-12-15', minutes: 23 * 60 })
    expect(local(pause.end!)).toEqual({ day: '2026-12-16', minutes: 0 })
    const [friday] = marketEvents('2026-12-18', ['cme'])
    expect(friday.title).toBe('CME schließt fürs Wochenende')
    expect(friday.end).toBeNull()
    expect(marketEvents('2026-12-19', ['cme'])).toEqual([])
    const [sunday] = marketEvents('2026-12-20', ['cme'])
    expect(local(sunday.start)).toEqual({ day: '2026-12-21', minutes: 0 })
  })
})

describe('market status', () => {
  const at = (iso: string) => new Date(iso)

  it('is open until the close during the session', () => {
    const status = marketStatus('us', at('2026-12-14T15:00:00Z'), '2026-12-14')
    expect(status.open).toBe(true)
    expect(local(status.until).minutes).toBe(22 * 60)
  })

  it('opens on Monday when asked on Saturday', () => {
    const status = marketStatus('us', at('2026-12-19T12:00:00Z'), '2026-12-19')
    expect(status.open).toBe(false)
    expect(local(status.until)).toEqual({ day: '2026-12-21', minutes: 15 * 60 + 30 })
  })

  it('skips the holiday and names it', () => {
    const status = marketStatus('us', at('2026-12-25T12:00:00Z'), '2026-12-25')
    expect(local(status.until)).toEqual({ day: '2026-12-28', minutes: 15 * 60 + 30 })
    expect(status.holiday).toBe('Weihnachten')
  })

  it('knows the CME pause and the weekend', () => {
    const pause = marketStatus('cme', at('2026-12-15T22:30:00Z'), '2026-12-15')
    expect(pause.open).toBe(false)
    expect(local(pause.until)).toEqual({ day: '2026-12-16', minutes: 0 })
    const weekend = marketStatus('cme', at('2026-12-19T12:00:00Z'), '2026-12-19')
    expect(local(weekend.until)).toEqual({ day: '2026-12-21', minutes: 0 })
    const open = marketStatus('cme', at('2026-12-16T10:00:00Z'), '2026-12-16')
    expect(open.open).toBe(true)
    expect(local(open.until)).toEqual({ day: '2026-12-16', minutes: 23 * 60 })
  })
})
