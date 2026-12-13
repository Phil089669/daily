import { describe, expect, it } from 'vitest'
import { deadlineText, dueText, isDone, lessonDays, openTodos, parseSchoolStatus, upcomingExams, type SchoolItem, type SchoolMark } from './school.ts'

const item = (id: string, kind: SchoolItem['kind'], day: string, extra: Partial<SchoolItem> = {}): SchoolItem => ({
  id,
  source: 'untis',
  kind,
  day,
  startMinutes: null,
  endMinutes: null,
  subject: null,
  title: id,
  details: null,
  status: null,
  url: null,
  extra: {},
  ...extra,
})

const marks = (...list: SchoolMark[]) => new Map(list.map((mark) => [mark.id, mark]))

describe('school status', () => {
  it('reads the settings row and ignores junk', () => {
    expect(parseSchoolStatus(null)).toEqual({ untis: null, iserv: null })
    expect(parseSchoolStatus({ untis: { server: 'x.webuntis.com', school: 'gym', username: 'max', lastSyncAt: null, error: 'kaputt' }, iserv: 5 })).toEqual({
      untis: { server: 'x.webuntis.com', school: 'gym', username: 'max', connectedAt: '', lastSyncAt: null, error: 'kaputt' },
      iserv: null,
    })
  })
})

describe('school items', () => {
  const today = '2026-12-14'

  it('count a tick in Daily over what Untis says', () => {
    const completed = item('a', 'homework', today, { status: 'completed' })
    expect(isDone(completed, marks())).toBe(true)
    expect(isDone(completed, marks({ id: 'a', done: false, doneAt: null }))).toBe(false)
    expect(isDone(item('b', 'task', today), marks({ id: 'b', done: true, doneAt: '2026-12-14T10:00:00Z' }))).toBe(true)
  })

  it('list open homework and tasks from a week back, earliest first', () => {
    const items = [
      item('later', 'task', '2026-12-20'),
      item('old', 'homework', '2026-12-01'),
      item('late', 'homework', '2026-12-10'),
      item('done', 'homework', '2026-12-15'),
      item('exam', 'exam', '2026-12-15'),
    ]
    const open = openTodos(items, marks({ id: 'done', done: true, doneAt: null }), today)
    expect(open.map((entry) => entry.id)).toEqual(['late', 'later'])
  })

  it('find coming exams and school days', () => {
    const items = [item('past', 'exam', '2026-12-10'), item('soon', 'exam', '2026-12-16'), item('far', 'exam', '2027-03-01'), item('l1', 'lesson', '2026-12-15'), item('l2', 'lesson', '2026-12-15'), item('l0', 'lesson', '2026-12-11')]
    expect(upcomingExams(items, today, 30).map((entry) => entry.id)).toEqual(['soon'])
    expect(lessonDays(items, today)).toEqual(['2026-12-15'])
  })

  it('say when something is due', () => {
    expect(dueText('2026-12-14', today)).toBe('heute')
    expect(dueText('2026-12-15', today)).toBe('morgen')
    expect(dueText('2026-12-17', today)).toBe('in 3 Tagen')
    expect(dueText('2026-12-13', today)).toBe('gestern')
    expect(dueText('2026-12-10', today)).toMatch(/^seit Do/)
    expect(dueText('2026-12-28', today)).toMatch(/^Mo/)
    expect(deadlineText('2026-12-17', today)).toBe('bis Donnerstag')
    expect(deadlineText('2026-12-15', today)).toBe('bis morgen')
    expect(deadlineText('2026-12-13', today)).toBe('überfällig seit gestern')
    expect(deadlineText('2026-12-10', today)).toMatch(/^überfällig seit Do/)
  })
})
