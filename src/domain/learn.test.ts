import { describe, expect, it } from 'vitest'
import {
  buildPlan,
  checkAnswer,
  normalizeAnswer,
  pathState,
  predictedGrade,
  readiness,
  sessionDays,
  sessionStages,
  shuffled,
  suggestedSessions,
  tallyTopics,
  topicMastery,
  xpFor,
  type Question,
  type StudyProgress,
} from './learn.ts'

const base = { explanation: '', bloom: 'understand' as const, topic: 'Brüche' }

describe('planner', () => {
  it('suggests sessions by exam kind and days left', () => {
    expect(suggestedSessions('test', null)).toBe(3)
    expect(suggestedSessions('test', 0)).toBe(1)
    expect(suggestedSessions('test', 4)).toBe(4)
    expect(suggestedSessions('quiz', 30)).toBe(7)
    expect(suggestedSessions('big', 10)).toBe(6)
    expect(suggestedSessions('abitur', 2)).toBe(3)
    expect(suggestedSessions('abitur', 100)).toBe(21)
  })

  it('spreads sessions from today to the day before the exam', () => {
    expect(sessionDays('2026-12-14', '2026-12-18', 4)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'])
    expect(sessionDays('2026-12-14', '2026-12-24', 3)).toEqual(['2026-12-14', '2026-12-18', '2026-12-23'])
    expect(sessionDays('2026-12-14', '2026-12-15', 3)).toEqual(['2026-12-14', '2026-12-14', '2026-12-14'])
    expect(sessionDays('2026-12-14', null, 3)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16'])
  })

  it('splits stages 40 / 30 / 20 and ends with a dress rehearsal', () => {
    expect(sessionStages(1)).toEqual(['understand'])
    expect(sessionStages(3)).toEqual(['understand', 'apply', 'connect'])
    expect(sessionStages(4)).toEqual(['understand', 'apply', 'connect', 'rehearse'])
    expect(sessionStages(5)).toEqual(['understand', 'understand', 'apply', 'connect', 'rehearse'])
    expect(sessionStages(7)).toEqual(['understand', 'understand', 'understand', 'apply', 'apply', 'connect', 'rehearse'])
    for (let count = 4; count <= 21; count++) {
      const stages = sessionStages(count)
      expect(stages).toHaveLength(count)
      expect(stages.at(-1)).toBe('rehearse')
      expect(new Set(stages).size).toBe(4)
    }
  })

  it('builds sessions that each end with a boss round', () => {
    const plan = buildPlan({ examId: 'e', today: '2026-12-14', examDay: '2026-12-18', topics: ['A', 'B', 'C', 'D'], sessions: 4 })
    expect(plan.map((session) => session.stage)).toEqual(['understand', 'apply', 'connect', 'rehearse'])
    expect(plan[0].nodes.map((node) => node.type)).toEqual(['learn', 'learn', 'learn', 'flashcards', 'boss'])
    expect(plan[0].nodes[2].topics).toEqual(['C', 'D'])
    expect(plan[1].nodes.map((node) => node.type)).toEqual(['quiz', 'quiz', 'flashcards', 'boss'])
    expect(plan[2].nodes.map((node) => node.type)).toEqual(['quiz', 'explain', 'boss'])
    expect(plan[3].nodes.map((node) => node.type)).toEqual(['review', 'boss'])
    expect(plan[3].nodes[1].title).toBe('Generalprobe')
    expect(plan[1].nodes[0].id).toBe('e:1:0')
    expect(new Set(plan.flatMap((session) => session.nodes.map((node) => node.id))).size).toBe(14)
  })

  it('shares topics between sessions of the same stage', () => {
    const plan = buildPlan({ examId: 'e', today: '2026-12-14', examDay: null, topics: ['A', 'B', 'C', 'D'], sessions: 5 })
    expect(plan[0].nodes.filter((node) => node.type === 'learn').map((node) => node.topics)).toEqual([['A'], ['B']])
    expect(plan[1].nodes.filter((node) => node.type === 'learn').map((node) => node.topics)).toEqual([['C'], ['D']])
  })

  it('knows the current node', () => {
    const plan = buildPlan({ examId: 'e', today: '2026-12-14', examDay: null, topics: ['A'], sessions: 2 })
    const done = (id: string): [string, StudyProgress] => [id, { id, examId: 'e', done: true, best: 1, xp: 10, attempts: [], doneAt: null }]
    const state = pathState(plan, new Map([done('e:0:0'), done('e:0:1')]))
    expect(state.current?.node.id).toBe('e:0:2')
    expect(state.doneCount).toBe(2)
  })
})

describe('checking answers', () => {
  it('normalizes typed answers', () => {
    expect(normalizeAnswer('  Die  Fotosynthese. ')).toBe('die fotosynthese')
    expect(normalizeAnswer('3,5')).toBe('3.5')
  })

  it('checks every question type', () => {
    const mc: Question = { ...base, type: 'mc', stem: '?', options: ['a', 'b', 'c', 'd'], correctIndex: 2 }
    expect(checkAnswer(mc, { type: 'mc', index: 2 }).verdict).toBe('right')
    expect(checkAnswer(mc, { type: 'mc', index: 1 }).verdict).toBe('wrong')
    const tf: Question = { ...base, type: 'true_false', statement: 'x', correct: false }
    expect(checkAnswer(tf, { type: 'true_false', value: false }).score).toBe(1)
    const cloze: Question = { ...base, type: 'cloze', text: '{{1}} und {{2}}', answers: [['Mitochondrium', 'Mitochondrien'], ['0,5', '1/2']] }
    expect(checkAnswer(cloze, { type: 'cloze', gaps: ['mitochondrien', '0.5'] }).verdict).toBe('right')
    const typo = checkAnswer(cloze, { type: 'cloze', gaps: ['Mitochondrim', 'x'] })
    expect(typo).toEqual({ score: 0.5, verdict: 'partly', typo: true })
    expect(checkAnswer(cloze, { type: 'cloze', gaps: ['', '0,6'] }).verdict).toBe('wrong')
    const match: Question = { ...base, type: 'match', prompt: '', pairs: [{ left: 'a', right: '1' }, { left: 'b', right: '2' }] }
    expect(checkAnswer(match, { type: 'match', rights: ['1', '2'] }).verdict).toBe('right')
    expect(checkAnswer(match, { type: 'match', rights: ['2', '1'] }).verdict).toBe('wrong')
    const order: Question = { ...base, type: 'order', prompt: '', items: ['a', 'b', 'c'] }
    expect(checkAnswer(order, { type: 'order', items: ['a', 'b', 'c'] }).verdict).toBe('right')
    expect(checkAnswer(order, { type: 'order', items: ['a', 'c', 'b'] }).verdict).toBe('partly')
    const short: Question = { ...base, type: 'short', prompt: '', rubric: ['x'], sampleAnswer: 'x' }
    expect(checkAnswer(short, { type: 'short', text: 'y', score: 0.85 }).verdict).toBe('right')
  })
})

describe('mastery and grades', () => {
  it('weighs recent quiz results, card recall and the best boss round', () => {
    const now = new Date('2026-12-14T12:00:00Z')
    const attempt = (at: string, right: number, total: number) => ({ at, score: right / total, topics: { A: [right, total] as [number, number] }, wrong: [] })
    const progress = (attempts: ReturnType<typeof attempt>[]): StudyProgress => ({ id: 'x', examId: 'e', done: true, best: 1, xp: 0, attempts, doneAt: null })
    const mastery = topicMastery({
      topics: ['A', 'B'],
      progress: [
        { type: 'quiz', progress: progress([attempt('2026-12-14T11:00:00Z', 4, 4), attempt('2026-12-08T12:00:00Z', 0, 4)]) },
        { type: 'boss', progress: progress([attempt('2026-12-14T11:00:00Z', 3, 4)]) },
      ],
      cards: [
        { topic: 'A', recall: 0.9 },
        { topic: 'A', recall: 0.7 },
      ],
      now,
    })
    const a = mastery[0]
    expect(a.recall).toBeCloseTo(0.8)
    expect(a.boss).toBe(0.75)
    // Boss questions count as quiz questions too; six days old weighs a quarter of fresh.
    expect(a.quiz).toBeCloseTo(0.777, 2)
    expect(mastery[1].mastery).toBe(0)
    expect(readiness(mastery)).toBeCloseTo(a.mastery / 2)
  })

  it('predicts grades on both scales', () => {
    expect(predictedGrade(0.95, 'grade')).toBe(1)
    expect(predictedGrade(0.81, 'grade')).toBe(2)
    expect(predictedGrade(0.5, 'grade')).toBe(4)
    expect(predictedGrade(0.1, 'grade')).toBe(6)
    expect(predictedGrade(0.95, 'points')).toBe(15)
    expect(predictedGrade(0.62, 'points')).toBe(8)
    expect(predictedGrade(0.1, 'points')).toBe(0)
  })

  it('counts XP with a bonus for a strong quiz', () => {
    expect(xpFor('quiz', 0.9)).toBe(20)
    expect(xpFor('quiz', 0.8)).toBe(15)
    expect(xpFor('boss', 0.2)).toBe(30)
  })

  it('tallies topics per attempt', () => {
    const questions: Question[] = [
      { ...base, type: 'true_false', statement: 'a', correct: true, topic: 'A' },
      { ...base, type: 'true_false', statement: 'b', correct: true, topic: 'B' },
      { ...base, type: 'true_false', statement: 'c', correct: true, topic: 'A' },
    ]
    expect(tallyTopics(questions, [1, 0, 0.5])).toEqual({ A: [1.5, 2], B: [0, 1] })
  })

  it('shuffles the same way for the same seed', () => {
    expect(shuffled([1, 2, 3, 4, 5], 'q1')).toEqual(shuffled([1, 2, 3, 4, 5], 'q1'))
    expect(shuffled([1, 2, 3, 4, 5], 'q1').sort()).toEqual([1, 2, 3, 4, 5])
  })
})
