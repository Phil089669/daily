// US exchange calendar and CME futures hours. Pure, shared with the Edge Functions (Deno).
//
// Everything is computed in New York time, so US and European daylight saving changes shift the
// local times by themselves (e.g. the US open is 14:30 in Berlin for a few weeks in March).

import { addDays, weekdayIndex, zonedInstant, type DayKey } from './day.ts'

export const exchangeZone = 'America/New_York'

export type MarketId = 'us' | 'cme'
export const marketIds: MarketId[] = ['us', 'cme']
export const marketLabels: Record<MarketId, string> = { us: 'US-Aktien', cme: 'CME-Futures' }

/** Regular US stock session in New York minutes. */
export const usOpen = 9 * 60 + 30
export const usClose = 16 * 60
export const usEarlyClose = 13 * 60
/** CME Globex (index futures, gold): Sunday 18:00 to Friday 17:00 New York, with a pause 17:00–18:00. */
export const cmeBreakStart = 17 * 60
export const cmeBreakEnd = 18 * 60

function key(year: number, month: number, day: number): DayKey {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** The `n`-th weekday (Monday = 0) of a month; n = -1 is the last one. */
function nthWeekday(year: number, month: number, weekday: number, n: number): DayKey {
  if (n > 0) {
    const first = key(year, month, 1)
    const offset = (weekday - weekdayIndex(first) + 7) % 7
    return addDays(first, offset + (n - 1) * 7)
  }
  const last = addDays(month === 12 ? key(year + 1, 1, 1) : key(year, month + 1, 1), -1)
  return addDays(last, -((weekdayIndex(last) - weekday + 7) % 7))
}

/** Easter Sunday (Gregorian calendar, anonymous algorithm). */
export function easterSunday(year: number): DayKey {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return key(year, month, day)
}

/** A holiday on Saturday is taken on Friday, one on Sunday on Monday. */
function observed(day: DayKey): DayKey {
  const weekday = weekdayIndex(day)
  if (weekday === 5) return addDays(day, -1)
  if (weekday === 6) return addDays(day, 1)
  return day
}

const holidayCache = new Map<number, Map<DayKey, string>>()

/** Days the NYSE is closed (NYSE Rule 7.2), with German names. */
export function usHolidays(year: number): Map<DayKey, string> {
  const cached = holidayCache.get(year)
  if (cached) return cached
  const days = new Map<DayKey, string>()
  // New Year's Day on a Saturday is not made up on the Friday before.
  const newYear = key(year, 1, 1)
  if (weekdayIndex(newYear) !== 5) days.set(observed(newYear), 'Neujahr')
  days.set(nthWeekday(year, 1, 0, 3), 'Martin Luther King Day')
  days.set(nthWeekday(year, 2, 0, 3), 'Presidents’ Day')
  days.set(addDays(easterSunday(year), -2), 'Karfreitag')
  days.set(nthWeekday(year, 5, 0, -1), 'Memorial Day')
  if (year >= 2022) days.set(observed(key(year, 6, 19)), 'Juneteenth')
  days.set(observed(key(year, 7, 4)), 'Unabhängigkeitstag')
  days.set(nthWeekday(year, 9, 0, 1), 'Labor Day')
  days.set(nthWeekday(year, 11, 3, 4), 'Thanksgiving')
  days.set(observed(key(year, 12, 25)), 'Weihnachten')
  holidayCache.set(year, days)
  return days
}

export type UsDay =
  | { type: 'open'; close: number }
  | { type: 'holiday'; name: string }
  | { type: 'weekend' }

/** How the US stock market trades on a New York calendar day. */
export function usDay(day: DayKey): UsDay {
  if (weekdayIndex(day) >= 5) return { type: 'weekend' }
  const year = Number(day.slice(0, 4))
  const holiday = usHolidays(year).get(day)
  if (holiday) return { type: 'holiday', name: holiday }
  // 13:00 closes: the day after Thanksgiving, and 3 July and 24 December when they are trading days.
  const early =
    addDays(nthWeekday(year, 11, 3, 4), 1) === day || day.slice(5) === '07-03' || day.slice(5) === '12-24'
  return { type: 'open', close: early ? usEarlyClose : usClose }
}

/** A market event as instants. Points (open, close) have no end. */
export type MarketEvent = {
  market: MarketId
  start: Date
  end: Date | null
  title: string
  detail: string | null
  /** Days without a start or end of a session, e.g. a US holiday, as a whole-day note. */
  allDay: boolean
  /** The New York day the event belongs to. */
  exchangeDay: DayKey
}

/** Sessions, pauses and notes of the chosen markets on one New York calendar day. */
export function marketEvents(exchangeDay: DayKey, markets: readonly MarketId[]): MarketEvent[] {
  const events: MarketEvent[] = []
  const at = (minutes: number) => zonedInstant(exchangeDay, minutes, exchangeZone)
  const us = usDay(exchangeDay)

  if (markets.includes('us')) {
    if (us.type === 'open') {
      events.push({
        market: 'us',
        start: at(usOpen),
        end: at(us.close),
        title: 'US-Börse',
        detail: us.close === usEarlyClose ? 'Verkürzter Handel' : null,
        allDay: false,
        exchangeDay,
      })
    } else if (us.type === 'holiday') {
      events.push({
        market: 'us',
        start: at(usOpen),
        end: null,
        title: `US-Börse geschlossen: ${us.name}`,
        detail: null,
        allDay: true,
        exchangeDay,
      })
    }
  }

  if (markets.includes('cme')) {
    const weekday = weekdayIndex(exchangeDay)
    const special = us.type === 'holiday' || (us.type === 'open' && us.close === usEarlyClose)
    const detail = special ? 'Feiertag in den USA: Sonderzeiten möglich' : null
    if (weekday <= 3) {
      events.push({ market: 'cme', start: at(cmeBreakStart), end: at(cmeBreakEnd), title: 'CME-Pause', detail, allDay: false, exchangeDay })
    } else if (weekday === 4) {
      events.push({ market: 'cme', start: at(cmeBreakStart), end: null, title: 'CME schließt fürs Wochenende', detail, allDay: false, exchangeDay })
    } else if (weekday === 6) {
      events.push({ market: 'cme', start: at(cmeBreakEnd), end: null, title: 'CME öffnet', detail, allDay: false, exchangeDay })
    }
  }
  return events
}

export type MarketStatus = { market: MarketId; open: boolean; until: Date; holiday: string | null }

/** Whether a market is open at `now`, and when that changes. Looks ahead up to two weeks. */
export function marketStatus(market: MarketId, now: Date, today: DayKey): MarketStatus {
  // `today` is the New York day of `now`; start one day earlier for sessions that run past midnight elsewhere.
  for (let offset = -1; offset <= 14; offset++) {
    const day = addDays(today, offset)
    if (market === 'us') {
      const us = usDay(day)
      if (us.type !== 'open') continue
      const open = zonedInstant(day, usOpen, exchangeZone)
      const close = zonedInstant(day, us.close, exchangeZone)
      if (now < open) {
        const todayInfo = usDay(today)
        return { market, open: false, until: open, holiday: todayInfo.type === 'holiday' ? todayInfo.name : null }
      }
      if (now < close) return { market, open: true, until: close, holiday: null }
    } else {
      // A session opens at 18:00 on each New York day from Sunday to Thursday and runs to 17:00 the next day.
      const weekday = weekdayIndex(day)
      if (weekday === 4 || weekday === 5) continue
      const open = zonedInstant(day, cmeBreakEnd, exchangeZone)
      const close = zonedInstant(addDays(day, 1), cmeBreakStart, exchangeZone)
      if (now < open) return { market, open: false, until: open, holiday: null }
      if (now < close) return { market, open: true, until: close, holiday: null }
    }
  }
  return { market, open: false, until: now, holiday: null }
}
