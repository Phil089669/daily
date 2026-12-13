import { describe, expect, it } from 'vitest'
import { cleanGrade, cleanNodeContent, cleanQuestion, costUsd, monthKey } from '../functions/_shared/learn.ts'

const base = { explanation: 'Weil.', bloom: 'understand', topic: 'Brüche' }

describe('cleaning what the AI returns', () => {
  it('keeps valid questions and drops broken ones', () => {
    expect(cleanQuestion({ ...base, type: 'mc', stem: '1/2 + 1/4?', options: ['3/4', '2/6', '1/8', '1'], correctIndex: 0 }, ['Brüche'])).toMatchObject({
      type: 'mc',
      correctIndex: 0,
      topic: 'Brüche',
    })
    expect(cleanQuestion({ ...base, type: 'mc', stem: '?', options: ['a', 'a'], correctIndex: 0 })).toBeNull()
    expect(cleanQuestion({ ...base, type: 'mc', stem: '?', options: ['a', 'b'], correctIndex: 5 })).toBeNull()
    expect(cleanQuestion({ ...base, type: 'true_false', statement: 'x', correct: 'ja' })).toBeNull()
    expect(cleanQuestion({ ...base, type: 'essay', prompt: 'x' })).toBeNull()
    expect(cleanQuestion(null)).toBeNull()
  })

  it('needs enough questions for a quiz', () => {
    const question = { ...base, type: 'true_false', statement: 'x', correct: true }
    expect(cleanNodeContent('quiz', { title: 'Quiz', questions: [question, question] }, ['Brüche'])).toBeNull()
    const quiz = cleanNodeContent('quiz', { title: 'Quiz', questions: [question, { ...question, statement: 'y' }, { ...question, statement: 'z' }] }, ['Brüche'])
    expect(quiz && 'questions' in quiz ? quiz.questions : []).toHaveLength(3)
  })

  it('turns a 0–100 grade into a verdict', () => {
    expect(cleanGrade({ score: 85, feedback: 'Gut', missing: [] })).toEqual({ score: 0.85, verdict: 'right', feedback: 'Gut', missing: [] })
    expect(cleanGrade({ score: 50, feedback: '', missing: ['Einheit'] })?.verdict).toBe('partly')
    expect(cleanGrade({ score: 140, feedback: '', missing: [] })?.score).toBe(1)
    expect(cleanGrade({ score: 'viel' })).toBeNull()
  })
})

describe('cost', () => {
  it('prices Sonnet, Haiku and unknown models per million tokens', () => {
    expect(costUsd('claude-sonnet-5-5', { input_tokens: 1_000_000, output_tokens: 100_000 })).toBe(3)
    expect(costUsd('claude-haiku-5-5', { input_tokens: 2000, output_tokens: 1000, cache_read_input_tokens: 10_000 })).toBe(0.0008)
    expect(costUsd('claude-sonnet-5-5', { cache_creation_input_tokens: 4000 })).toBe(0.01)
    expect(costUsd('claude-opus-4-8', { output_tokens: 1000 })).toBe(0.025)
  })

  it('counts months in German time', () => {
    expect(monthKey('2026-12-31T23:30:00Z')).toBe('2027-01')
    expect(monthKey('2026-12-01T00:30:00Z')).toBe('2026-12')
  })
})
