// Edge function "school": connects WebUntis and IServ and copies timetable, homework, exams, tasks, events and
// notices into school_items. Called by the app with the user's session:
//   {action: 'connect', kind: 'untis', address, school?, username, password}
//   {action: 'connect', kind: 'iserv', address, username, password}
//   {action: 'disconnect', kind}
//   {action: 'sync', force?}
// Passwords are stored AES-GCM encrypted (SCHOOL_KEY secret) in school_accounts, which only this function can read.

import { decrypt, encrypt, importKey } from '../_shared/crypto.ts'
import {
  formFields,
  iservEvents,
  iservExercises,
  iservLoginProblem,
  iservNotices,
  itemChanges,
  localParts,
  parseIServAddress,
  parseUntisAddress,
  toUntisDay,
  untisExams,
  untisHomework,
  untisLessons,
  type SchoolAccountStatus,
  type SchoolItem,
  type SchoolSource,
  type SchoolStatus,
  type StoredItem,
  type UntisExam,
  type UntisHomeworkData,
  type UntisLesson,
} from '../_shared/school.ts'

const timeZone = 'Europe/Berlin'
const userAgent = 'Mozilla/5.0 (compatible; Daily-PWA)'
const requestTimeoutMs = 20_000
/** A sync that is not forced skips accounts fetched less than this long ago. */
const resyncAfterMs = 10 * 60_000
const forcedResyncAfterMs = 60_000

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || firstSecretKey()
const allowedOrigins = [/^https:\/\/phil089669\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/]

function firstSecretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
    return Object.values(keys)[0] ?? ''
  } catch {
    return ''
  }
}

/** A failure the user should read: wrong password, school not found and the like. */
class SchoolError extends Error {}

// ---------------------------------------------------------------- HTTP basics

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && allowedOrigins.some((pattern) => pattern.test(origin)) ? origin : 'https://phil089669.github.io'
  return {
    'access-control-allow-origin': allowed,
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  }
}

function reply(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })
}

function serviceHeaders(): Record<string, string> {
  const headers: Record<string, string> = { apikey: serviceKey }
  if (serviceKey.startsWith('eyJ')) headers.authorization = `Bearer ${serviceKey}`
  return headers
}

async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: { ...serviceHeaders(), 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) },
  })
  if (!response.ok) throw new Error(`Datenbank ${response.status}: ${await response.text()}`)
  return response
}

async function currentUser(request: Request): Promise<string | null> {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return null
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: serviceKey, authorization } })
  if (!response.ok) return null
  const user = (await response.json()) as { id?: string }
  return typeof user.id === 'string' ? user.id : null
}

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const timeout = () => AbortSignal.timeout(requestTimeoutMs)

// ---------------------------------------------------------------- Accounts

type AccountRow = {
  kind: SchoolSource
  server: string
  school: string
  username: string
  secret: string
  last_sync_at: string | null
  last_error: string | null
  created_at: string
}

async function readAccounts(userId: string): Promise<AccountRow[]> {
  const response = await rest(`school_accounts?user_id=eq.${userId}&select=kind,server,school,username,secret,last_sync_at,last_error,created_at`)
  return (await response.json()) as AccountRow[]
}

async function saveAccount(userId: string, row: Partial<AccountRow> & { kind: SchoolSource }): Promise<void> {
  await rest('school_accounts?on_conflict=user_id,kind', {
    method: 'POST',
    headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{ ...row, user_id: userId, updated_at: new Date().toISOString() }]),
  })
}

async function updateAccount(userId: string, kind: SchoolSource, patch: Partial<AccountRow>): Promise<void> {
  await rest(`school_accounts?user_id=eq.${userId}&kind=eq.${kind}`, {
    method: 'PATCH',
    headers: { prefer: 'return=minimal' },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  })
}

function statusOf(rows: AccountRow[]): SchoolStatus {
  const status: SchoolStatus = { untis: null, iserv: null }
  for (const row of rows) {
    const entry: SchoolAccountStatus = {
      server: row.server,
      school: row.school,
      username: row.username,
      connectedAt: row.created_at,
      lastSyncAt: row.last_sync_at,
      error: row.last_error,
    }
    status[row.kind] = entry
  }
  return status
}

/** The app reads the connection state from this settings row; it syncs to every device. */
async function publishStatus(userId: string): Promise<SchoolStatus> {
  const status = statusOf(await readAccounts(userId))
  await rest('settings?on_conflict=user_id,id', {
    method: 'POST',
    headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{ user_id: userId, id: 'schoolStatus', value: status, updated_at: new Date().toISOString(), deleted: false }]),
  })
  return status
}

// ---------------------------------------------------------------- Items

const columns = 'id,source,kind,day,start_minutes,end_minutes,subject,title,details,status,url,extra,deleted'

type ItemRow = {
  id: string
  source: SchoolSource
  kind: SchoolItem['kind']
  day: string
  start_minutes: number | null
  end_minutes: number | null
  subject: string | null
  title: string
  details: string | null
  status: string | null
  url: string | null
  extra: SchoolItem['extra']
  deleted: boolean
}

async function readItems(userId: string, source: SchoolSource, fromDay: string): Promise<StoredItem[]> {
  const items: StoredItem[] = []
  const page = 1000
  for (let start = 0; ; start += page) {
    const response = await rest(`school_items?user_id=eq.${userId}&source=eq.${source}&day=gte.${fromDay}&select=${columns}&order=id`, {
      headers: { range: `${start}-${start + page - 1}` },
    })
    const rows = (await response.json()) as ItemRow[]
    for (const row of rows) {
      items.push({
        id: row.id,
        source: row.source,
        kind: row.kind,
        day: row.day,
        startMinutes: row.start_minutes,
        endMinutes: row.end_minutes,
        subject: row.subject,
        title: row.title,
        details: row.details,
        status: row.status,
        url: row.url,
        extra: row.extra ?? {},
        deleted: row.deleted,
      })
    }
    if (rows.length < page) return items
  }
}

async function writeItems(userId: string, items: SchoolItem[], deleted: boolean): Promise<void> {
  const updatedAt = new Date().toISOString()
  for (let start = 0; start < items.length; start += 500) {
    const rows = items.slice(start, start + 500).map((item) => ({
      user_id: userId,
      id: item.id,
      source: item.source,
      kind: item.kind,
      day: item.day,
      start_minutes: item.startMinutes,
      end_minutes: item.endMinutes,
      subject: item.subject,
      title: item.title,
      details: item.details,
      status: item.status,
      url: item.url,
      extra: item.extra,
      updated_at: updatedAt,
      deleted,
    }))
    await rest('school_items?on_conflict=user_id,id', {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    })
  }
}

/** One part of a fetch, e.g. the Untis homework. `covers` says which stored items it would have returned. */
type Part = { items: SchoolItem[]; covers: (item: SchoolItem) => boolean }
type Fetched = { parts: Part[]; warnings: string[] }

async function applyFetched(userId: string, source: SchoolSource, fetched: Fetched, today: string): Promise<void> {
  const cutoff = addDays(today, -40)
  const stored = await readItems(userId, source, cutoff)
  const items = fetched.parts.flatMap((part) => part.items).filter((item) => item.day >= cutoff)
  const covered = (item: SchoolItem) => fetched.parts.some((part) => part.covers(item))
  const { upserts, removals } = itemChanges(stored, items, covered)
  await writeItems(userId, upserts, false)
  await writeItems(userId, removals, true)
}

async function removeSource(userId: string, source: SchoolSource): Promise<void> {
  const stored = await readItems(userId, source, '1970-01-01')
  await writeItems(userId, stored.filter((item) => !item.deleted), true)
}

async function attempt<T>(label: string, warnings: string[], run: () => Promise<T>): Promise<T | null> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof SchoolError) throw error
    warnings.push(`${label}: ${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

// ---------------------------------------------------------------- WebUntis

type UntisSession = {
  base: string
  school: string
  /** Session cookie for JSON-RPC, plus every cookie the login set (load balancers pin the session to one server). */
  cookie: string
  /** The same with the school cookie written the way browsers send it. */
  browserCookie: string
  personId: number
  personType: number
  klasseId: number
}

const untisErrors: Record<number, string> = {
  [-8504]: 'Untis: Benutzername oder Passwort falsch.',
  [-8500]: 'Untis: Diese Schule gibt es auf dem Server nicht. Prüfe die Adresse.',
  [-8509]: 'Untis: Dein Konto darf das nicht abrufen.',
  [-8998]: 'Untis: Zu viele Anmeldeversuche. Warte ein paar Minuten.',
}

async function untisCall<T>(base: string, school: string, method: string, params: unknown, cookie?: string): Promise<{ result: T; cookies: string[] }> {
  let response: Response
  try {
    response = await fetch(`${base}/jsonrpc.do?school=${encodeURIComponent(school)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': userAgent, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ id: 'daily', method, params, jsonrpc: '2.0' }),
      signal: timeout(),
    })
  } catch {
    throw new SchoolError('Untis: Server nicht erreichbar. Prüfe die Adresse.')
  }
  const cookies = response.headers.getSetCookie().map((line) => line.split(';')[0].trim())
  const text = await response.text()
  let body: { result?: T; error?: { code?: number; message?: string } }
  try {
    body = JSON.parse(text)
  } catch {
    throw new SchoolError(`Untis: Unerwartete Antwort (${response.status}). Prüfe die Adresse.`)
  }
  if (body.error) {
    const known = untisErrors[body.error.code ?? 0]
    if (known && method === 'authenticate') throw new SchoolError(known)
    throw new Error(known ?? `${body.error.message ?? 'Fehler'} (${body.error.code ?? '?'})`)
  }
  return { result: body.result as T, cookies }
}

async function untisRpc<T>(base: string, school: string, method: string, params: unknown, cookie?: string): Promise<T> {
  return (await untisCall<T>(base, school, method, params, cookie)).result
}

async function untisLogin(server: string, school: string, username: string, password: string): Promise<UntisSession> {
  const base = `https://${server}/WebUntis`
  const { result, cookies } = await untisCall<{ sessionId?: string; personId?: number; personType?: number; klasseId?: number }>(
    base,
    school,
    'authenticate',
    { user: username, password, client: 'Daily' },
  )
  if (!result?.sessionId) throw new SchoolError('Untis: Anmeldung fehlgeschlagen.')
  const others = cookies.filter((pair) => !/^(JSESSIONID|schoolname)=/i.test(pair))
  const join = (schoolCookie: string) => [`JSESSIONID=${result.sessionId}`, `schoolname=${schoolCookie}`, ...others].join('; ')
  return {
    base,
    school,
    cookie: join(encodeURIComponent(`_${btoa(school)}`)),
    browserCookie: join(`"_${btoa(school)}"`),
    personId: result.personId ?? 0,
    personType: result.personType ?? 5,
    klasseId: result.klasseId ?? -1,
  }
}

/**
 * The web API behind the Untis pages. Servers differ in what they want: the session cookie alone, the school
 * cookie as browsers write it, or a bearer token on top. Tries those in turn and reports what the last one said.
 */
async function untisRest<T>(session: UntisSession, path: string): Promise<T> {
  let last = ''
  for (const cookie of [session.cookie, session.browserCookie]) {
    const headers: Record<string, string> = {
      cookie,
      'user-agent': userAgent,
      accept: 'application/json, text/plain, */*',
      referer: `${session.base}/?school=${encodeURIComponent(session.school)}`,
    }
    let response = await fetch(`${session.base}${path}`, { headers, signal: timeout() })
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel()
      const token = await fetch(`${session.base}/api/token/new`, { headers, signal: timeout() })
      const jwt = token.ok ? (await token.text()).trim() : ''
      if (jwt) response = await fetch(`${session.base}${path}`, { headers: { ...headers, authorization: `Bearer ${jwt}` }, signal: timeout() })
      else last = `Token ${token.status}`
    }
    if (response.ok) {
      const text = await response.text()
      try {
        return JSON.parse(text) as T
      } catch {
        last = `keine Daten (${response.status})`
        continue
      }
    }
    const body = (await response.text().catch(() => '')).replace(/\s+/g, ' ').trim()
    last = `Antwort ${response.status}${body ? `: ${body.slice(0, 120)}` : ''}`
  }
  throw new Error(last)
}

/** Exams through JSON-RPC, for servers whose web API refuses students. Subjects come as ids there. */
async function untisRpcExams(session: UntisSession, from: string, to: string): Promise<UntisExam[]> {
  const call = <T>(method: string, params: unknown) => untisRpc<T>(session.base, session.school, method, params, session.cookie)
  const types = await call<{ id: number; name?: string; longName?: string }[]>('getExamTypes', {})
  const subjects = new Map((await call<{ id: number; name?: string; longName?: string }[]>('getSubjects', {}).catch(() => [])).map((subject) => [subject.id, subject]))
  const exams: UntisExam[] = []
  for (const type of types) {
    const list = await call<{ id: number; subject?: number; date: number; startTime?: number; endTime?: number; name?: string; text?: string }[]>('getExams', {
      examTypeId: type.id,
      startDate: toUntisDay(from),
      endDate: toUntisDay(to),
    })
    for (const exam of list) {
      const subject = exam.subject !== undefined ? subjects.get(exam.subject) : undefined
      exams.push({
        id: exam.id,
        examType: type.longName || type.name,
        name: exam.name,
        examDate: exam.date,
        startTime: exam.startTime,
        endTime: exam.endTime,
        subject: subject?.name,
        text: exam.text,
      })
    }
  }
  return exams
}

async function fetchUntis(server: string, school: string, username: string, password: string, today: string): Promise<Fetched> {
  const session = await untisLogin(server, school, username, password)
  const warnings: string[] = []
  const parts: Part[] = []
  try {
    const lessonsFrom = addDays(today, -7)
    const lessonsTo = addDays(today, 14)
    const lessons = await attempt('Stundenplan', warnings, () =>
      untisRpc<UntisLesson[]>(
        session.base,
        session.school,
        'getTimetable',
        {
          options: {
            id: Date.now(),
            element: { id: session.personId, type: session.personType },
            startDate: toUntisDay(lessonsFrom),
            endDate: toUntisDay(lessonsTo),
            showLsText: true,
            showStudentgroup: true,
            showLsNumber: true,
            showSubstText: true,
            showInfo: true,
            showBooking: true,
            klasseFields: ['id', 'name', 'longname', 'externalkey'],
            roomFields: ['id', 'name', 'longname', 'externalkey'],
            subjectFields: ['id', 'name', 'longname', 'externalkey'],
            teacherFields: ['id', 'name', 'longname', 'externalkey'],
          },
        },
        session.cookie,
      ),
    )
    if (lessons) {
      parts.push({ items: untisLessons(lessons), covers: (item) => item.kind === 'lesson' && item.day >= lessonsFrom && item.day <= lessonsTo })
    }

    const homeworkFrom = addDays(today, -30)
    const homeworkTo = addDays(today, 30)
    const homework = await attempt('Hausaufgaben', warnings, () =>
      untisRest<{ data?: UntisHomeworkData }>(session, `/api/homeworks/lessons?startDate=${toUntisDay(homeworkFrom)}&endDate=${toUntisDay(homeworkTo)}`),
    )
    if (homework?.data) {
      const inRange = (day: unknown) => typeof day === 'string' && day >= homeworkFrom && day <= homeworkTo
      parts.push({
        items: untisHomework(homework.data),
        covers: (item) => item.kind === 'homework' && inRange(item.extra.assigned) && inRange(item.day),
      })
    }

    const examsFrom = addDays(today, -7)
    const examsTo = addDays(today, 180)
    const exams = await attempt('Prüfungen', warnings, async () => {
      try {
        const answer = await untisRest<{ data?: { exams?: UntisExam[] } }>(
          session,
          `/api/exams?startDate=${toUntisDay(examsFrom)}&endDate=${toUntisDay(examsTo)}&klasseId=${session.klasseId}&withGrades=false`,
        )
        return answer.data?.exams ?? []
      } catch (error) {
        // Second way; if that fails too, the first error is the more telling one.
        return await untisRpcExams(session, examsFrom, examsTo).catch(() => Promise.reject(error))
      }
    })
    if (exams) {
      parts.push({ items: untisExams(exams), covers: (item) => item.kind === 'exam' && item.day >= examsFrom && item.day <= examsTo })
    }
  } finally {
    await untisRpc(session.base, session.school, 'logout', {}, session.cookie).catch(() => undefined)
  }
  if (parts.length === 0) throw new SchoolError(`Untis: Angemeldet, aber nichts abrufbar. ${warnings.join(' · ')}`)
  return { parts, warnings }
}

// ---------------------------------------------------------------- IServ

class CookieJar {
  private readonly cookies = new Map<string, string>()

  take(response: Response) {
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(';')[0]
      const split = pair.indexOf('=')
      if (split < 1) continue
      const name = pair.slice(0, split).trim()
      const value = pair.slice(split + 1).trim()
      if (value === '' || value === 'deleted' || /max-age=0/i.test(line)) this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
  }

  header(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
  }
}

type Page = { url: URL; status: number; body: string }

/** "iserv.schule.de" and "schule.de" belong to the same school; "schuldock.hamburg.de" does not. */
function sameSite(a: URL, b: URL): boolean {
  const site = (host: string) => host.split('.').slice(-2).join('.')
  return a.protocol === 'https:' && b.protocol === 'https:' && site(a.hostname) === site(b.hostname)
}

/** Fetches a page and follows redirects (also meta refresh) by hand, so the cookies of every step are kept. */
async function browse(jar: CookieJar, origin: string, address: string, init?: { method: string; body: URLSearchParams }): Promise<Page> {
  let url = new URL(address, origin)
  let request = init
  for (let hop = 0; hop < 15; hop++) {
    if (!sameSite(url, new URL(origin))) {
      throw new SchoolError(`IServ: Die Anmeldung leitet auf ${url.hostname} um. Diese Art der Anmeldung unterstützt Daily noch nicht.`)
    }
    let response: Response
    try {
      response = await fetch(url, {
        method: request?.method ?? 'GET',
        body: request?.body,
        redirect: 'manual',
        headers: {
          'user-agent': userAgent,
          accept: 'text/html,application/json',
          cookie: jar.header(),
          ...(request ? { 'content-type': 'application/x-www-form-urlencoded', origin: url.origin, referer: url.href } : {}),
        },
        signal: timeout(),
      })
    } catch {
      throw new SchoolError('IServ: Server nicht erreichbar. Prüfe die Adresse.')
    }
    jar.take(response)
    const location = response.headers.get('location')
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel()
      url = new URL(location, url)
      request = undefined
      continue
    }
    const body = await response.text()
    const refresh = body.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["']?\s*\d+\s*;\s*url=([^"'>\s]+)/i)
    if (refresh) {
      url = new URL(refresh[1].replaceAll('&amp;', '&'), url)
      request = undefined
      continue
    }
    return { url, status: response.status, body }
  }
  throw new SchoolError('IServ: Zu viele Weiterleitungen bei der Anmeldung.')
}

const loginProblems = {
  password: 'IServ: Benutzername oder Passwort falsch.',
  account: 'IServ: Diesen Account gibt es nicht.',
  twoFactor: 'IServ verlangt eine Zwei-Faktor-Anmeldung. Die unterstützt Daily noch nicht.',
}

async function iservLogin(origin: string, username: string, password: string): Promise<{ jar: CookieJar; origin: string }> {
  const jar = new CookieJar()
  const start = await browse(jar, origin, '/iserv/')
  const form = formFields(start.body)
  if (!form.fields.has('_password') && !/name=["']_password["']/.test(start.body)) {
    throw new SchoolError('IServ: Keine Anmeldeseite gefunden. Prüfe die Adresse.')
  }
  form.fields.set('_username', username)
  form.fields.set('_password', password)
  const done = await browse(jar, origin, form.action ?? start.url.href, { method: 'POST', body: form.fields })
  const problem = iservLoginProblem(done.body, done.url.pathname)
  if (problem) throw new SchoolError(loginProblems[problem])
  if (/name=["']_password["']/.test(done.body)) throw new SchoolError(loginProblems.password)
  return { jar, origin: done.url.origin }
}

async function iservJson(jar: CookieJar, origin: string, path: string): Promise<unknown> {
  const page = await browse(jar, origin, path)
  if (page.status >= 400) throw new Error(`Antwort ${page.status}`)
  try {
    return JSON.parse(page.body)
  } catch {
    throw new Error('keine Daten (abgemeldet?)')
  }
}

async function fetchIServ(address: string, username: string, password: string, today: string): Promise<Fetched> {
  const { jar, origin } = await iservLogin(address, username, password)
  const warnings: string[] = []
  const parts: Part[] = []

  const exercises = await attempt('Aufgaben', warnings, async () => {
    const page = await browse(jar, origin, '/iserv/exercise')
    if (page.status >= 400) throw new Error(`Antwort ${page.status}`)
    if (/name=["']_password["']/.test(page.body)) throw new Error('abgemeldet')
    return iservExercises(page.body, origin)
  })
  if (exercises) parts.push({ items: exercises, covers: (item) => item.kind === 'task' && item.day >= today })

  const events = await attempt('Termine', warnings, async () => iservEvents(await iservJson(jar, origin, '/iserv/calendar/api/upcoming'), timeZone))
  if (events) {
    const last = events.reduce((max, item) => (item.day > max ? item.day : max), addDays(today, 7))
    parts.push({ items: events, covers: (item) => item.kind === 'event' && item.day >= today && item.day <= last })
  }

  const notices = await attempt('Benachrichtigungen', warnings, async () =>
    iservNotices(await iservJson(jar, origin, '/iserv/user/api/notifications'), origin, timeZone),
  )
  if (notices) parts.push({ items: notices, covers: () => false })

  if (parts.length === 0) throw new SchoolError(`IServ: Angemeldet, aber nichts abrufbar. ${warnings.join(' · ')}`)
  return { parts, warnings }
}

// ---------------------------------------------------------------- Actions

type ConnectRequest = { action: 'connect'; kind: SchoolSource; address?: string; school?: string; username?: string; password?: string }

function fetchFor(kind: SchoolSource, server: string, school: string, username: string, password: string, today: string): Promise<Fetched> {
  return kind === 'untis' ? fetchUntis(server, school, username, password, today) : fetchIServ(`https://${server}`, username, password, today)
}

function summary(fetched: Fetched): string | null {
  return fetched.warnings.length > 0 ? `Teilweise abgerufen. ${fetched.warnings.join(' · ')}`.slice(0, 500) : null
}

async function connect(userId: string, request: ConnectRequest, key: CryptoKey, today: string): Promise<void> {
  const typed = (request.username ?? '').trim()
  // IServ account names never contain "@"; people often type their school mail address instead.
  const username = request.kind === 'iserv' ? typed.replace(/@.*$/, '') : typed
  const password = request.password ?? ''
  if (username === '' || username.length > 200) throw new SchoolError('Bitte einen Benutzernamen eingeben.')
  if (password === '' || password.length > 500) throw new SchoolError('Bitte ein Passwort eingeben.')
  let server: string
  let school = ''
  if (request.kind === 'untis') {
    const address = parseUntisAddress(request.address ?? '', request.school ?? '')
    if (!address) throw new SchoolError('Untis: Bitte die Adresse der Untis-Anmeldeseite einfügen (mit ?school=…) oder Server und Schule angeben.')
    server = address.server
    school = address.school
  } else if (request.kind === 'iserv') {
    const origin = parseIServAddress(request.address ?? '')
    if (!origin) throw new SchoolError('IServ: Bitte die Adresse deines IServ eingeben, z. B. meine-schule.de.')
    server = new URL(origin).hostname
  } else {
    throw new SchoolError('Unbekanntes System.')
  }

  // Log in and fetch first: only working logins are stored.
  const fetched = await fetchFor(request.kind, server, school, username, password, today)
  const previous = (await readAccounts(userId)).find((row) => row.kind === request.kind)
  if (previous && (previous.server !== server || previous.school !== school || previous.username !== username)) {
    await removeSource(userId, request.kind)
  }
  await saveAccount(userId, {
    kind: request.kind,
    server,
    school,
    username,
    secret: await encrypt(key, password, `${userId}:${request.kind}`),
    last_sync_at: new Date().toISOString(),
    last_error: summary(fetched),
    ...(previous ? {} : { created_at: new Date().toISOString() }),
  })
  await applyFetched(userId, request.kind, fetched, today)
}

async function sync(userId: string, force: boolean, key: CryptoKey, today: string): Promise<void> {
  const accounts = await readAccounts(userId)
  for (const account of accounts) {
    const age = account.last_sync_at ? Date.now() - new Date(account.last_sync_at).getTime() : Infinity
    if (age < (force ? forcedResyncAfterMs : resyncAfterMs)) continue
    try {
      const password = await decrypt(key, account.secret, `${userId}:${account.kind}`)
      const fetched = await fetchFor(account.kind, account.server, account.school, account.username, password, today)
      await applyFetched(userId, account.kind, fetched, today)
      await updateAccount(userId, account.kind, { last_sync_at: new Date().toISOString(), last_error: summary(fetched) })
    } catch (error) {
      const message = error instanceof SchoolError ? error.message : `Abgleich fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`
      await updateAccount(userId, account.kind, { last_sync_at: new Date().toISOString(), last_error: message.slice(0, 500) })
    }
  }
}

async function disconnect(userId: string, kind: SchoolSource): Promise<void> {
  await rest(`school_accounts?user_id=eq.${userId}&kind=eq.${kind}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } })
  await removeSource(userId, kind)
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request.headers.get('origin'))
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (request.method !== 'POST') return reply({ error: 'Nur POST.' }, 405, cors)
  if (!supabaseUrl || !serviceKey) return reply({ error: 'Funktion nicht eingerichtet.' }, 500, cors)

  const userId = await currentUser(request)
  if (!userId) return reply({ error: 'Nicht angemeldet.' }, 401, cors)

  const body = (await request.json().catch(() => null)) as { action?: string; kind?: string; force?: boolean } | null
  const keyText = Deno.env.get('SCHOOL_KEY')
  if (!keyText) return reply({ error: 'SCHOOL_KEY fehlt in den Secrets der Funktion.' }, 500, cors)
  const key = await importKey(keyText)
  const today = localParts(new Date().toISOString(), timeZone)?.day ?? new Date().toISOString().slice(0, 10)

  try {
    if (body?.action === 'connect' && (body.kind === 'untis' || body.kind === 'iserv')) {
      await connect(userId, body as ConnectRequest, key, today)
    } else if (body?.action === 'disconnect' && (body.kind === 'untis' || body.kind === 'iserv')) {
      await disconnect(userId, body.kind)
    } else if (body?.action === 'sync') {
      await sync(userId, body.force === true, key, today)
    } else {
      return reply({ error: 'Unbekannte Aktion.' }, 400, cors)
    }
    return reply({ ok: true, status: await publishStatus(userId) }, 200, cors)
  } catch (error) {
    if (error instanceof SchoolError) return reply({ ok: false, error: error.message }, 200, cors)
    console.error(error)
    return reply({ ok: false, error: 'Interner Fehler. Später noch einmal versuchen.' }, 200, cors)
  }
})
