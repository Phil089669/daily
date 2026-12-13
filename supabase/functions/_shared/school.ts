// Turns WebUntis and IServ answers into one list of school items. No Deno or DOM APIs here, so Vitest can test it.
// Neither system has an official API for students: WebUntis is read through the JSON-RPC and web endpoints its own
// web app uses, IServ through its login form, the exercise list page and two JSON endpoints.

export type SchoolSource = 'untis' | 'iserv'
export type SchoolKind = 'lesson' | 'homework' | 'exam' | 'task' | 'event' | 'notice'

/** One entry from a school system, as stored in `school_items`. Days are "YYYY-MM-DD", times minutes after midnight. */
export type SchoolItem = {
  id: string
  source: SchoolSource
  kind: SchoolKind
  day: string
  startMinutes: number | null
  endMinutes: number | null
  subject: string | null
  title: string
  details: string | null
  /** Lessons: "cancelled" or "irregular"; homework: "completed". */
  status: string | null
  url: string | null
  extra: Record<string, string | number | boolean | null>
}

/** What the app shows about a connection. Stored by the edge function in the settings row "schoolStatus". */
export type SchoolAccountStatus = {
  server: string
  school: string
  username: string
  connectedAt: string
  lastSyncAt: string | null
  /** Why the last sync failed or was incomplete; null when it went fine. */
  error: string | null
}

export type SchoolStatus = { untis: SchoolAccountStatus | null; iserv: SchoolAccountStatus | null }

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)
const clean = (text: unknown) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '')
const orNull = (text: string) => (text === '' ? null : text)

// ---------------------------------------------------------------- WebUntis

export type UntisAddress = { server: string; school: string }

/**
 * Reads the server and school from what the user pastes: the address of the WebUntis login page
 * (e.g. "https://nessa.webuntis.com/WebUntis/?school=gym-beispiel#/basic/login") or just the server.
 */
export function parseUntisAddress(input: string, school = ''): UntisAddress | null {
  const text = input.trim()
  if (text === '') return null
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    if (!/^[a-z0-9.-]+$/i.test(url.hostname) || !url.hostname.includes('.')) return null
    // The school sits in the query, sometimes after the hash of the single page app.
    const fromQuery = url.searchParams.get('school') ?? new URLSearchParams(url.hash.split('?')[1] ?? '').get('school')
    const name = (school.trim() || fromQuery || '').trim()
    return name ? { server: url.hostname.toLowerCase(), school: name } : null
  } catch {
    return null
  }
}

/** WebUntis writes days as 20261214 and times as 745 or 1330. */
export function untisDay(value: number): string {
  const text = String(value).padStart(8, '0')
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
}

export function untisMinutes(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.floor(value / 100) * 60 + (value % 100)
}

export function toUntisDay(day: string): number {
  return Number(day.replaceAll('-', ''))
}

type Named = { name?: string; longname?: string }

export type UntisLesson = {
  id: number
  date: number
  startTime: number
  endTime: number
  su?: Named[]
  te?: Named[]
  ro?: Named[]
  lstext?: string
  code?: string
  info?: string
  substText?: string
  activityType?: string
}

const names = (list: Named[] | undefined, key: 'name' | 'longname' = 'name') =>
  (list ?? []).map((entry) => clean(entry[key] ?? entry.name)).filter(Boolean)

export function untisLessons(lessons: UntisLesson[]): SchoolItem[] {
  return lessons.map((lesson) => {
    const subject = names(lesson.su)[0] ?? null
    const longName = names(lesson.su, 'longname')[0]
    return {
      id: `untis-lesson-${lesson.id}-${lesson.date}`,
      source: 'untis',
      kind: 'lesson',
      day: untisDay(lesson.date),
      startMinutes: untisMinutes(lesson.startTime),
      endMinutes: untisMinutes(lesson.endTime),
      subject,
      title: clip(longName || subject || clean(lesson.lstext) || clean(lesson.activityType) || 'Stunde', 200),
      details: orNull(clip([clean(lesson.substText), clean(lesson.info), clean(lesson.lstext)].filter(Boolean).join(' · '), 1000)),
      status: lesson.code === 'cancelled' || lesson.code === 'irregular' ? lesson.code : null,
      url: null,
      extra: { room: orNull(names(lesson.ro).join(', ')), teacher: orNull(names(lesson.te).join(', ')) },
    }
  })
}

export type UntisHomeworkData = {
  homeworks?: { id: number; lessonId: number; date: number; dueDate: number; text?: string; remark?: string; completed?: boolean }[]
  lessons?: { id: number; subject?: string; lessonType?: string }[]
}

export function untisHomework(data: UntisHomeworkData): SchoolItem[] {
  const subjects = new Map((data.lessons ?? []).map((lesson) => [lesson.id, clean(lesson.subject)]))
  return (data.homeworks ?? []).map((homework) => {
    const text = (homework.text ?? '').trim()
    const firstLine = clean(text.split('\n').find((line) => line.trim() !== '') ?? '')
    const subject = orNull(subjects.get(homework.lessonId) ?? '')
    return {
      id: `untis-hw-${homework.id}`,
      source: 'untis',
      kind: 'homework',
      day: untisDay(homework.dueDate),
      startMinutes: null,
      endMinutes: null,
      subject,
      title: clip(firstLine || (subject ? `Hausaufgabe ${subject}` : 'Hausaufgabe'), 200),
      details: orNull(clip([text, clean(homework.remark)].filter(Boolean).join('\n\n'), 4000)),
      status: homework.completed ? 'completed' : null,
      url: null,
      extra: { assigned: untisDay(homework.date) },
    }
  })
}

export type UntisExam = {
  id: number
  examType?: string
  name?: string
  examDate: number
  startTime?: number
  endTime?: number
  subject?: string
  teachers?: string[]
  rooms?: string[]
  text?: string
}

export function untisExams(exams: UntisExam[]): SchoolItem[] {
  return exams.map((exam) => {
    const subject = orNull(clean(exam.subject))
    const type = clean(exam.examType)
    return {
      id: `untis-exam-${exam.id}`,
      source: 'untis',
      kind: 'exam',
      day: untisDay(exam.examDate),
      startMinutes: untisMinutes(exam.startTime),
      endMinutes: untisMinutes(exam.endTime),
      subject,
      title: clip(clean(exam.name) || [type || 'Prüfung', subject].filter(Boolean).join(' '), 200),
      details: orNull(clip(clean(exam.text), 2000)),
      status: null,
      url: null,
      extra: { type: orNull(type), room: orNull((exam.rooms ?? []).map(clean).join(', ')), teacher: orNull((exam.teachers ?? []).map(clean).join(', ')) },
    }
  })
}

// ---------------------------------------------------------------- IServ

/** "schule.de", "https://iserv.schule.de/iserv/app" → "https://iserv.schule.de". */
export function parseIServAddress(input: string): string | null {
  const text = input.trim()
  if (text === '') return null
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    if (!/^[a-z0-9.-]+$/i.test(url.hostname) || !url.hostname.includes('.')) return null
    return `https://${url.hostname.toLowerCase()}`
  } catch {
    return null
  }
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replaceAll('&quot;', '"')
    .replaceAll('&#039;', "'")
    .replaceAll('&apos;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
}

const stripTags = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

function attributes(tag: string): Map<string, string> {
  const result = new Map<string, string>()
  for (const [, name, double, single, bare] of tag.matchAll(/([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    result.set(name.toLowerCase(), decodeEntities(double ?? single ?? bare ?? ''))
  }
  return result
}

/** The fields of the first form on a page (hidden tokens included), for posting the login. */
export function formFields(html: string): { action: string | null; fields: URLSearchParams } {
  const form = html.match(/<form\b[^>]*>([\s\S]*?)<\/form>/i)
  const fields = new URLSearchParams()
  if (!form) return { action: null, fields }
  for (const [input] of form[1].matchAll(/<input\b[^>]*>/gi)) {
    const attrs = attributes(input.slice(6))
    const name = attrs.get('name')
    const type = attrs.get('type')?.toLowerCase()
    if (!name || ((type === 'checkbox' || type === 'radio') && !attrs.has('checked'))) continue
    fields.set(name, attrs.get('value') ?? '')
  }
  const action = attributes(form[0].slice(5, -1)).get('action') ?? null
  return { action: action || null, fields }
}

export type IServLoginProblem = 'password' | 'account' | 'twoFactor' | null

export function iservLoginProblem(html: string, path: string): IServLoginProblem {
  if (html.includes('Account existiert nicht')) return 'account'
  if (html.includes('Anmeldung fehlgeschlagen') || html.includes('Login failed')) return 'password'
  if (path.includes('/twofactor') || html.includes('two_factor_login_form')) return 'twoFactor'
  return null
}

const dateTime = /(\d{2})\.(\d{2})\.(\d{4})(?:[,\s]+(\d{1,2}):(\d{2}))?/g
const hasDate = /\d{2}\.\d{2}\.\d{4}/

/** The open exercises from the list page /iserv/exercise: title, link, start and due date. */
export function iservExercises(html: string, origin: string): SchoolItem[] {
  const table = html.match(/<table\b[^>]*id="crud-table"[^>]*>([\s\S]*?)<\/table>/i)?.[1] ?? html
  const body = table.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1] ?? table
  const items: SchoolItem[] = []
  for (const [, rowHtml] of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const link = rowHtml.match(/<a\b[^>]*href="([^"]*\/exercise\/show\/(\d+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/i)
    if (!link) continue
    const dates = [...stripTags(rowHtml).matchAll(dateTime)].map(([, d, m, y, h, min]) => ({
      day: `${y}-${m}-${d}`,
      minutes: h === undefined ? null : Number(h) * 60 + Number(min),
    }))
    // The list shows the start date, then the due date.
    const due = dates[1] ?? dates[0]
    if (!due) continue
    const cells = [...rowHtml.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => stripTags(cell))
    const title = stripTags(link[3])
    items.push({
      id: `iserv-task-${link[2]}`,
      source: 'iserv',
      kind: 'task',
      day: due.day,
      startMinutes: due.minutes,
      endMinutes: null,
      subject: null,
      title: clip(title || 'Aufgabe', 200),
      details: null,
      status: null,
      url: new URL(decodeEntities(link[1]), origin).href,
      extra: { start: dates.length > 1 ? dates[0].day : null, tags: orNull(clip(cells.slice(1).filter((cell) => cell !== '' && !hasDate.test(cell)).join(', '), 200)) },
    })
  }
  return items
}

/** Local day and minutes of an instant, in the user's time zone. */
export function localParts(value: string, timeZone: string): { day: string; minutes: number } | null {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  )
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

/**
 * IServ dates come as ISO strings with an offset, as wall times without one ("2026-12-14 08:00:00"), as plain days,
 * or as {date: "2026-12-14 08:00:00.000000", timezone: "Europe/Berlin"}. Wall times are school time already.
 */
export function iservWhen(value: unknown, timeZone: string): { day: string; minutes: number | null } | null {
  const raw =
    typeof value === 'string'
      ? value.trim()
      : value && typeof value === 'object' && typeof (value as { date?: unknown }).date === 'string'
        ? (value as { date: string }).date.trim()
        : ''
  const wall = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?$/)
  if (wall) return { day: wall[1], minutes: wall[2] === undefined ? null : Number(wall[2]) * 60 + Number(wall[3]) }
  return localParts(raw, timeZone)
}

export function iservEvents(json: unknown, timeZone: string): SchoolItem[] {
  const events = json && typeof json === 'object' && Array.isArray((json as { events?: unknown }).events) ? (json as { events: Record<string, unknown>[] }).events : []
  const items: SchoolItem[] = []
  for (const event of events) {
    const allDay = event.allDay === true || event.isAllDay === true || event.allDayLong === true
    const start = iservWhen(event.start, timeZone)
    if (!start) continue
    const end = allDay ? null : iservWhen(event.end, timeZone)
    const title = clean(event.title ?? event.summary ?? event.subject)
    const key = clean(event.uid ?? event.id ?? event.hash) || `${start.day}-${title}`
    items.push({
      id: `iserv-event-${key}-${start.day}`.slice(0, 200),
      source: 'iserv',
      kind: 'event',
      day: start.day,
      startMinutes: allDay ? null : start.minutes,
      endMinutes: end && end.day === start.day && start.minutes !== null ? end.minutes : null,
      subject: null,
      title: clip(title || 'Termin', 200),
      details: orNull(clip(clean(event.description), 2000)),
      status: null,
      url: null,
      extra: { calendar: orNull(clean(event.calendar ?? event.calendarName)), location: orNull(clean(event.location)) },
    })
  }
  return items
}

export function iservNotices(json: unknown, origin: string, timeZone: string): SchoolItem[] {
  const data = json && typeof json === 'object' ? ((json as { data?: unknown }).data ?? json) : null
  const list = data && typeof data === 'object' && Array.isArray((data as { notifications?: unknown }).notifications) ? (data as { notifications: Record<string, unknown>[] }).notifications : []
  const items: SchoolItem[] = []
  for (const notice of list) {
    const when = iservWhen(notice.date ?? notice.publishAt, timeZone)
    if (!when || notice.id === undefined) continue
    const url = clean(notice.url)
    items.push({
      id: `iserv-notice-${clean(String(notice.id))}`,
      source: 'iserv',
      kind: 'notice',
      day: when.day,
      startMinutes: when.minutes,
      endMinutes: null,
      subject: orNull(clean(notice.groupTitle)),
      title: clip(stripTags(String(notice.title ?? '')) || 'Neu in IServ', 200),
      details: orNull(clip(stripTags(String(notice.message ?? notice.content ?? '')), 1000)),
      status: null,
      url: url ? new URL(url, origin).href : null,
      extra: { type: orNull(clean(notice.type)) },
    })
  }
  return items
}

// ---------------------------------------------------------------- Changes

export type StoredItem = SchoolItem & { deleted: boolean }

/** Which fetched items are new or changed, and which stored ones vanished from the fetched range. */
export function itemChanges(stored: StoredItem[], fetched: SchoolItem[], inScope: (item: SchoolItem) => boolean): { upserts: SchoolItem[]; removals: SchoolItem[] } {
  const byId = new Map(stored.map((item) => [item.id, item]))
  const seen = new Set<string>()
  const upserts: SchoolItem[] = []
  for (const item of fetched) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    const before = byId.get(item.id)
    if (!before || before.deleted || fingerprint(before) !== fingerprint(item)) upserts.push(item)
  }
  const removals = stored.filter((item) => !item.deleted && !seen.has(item.id) && inScope(item))
  return { upserts, removals }
}

function fingerprint(item: SchoolItem): string {
  const extra = Object.keys(item.extra ?? {})
    .sort()
    .map((key) => [key, item.extra[key] ?? null])
  return JSON.stringify([item.source, item.kind, item.day, item.startMinutes, item.endMinutes, item.subject, item.title, item.details, item.status, item.url, extra])
}
