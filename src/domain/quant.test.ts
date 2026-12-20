import { describe, expect, it } from 'vitest'
import type { StudyProgress } from './learn.ts'
import { compareOutput, computeStats, explainError, quizCorrect, quantProgressId, QUANT_EXAM, reviewState, type QuantIndex } from './quant.ts'

const at = (day: string, time = '12:00') => new Date(`${day}T${time}:00+01:00`).toISOString()
const pass = (day: string) => ({ at: at(day), score: 1, topics: {}, wrong: [] })
const fail = (day: string) => ({ at: at(day), score: 0.4, topics: {}, wrong: [] })

function row(exerciseId: string, attempts: StudyProgress['attempts']): StudyProgress {
  const done = attempts.some((a) => a.score >= 1)
  return { id: quantProgressId(exerciseId), examId: QUANT_EXAM, done, best: done ? 1 : 0.4, xp: done ? 10 : 0, attempts, doneAt: done ? attempts[0].at : null }
}

const ex = (id: string) => ({ id, titel: id, typ: 'code' as const, schwierigkeit: 1, skills: [] })
const index: QuantIndex = {
  version: 1,
  tracks: [
    {
      id: 'P',
      titel: 'Python',
      bereich: 'Python',
      beschreibung: '',
      freigeschaltet: true,
      hinweis: '',
      module: [
        { id: 'p1', titel: 'p1', skills: [], voraussetzungen: [], lektion: true, uebungen: [ex('p1-01'), ex('p1-02'), ex('p1-03')] },
        { id: 'p2', titel: 'p2', skills: [], voraussetzungen: [], lektion: true, uebungen: [ex('p2-01')] },
        { id: 'p3', titel: 'p3', skills: [], voraussetzungen: [], lektion: false, uebungen: [] },
      ],
    },
    {
      id: 'I',
      titel: 'Interview',
      bereich: 'Interview',
      beschreibung: '',
      freigeschaltet: false,
      hinweis: 'ab Studium',
      module: [{ id: 'i1', titel: 'i1', skills: [], voraussetzungen: [], lektion: false, uebungen: [ex('i1-01')] }],
    },
  ],
}

describe('reviewState', () => {
  it('has no review before the first solve', () => {
    expect(reviewState([fail('2026-12-01')])).toEqual({ stage: 0, dueDay: null })
  })
  it('goes 3, 10, 30, 90 days and then stops', () => {
    expect(reviewState([pass('2026-12-01')])).toEqual({ stage: 1, dueDay: '2026-12-04' })
    // Solving again the same day or before the review is due does not count.
    expect(reviewState([pass('2026-12-01'), pass('2026-12-02')]).dueDay).toBe('2026-12-04')
    expect(reviewState([pass('2026-12-01'), pass('2026-12-04')])).toEqual({ stage: 2, dueDay: '2026-12-14' })
    const all = [pass('2026-01-01'), pass('2026-01-04'), pass('2026-01-14'), pass('2026-02-13'), pass('2026-05-14')]
    expect(reviewState(all)).toEqual({ stage: 5, dueDay: null })
  })
  it('counts a solve at 02:00 to the day before', () => {
    expect(reviewState([{ at: at('2026-12-02', '02:00'), score: 1, topics: {}, wrong: [] }]).dueDay).toBe('2026-12-04')
  })
})

describe('computeStats', () => {
  const now = new Date(at('2026-12-20', '18:00'))
  it('opens the first module and points at the first open exercise', () => {
    const s = computeStats(index, [], now)
    expect(s.moduleState.get('p1')).toBe('open')
    expect(s.moduleState.get('p2')).toBe('locked')
    expect(s.moduleState.get('p3')).toBe('soon')
    expect(s.moduleState.get('i1')).toBe('locked')
    expect(s.next?.exercise.id).toBe('p1-01')
  })
  it('unlocks the next module at 70 %', () => {
    const two = computeStats(index, [row('p1-01', [pass('2026-12-20')]), row('p1-02', [pass('2026-12-20')])], now)
    expect(two.moduleState.get('p2')).toBe('locked')
    const three = computeStats(index, [row('p1-01', [pass('2026-12-20')]), row('p1-02', [pass('2026-12-20')]), row('p1-03', [pass('2026-12-20')])], now)
    expect(three.moduleState.get('p1')).toBe('done')
    expect(three.moduleState.get('p2')).toBe('open')
    expect(three.next?.exercise.id).toBe('p2-01')
    expect(three.solvedToday).toBe(3)
  })
  it('lists due reviews and counts the streak', () => {
    const s = computeStats(
      index,
      [row('p1-01', [pass('2026-12-17')]), row('p1-02', [pass('2026-12-18')]), row('p1-03', [pass('2026-12-19')]), row('p2-01', [fail('2026-12-20')])],
      now,
    )
    expect(s.due.map((d) => d.exerciseId)).toEqual(['p1-01'])
    // No solve yet today: yesterday's streak still stands.
    expect(s.streak).toBe(3)
    expect(s.solvedToday).toBe(0)
  })
  it('ignores rows of other exams', () => {
    const other = { ...row('p1-01', [pass('2026-12-20')]), id: 'exam1:node', examId: 'exam1' }
    expect(computeStats(index, [other], now).solved.size).toBe(0)
  })
})

describe('compareOutput', () => {
  it('ignores trailing spaces and blank lines but nothing else', () => {
    expect(compareOutput('Hallo, Ada!\n', 'Hallo, Ada!   \r\n\n')).toBeNull()
    expect(compareOutput('Hallo, Ada!\n', 'Hallo,Ada!\n')).toEqual({ zeile: 1, erwartet: 'Hallo, Ada!', erhalten: 'Hallo,Ada!' })
    expect(compareOutput('1\n2\n', '1\n')).toEqual({ zeile: 2, erwartet: '2', erhalten: null })
  })
  it('accepts small float differences only when asked', () => {
    expect(compareOutput('0.3333333', '0.33333334', 'gleitkomma')).toBeNull()
    expect(compareOutput('0.3333333', '0.33333334')).not.toBeNull()
    expect(compareOutput('1.0 x', '1 y', 'gleitkomma')).not.toBeNull()
  })
  it('compares JSON like Python does', () => {
    expect(compareOutput('{"a": [1, 2.0]}', '{"a":[1,2]}', 'json')).toBeNull()
    expect(compareOutput('[1, 2]', '[2, 1]', 'json')).not.toBeNull()
  })
  it('keeps integers beyond 2**53 exact', () => {
    expect(compareOutput('99999999999999999999', '99999999999999999999', 'json')).toBeNull()
    // Equal as JavaScript numbers, different as Python ints.
    expect(compareOutput('99999999999999999999', '100000000000000000000', 'json')).not.toBeNull()
  })
})

describe('quizCorrect', () => {
  it('checks options, several options and typed numbers', () => {
    expect(quizCorrect({ frage: '', optionen: ['a', 'b'], richtig: 1 }, 1)).toBe(true)
    expect(quizCorrect({ frage: '', optionen: ['a', 'b', 'c'], richtig: [0, 2] }, [2, 0])).toBe(true)
    expect(quizCorrect({ frage: '', optionen: ['a', 'b', 'c'], richtig: [0, 2] }, [0])).toBe(false)
    expect(quizCorrect({ frage: '', richtig: 10 }, ' 10 ')).toBe(true)
    expect(quizCorrect({ frage: '', richtig: 0.5 }, '0,5')).toBe(true)
    expect(quizCorrect({ frage: '', richtig: 10 }, '')).toBe(false)
  })
})

describe('explainError', () => {
  it('explains common beginner errors in German', () => {
    expect(explainError('Traceback\nTypeError: can only concatenate str (not "int") to str')).toMatch(/String und Zahl/)
    expect(explainError('  File "main.py", line 1\n    print("x"\nSyntaxError: \'(\' was never closed')).toMatch(/Klammer/)
    expect(explainError('EOFError: EOF when reading a line')).toMatch(/mehr Zeilen/)
    expect(explainError('Something odd')).toBeNull()
  })
})
