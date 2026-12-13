import { describe, expect, it } from 'vitest'
import {
  formFields,
  iservEvents,
  iservExercises,
  iservLoginProblem,
  iservNotices,
  itemChanges,
  parseIServAddress,
  parseUntisAddress,
  untisDay,
  untisExams,
  untisHomework,
  untisLessons,
  untisMinutes,
  type SchoolItem,
} from '../functions/_shared/school.ts'

describe('WebUntis', () => {
  it('reads server and school from the pasted login address', () => {
    expect(parseUntisAddress('https://nessa.webuntis.com/WebUntis/?school=gym-beispiel#/basic/login')).toEqual({
      server: 'nessa.webuntis.com',
      school: 'gym-beispiel',
    })
    expect(parseUntisAddress('https://nessa.webuntis.com/WebUntis/#/basic/login?school=Gym%20Bei')).toEqual({
      server: 'nessa.webuntis.com',
      school: 'Gym Bei',
    })
    expect(parseUntisAddress('Nessa.WebUntis.com', 'gym')).toEqual({ server: 'nessa.webuntis.com', school: 'gym' })
    expect(parseUntisAddress('nessa.webuntis.com')).toBeNull()
    expect(parseUntisAddress('kein server', 'gym')).toBeNull()
  })

  it('converts days and times', () => {
    expect(untisDay(20261214)).toBe('2026-12-14')
    expect(untisMinutes(745)).toBe(465)
    expect(untisMinutes(1330)).toBe(810)
    expect(untisMinutes(undefined)).toBeNull()
  })

  it('turns lessons into items, cancelled ones marked', () => {
    const [lesson, cancelled] = untisLessons([
      { id: 7, date: 20261214, startTime: 800, endTime: 845, su: [{ name: 'M', longname: 'Mathematik' }], te: [{ name: 'Mü' }], ro: [{ name: 'A12' }] },
      { id: 8, date: 20261214, startTime: 850, endTime: 935, su: [{ name: 'E' }], code: 'cancelled', substText: 'Entfall' },
    ])
    expect(lesson).toMatchObject({
      id: 'untis-lesson-7-20261214',
      kind: 'lesson',
      day: '2026-12-14',
      startMinutes: 480,
      endMinutes: 525,
      subject: 'M',
      title: 'Mathematik',
      status: null,
      extra: { room: 'A12', teacher: 'Mü' },
    })
    expect(cancelled).toMatchObject({ title: 'E', status: 'cancelled', details: 'Entfall' })
  })

  it('turns homework into items due on their due date', () => {
    const [homework] = untisHomework({
      homeworks: [{ id: 3, lessonId: 9, date: 20261210, dueDate: 20261215, text: '\nBuch S. 12, Nr. 3\nund Nr. 4', remark: '', completed: false }],
      lessons: [{ id: 9, subject: 'D' }],
    })
    expect(homework).toMatchObject({
      id: 'untis-hw-3',
      kind: 'homework',
      day: '2026-12-15',
      subject: 'D',
      title: 'Buch S. 12, Nr. 3',
      details: 'Buch S. 12, Nr. 3\nund Nr. 4',
      extra: { assigned: '2026-12-10' },
    })
    expect(untisHomework({ homeworks: [{ id: 4, lessonId: 1, date: 20261210, dueDate: 20261211 }] })[0].title).toBe('Hausaufgabe')
  })

  it('turns exams into items', () => {
    const [exam] = untisExams([{ id: 5, examType: 'Klassenarbeit', name: '', examDate: 20270120, startTime: 800, endTime: 935, subject: 'M', rooms: ['A12'], teachers: ['Mü'], text: 'Kapitel 3' }])
    expect(exam).toMatchObject({
      id: 'untis-exam-5',
      kind: 'exam',
      day: '2027-01-20',
      startMinutes: 480,
      title: 'Klassenarbeit M',
      details: 'Kapitel 3',
      extra: { type: 'Klassenarbeit', room: 'A12', teacher: 'Mü' },
    })
  })
})

describe('IServ', () => {
  it('reads the address', () => {
    expect(parseIServAddress('gym-beispiel.de')).toBe('https://gym-beispiel.de')
    expect(parseIServAddress('https://Gym-Beispiel.de/iserv/app/login?x=1')).toBe('https://gym-beispiel.de')
    expect(parseIServAddress('')).toBeNull()
    expect(parseIServAddress('kein host')).toBeNull()
  })

  it('reads the login form with its hidden fields', () => {
    const html = `<form method="post" action="/iserv/auth/login?_target_path=x&amp;y=1">
      <input type="text" name="_username" value="">
      <input type="password" name="_password">
      <input type="hidden" name="_csrf_token" value='abc&quot;1'>
      <input type="checkbox" name="_remember_me">
      <button type="submit">Anmelden</button></form>`
    const { action, fields } = formFields(html)
    expect(action).toBe('/iserv/auth/login?_target_path=x&y=1')
    expect(Object.fromEntries(fields)).toEqual({ _username: '', _password: '', _csrf_token: 'abc"1' })
  })

  it('recognises failed logins and two-factor pages', () => {
    expect(iservLoginProblem('<p>Anmeldung fehlgeschlagen!</p>', '/iserv/auth/login')).toBe('password')
    expect(iservLoginProblem('<p>Account existiert nicht!</p>', '/iserv/auth/login')).toBe('account')
    expect(iservLoginProblem('<form name="two_factor_login_form">', '/iserv/auth/login')).toBe('twoFactor')
    expect(iservLoginProblem('<h1>Hallo</h1>', '/iserv/')).toBeNull()
  })

  it('reads open exercises from the list page', () => {
    const html = `<table id="crud-table" class="table"><thead><tr><th>Aufgabe</th></tr></thead><tbody>
      <tr><td><a href="/iserv/exercise/show/123">Gedichtanalyse &amp; Entwurf</a></td><td>10.12.2026</td><td>17.12.2026 23:59</td><td>Deutsch</td></tr>
      <tr><td><a href="https://gym.de/iserv/exercise/show/124">Vokabeln</a></td><td>11.12.2026</td><td>18.12.2026</td><td></td></tr>
      <tr><td>Keine Aufgabe</td></tr>
    </tbody></table>`
    const items = iservExercises(html, 'https://gym.de')
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      id: 'iserv-task-123',
      kind: 'task',
      day: '2026-12-17',
      startMinutes: 23 * 60 + 59,
      title: 'Gedichtanalyse & Entwurf',
      url: 'https://gym.de/iserv/exercise/show/123',
      extra: { start: '2026-12-10', tags: 'Deutsch' },
    })
    expect(items[1]).toMatchObject({ id: 'iserv-task-124', day: '2026-12-18', startMinutes: null, extra: { tags: null } })
  })

  it('reads events in local time, all-day ones without a time', () => {
    const items = iservEvents(
      {
        events: [
          { uid: 'e1', title: 'Elternabend', start: '2026-12-15T18:00:00+01:00', end: '2026-12-15T20:00:00+01:00', calendar: 'Klasse 9b', location: 'Aula' },
          { uid: 'e2', title: 'Ferien', start: '2026-12-21', allDay: true },
          { uid: 'e3', title: 'Konferenz', start: { date: '2026-12-16 14:30:00.000000', timezone: 'Europe/Berlin' } },
          { title: 'kaputt', start: 'nie' },
        ],
      },
      'Europe/Berlin',
    )
    expect(items.map((item) => [item.title, item.day, item.startMinutes, item.endMinutes])).toEqual([
      ['Elternabend', '2026-12-15', 18 * 60, 20 * 60],
      ['Ferien', '2026-12-21', null, null],
      ['Konferenz', '2026-12-16', 14 * 60 + 30, null],
    ])
    expect(items[0].extra).toEqual({ calendar: 'Klasse 9b', location: 'Aula' })
  })

  it('reads notifications', () => {
    const [notice] = iservNotices(
      { data: { notifications: [{ id: 42, title: 'Neue Aufgabe', message: '<b>Mathe</b> bis Freitag', url: '/iserv/exercise/show/5', date: '2026-12-13T09:15:00+01:00', type: 'exercise', groupTitle: 'Aufgaben' }] } },
      'https://gym.de',
      'Europe/Berlin',
    )
    expect(notice).toMatchObject({
      id: 'iserv-notice-42',
      kind: 'notice',
      day: '2026-12-13',
      startMinutes: 9 * 60 + 15,
      title: 'Neue Aufgabe',
      details: 'Mathe bis Freitag',
      url: 'https://gym.de/iserv/exercise/show/5',
    })
  })
})

describe('changes', () => {
  const item = (id: string, day: string, title = 'x'): SchoolItem => ({
    id,
    source: 'untis',
    kind: 'lesson',
    day,
    startMinutes: 480,
    endMinutes: 525,
    subject: 'M',
    title,
    details: null,
    status: null,
    url: null,
    extra: { room: 'A12' },
  })

  it('upserts only new or changed items and removes vanished ones in range', () => {
    const stored = [
      { ...item('same', '2026-12-14'), deleted: false },
      { ...item('changed', '2026-12-14'), deleted: false },
      { ...item('gone', '2026-12-14'), deleted: false },
      { ...item('old', '2026-11-01'), deleted: false },
      { ...item('back', '2026-12-14'), deleted: true },
    ]
    const fetched = [item('same', '2026-12-14'), item('changed', '2026-12-14', 'neu'), item('new', '2026-12-15'), item('back', '2026-12-14')]
    const { upserts, removals } = itemChanges(stored, fetched, (candidate) => candidate.day >= '2026-12-13')
    expect(upserts.map((entry) => entry.id)).toEqual(['changed', 'new', 'back'])
    expect(removals.map((entry) => entry.id)).toEqual(['gone'])
  })
})

describe('stored passwords', () => {
  const keyText = btoa(String.fromCharCode(...new Uint8Array(32).map((_, index) => index)))

  it('decrypt only with the same key and row', async () => {
    const { importKey, encrypt, decrypt } = await import('../functions/_shared/crypto.ts')
    const key = await importKey(keyText)
    const sealed = await encrypt(key, 'geheim äöü', 'alice:untis')
    expect(sealed).toMatch(/^v1:/)
    expect(sealed).not.toContain('geheim')
    expect(await decrypt(key, sealed, 'alice:untis')).toBe('geheim äöü')
    await expect(decrypt(key, sealed, 'bob:untis')).rejects.toThrow()
    const other = await importKey(btoa(String.fromCharCode(...new Uint8Array(32).fill(7))))
    await expect(decrypt(other, sealed, 'alice:untis')).rejects.toThrow()
    await expect(importKey('kurz')).rejects.toThrow(/32 bytes/)
  })
})
