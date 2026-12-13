import type {
  BuiltNodeType,
  ExamKind,
  NodeContent,
  NodeType,
  Question,
  Stage,
} from '../../supabase/functions/_shared/learn.ts'
import { addDays, daysBetween, type DayKey } from './day.ts'

export type {
  BuiltNodeType,
  ClozeQuestion,
  ExamKind,
  ExamMeta,
  GradeResult,
  NodeSpec,
  ExplainContent,
  Flashcard,
  FlashcardsContent,
  LearnCard,
  LearnContent,
  MatchQuestion,
  McQuestion,
  NodeContent,
  NodeType,
  OrderQuestion,
  PackTopic,
  Question,
  QuizContent,
  ShortQuestion,
  Stage,
  TrueFalseQuestion,
} from '../../supabase/functions/_shared/learn.ts'
export { examKindLabel } from '../../supabase/functions/_shared/learn.ts'

export type GradeScale = 'grade' | 'points'
export type TopicSource = 'user' | 'material' | 'ai'
export type ExamTopic = { title: string; source: TopicSource }
export type PlanNode = { id: string; type: NodeType; title: string; topics: string[]; hard?: boolean }
export type PlanSession = { index: number; day: DayKey; stage: Stage; nodes: PlanNode[] }

export type Exam = {
  id: string
  subject: string
  title: string
  examDay: DayKey | null
  kind: ExamKind
  scale: GradeScale
  goal: number | null
  topics: ExamTopic[]
  plan: PlanSession[]
  schoolItemId: string | null
  /** Onboarding step to come back to while the exam is a draft. */
  step: number
  status: 'draft' | 'active' | 'archived'
  createdAt: string
}

/** Written by the learn edge function. */
export type StudyPack = { id: string; notes: string; summary: string; topics: { title: string; summary: string }[]; sources: { name: string; kind: string }[] }
export type StudyNode = { id: string; examId: string; type: NodeType; title: string; content: NodeContent | Record<string, never> }

export type TopicTally = Record<string, [right: number, total: number]>
export type Attempt = { at: string; score: number; topics: TopicTally; wrong: number[] }
export type StudyProgress = { id: string; examId: string; done: boolean; best: number; xp: number; attempts: Attempt[]; doneAt: string | null }

/** FSRS memory of one flashcard (see fsrs.ts). */
export type CardMemory = {
  stability: number
  stabilityFast: number
  difficulty: number
  state: number
  scheduleStatus: string
  reps: number
  lapses: number
  scheduledDays: number
  learningStep: number
}
export type CardState = { id: string; examId: string; topic: string; dueAt: string; reviewedAt: string | null; memory: CardMemory }

// ---------------------------------------------------------------- Labels and colours

export const examKinds: { kind: ExamKind; label: string; detail: string }[] = [
  { kind: 'quiz', label: 'Kurztest', detail: 'Kurze Abfrage, ein Thema' },
  { kind: 'test', label: 'Klassenarbeit / Klausur', detail: 'Eine Unterrichtseinheit' },
  { kind: 'big', label: 'Große Prüfung', detail: 'Viele Themen, z. B. Halbjahr' },
  { kind: 'abitur', label: 'Abitur', detail: 'Prüfungsfach im Abi' },
  { kind: 'oral', label: 'Mündlich', detail: 'Abfrage, Referat, mündliche Prüfung' },
]

export const stageTitle: Record<Stage, string> = {
  understand: 'Grundlagen verstehen',
  apply: 'Anwenden und üben',
  connect: 'Wissen verknüpfen',
  rehearse: 'Generalprobe',
}

export const nodeTypeLabel: Record<NodeType, string> = {
  learn: 'Lektion',
  flashcards: 'Karteikarten',
  quiz: 'Quiz',
  explain: 'Erklär es',
  review: 'Wiederholen',
  boss: 'Boss-Runde',
  mock: 'Probeklausur',
}

export const nodeMinutes: Record<NodeType, number> = { learn: 4, flashcards: 4, quiz: 5, explain: 3, review: 4, boss: 8, mock: 30 }

/** Glass tile gradients (see .glass-tile in index.css): muted, so white text reads in light and dark mode. */
export const tiles = {
  violet: ['#7d6dff', '#3a2e9e'],
  sage: ['#6f9a86', '#24403a'],
  rust: ['#c48a74', '#5a3027'],
  slate: ['#6c8199', '#2c3949'],
  olive: ['#9aa25e', '#3b4320'],
  ocean: ['#4f8fd6', '#1f3c6e'],
  plum: ['#b07ab8', '#4a2752'],
} as const
export type TileName = keyof typeof tiles

export const tileBackground = (name: TileName) => `linear-gradient(150deg, ${tiles[name][0]}, ${tiles[name][1]})`
/** The light end of a tile, for icons and rings. */
export const tileColor = (name: TileName) => tiles[name][0]

/** Each session of the path takes the next tile. */
export const sessionTiles: TileName[] = ['violet', 'sage', 'rust', 'slate', 'olive']
export const sessionTile = (index: number): TileName => sessionTiles[index % sessionTiles.length]

const subjectTiles: [RegExp, TileName][] = [
  [/mathe/i, 'ocean'],
  [/deutsch/i, 'rust'],
  [/englisch|english|franz|latein|spanisch|italien|russisch/i, 'plum'],
  [/bio/i, 'sage'],
  [/chemie|physik|technik|nwt|informatik/i, 'slate'],
  [/geschicht|geo|erdkunde|politik|gemeinschaft|sozial|gk|wirtschaft/i, 'olive'],
]

export function subjectTile(subject: string): TileName {
  return subjectTiles.find(([pattern]) => pattern.test(subject))?.[1] ?? 'violet'
}

export const commonSubjects = [
  'Mathe',
  'Deutsch',
  'Englisch',
  'Biologie',
  'Chemie',
  'Physik',
  'Geschichte',
  'Geographie',
  'Politik',
  'Wirtschaft',
  'Französisch',
  'Latein',
  'Spanisch',
  'Informatik',
  'Religion',
  'Ethik',
  'Musik',
  'Kunst',
]

// ---------------------------------------------------------------- Grades

export function goalText(goal: number | null, scale: GradeScale): string {
  if (goal === null) return '–'
  if (scale === 'points') return `${goal} ${goal === 1 ? 'Punkt' : 'Punkte'}`
  return `Note ${String(goal).replace('.', ',')}`
}

/** The grade a readiness (0 to 1) would get, on the 1–6 scale or in points. */
export function predictedGrade(readiness: number, scale: GradeScale): number {
  const percent = readiness * 100
  if (scale === 'grade') {
    const steps: [number, number][] = [
      [92, 1],
      [81, 2],
      [67, 3],
      [50, 4],
      [30, 5],
    ]
    return steps.find(([min]) => percent >= min)?.[1] ?? 6
  }
  const points: [number, number][] = [
    [95, 15],
    [90, 14],
    [85, 13],
    [80, 12],
    [75, 11],
    [70, 10],
    [65, 9],
    [60, 8],
    [55, 7],
    [50, 6],
    [45, 5],
    [40, 4],
    [33, 3],
    [27, 2],
    [20, 1],
  ]
  return points.find(([min]) => percent >= min)?.[1] ?? 0
}

// ---------------------------------------------------------------- Planner

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** How many sessions fit before the exam. Without a date: three. */
export function suggestedSessions(kind: ExamKind, daysLeft: number | null): number {
  if (daysLeft === null) return 3
  if (kind === 'big' || kind === 'abitur') return clamp(Math.round(daysLeft * 0.6), 3, 21)
  return clamp(daysLeft, 1, 7)
}

/** One day per session, spread from today to the day before the exam. */
export function sessionDays(today: DayKey, examDay: DayKey | null, count: number): DayKey[] {
  const available = examDay ? Math.max(1, daysBetween(today, examDay)) : count
  if (count <= 1) return [today]
  return Array.from({ length: count }, (_, index) => addDays(today, Math.floor((index * (available - 1)) / (count - 1))))
}

/** 40 % understand, 30 % apply, 20 % connect, and the last session is the dress rehearsal. */
export function sessionStages(count: number): Stage[] {
  if (count <= 1) return ['understand']
  if (count === 2) return ['understand', 'connect']
  if (count === 3) return ['understand', 'apply', 'connect']
  const rest = count - 1
  const weights: [Stage, number][] = [
    ['understand', 4],
    ['apply', 3],
    ['connect', 2],
  ]
  const exact = weights.map(([stage, weight]) => ({ stage, value: (rest * weight) / 9 }))
  const counts = exact.map((entry) => Math.max(1, Math.floor(entry.value)))
  let missing = rest - counts.reduce((sum, value) => sum + value, 0)
  // Who is furthest below their exact share gets the next session (a stage raised to one session is not).
  const byRemainder = exact.map((entry, index) => ({ index, remainder: entry.value - counts[index] })).sort((a, b) => b.remainder - a.remainder)
  for (let step = 0; missing > 0; step++, missing--) counts[byRemainder[step % 3].index]++
  for (let index = 0; missing < 0; index = (index + 1) % 3) {
    if (counts[index] > 1) {
      counts[index]--
      missing++
    }
  }
  return [...weights.flatMap(([stage], index) => Array<Stage>(counts[index]).fill(stage)), 'rehearse']
}

/** Splits topics into `parts` groups in order; with fewer topics than parts, topics repeat. */
function topicGroups(topics: string[], parts: number): string[][] {
  if (!topics.length) return Array.from({ length: parts }, () => [])
  if (topics.length <= parts) return Array.from({ length: parts }, (_, index) => [topics[index % topics.length]])
  return Array.from({ length: parts }, (_, index) => topics.slice(Math.floor((index * topics.length) / parts), Math.floor(((index + 1) * topics.length) / parts)))
}

/** One node per topic, at most `max`; the topics left over go into the last node. */
function perTopic(topics: string[], max: number): string[][] {
  if (topics.length <= max) return topics.map((topic) => [topic])
  return [...topics.slice(0, max - 1).map((topic) => [topic]), topics.slice(max - 1)]
}

type PlanInput = { examId: string; today: DayKey; examDay: DayKey | null; topics: string[]; sessions: number }

/** The learning path: sessions with their days, stages and nodes. Claude fills in the content later. */
export function buildPlan({ examId, today, examDay, topics, sessions }: PlanInput): PlanSession[] {
  const count = clamp(sessions, 1, 21)
  const days = sessionDays(today, examDay, count)
  const stages = sessionStages(count)
  const all = topics.length ? topics : ['Grundlagen']
  const groupsByStage = new Map<Stage, string[][]>()
  for (const stage of new Set(stages)) groupsByStage.set(stage, topicGroups(all, stages.filter((entry) => entry === stage).length))
  const seen = new Map<Stage, number>()

  return stages.map((stage, index) => {
    const nth = seen.get(stage) ?? 0
    seen.set(stage, nth + 1)
    const group = stage === 'rehearse' ? all : (groupsByStage.get(stage)?.[nth] ?? all)
    const nodes: Omit<PlanNode, 'id'>[] = []
    const label = group.join(', ')
    if (count === 1) {
      for (const part of perTopic(all, 3)) nodes.push({ type: 'learn', title: part.join(', '), topics: part })
      nodes.push({ type: 'quiz', title: 'Quiz', topics: all })
    } else if (stage === 'understand') {
      for (const part of perTopic(group, 3)) nodes.push({ type: 'learn', title: part.join(', '), topics: part })
      nodes.push({ type: 'flashcards', title: `Karteikarten: ${label}`, topics: group })
    } else if (stage === 'apply') {
      for (const part of perTopic(group, 2)) nodes.push({ type: 'quiz', title: `Quiz: ${part.join(', ')}`, topics: part })
      nodes.push({ type: 'flashcards', title: `Karteikarten: ${label}`, topics: group })
    } else if (stage === 'connect') {
      nodes.push({ type: 'quiz', title: 'Knifflige Fragen', topics: group, hard: true })
      nodes.push({ type: 'explain', title: `Erklär es: ${group[0]}`, topics: [group[0]] })
    } else {
      nodes.push({ type: 'review', title: 'Wiederholen', topics: all })
    }
    nodes.push({ type: 'boss', title: stage === 'rehearse' ? 'Generalprobe' : 'Boss-Runde', topics: group, hard: stage === 'connect' || stage === 'rehearse' })
    return { index, day: days[index], stage, nodes: nodes.map((node, position) => ({ ...node, id: `${examId}:${index}:${position}` })) }
  })
}

export const mockNodeId = (examId: string) => `${examId}:mock:0`

// ---------------------------------------------------------------- Where the learner stands

export type PathState = {
  /** Every node in path order with its session. */
  nodes: { node: PlanNode; session: PlanSession; done: boolean }[]
  /** The first node not done yet; null when everything is done. */
  current: { node: PlanNode; session: PlanSession } | null
  doneCount: number
}

export function pathState(plan: PlanSession[], progress: Map<string, StudyProgress>): PathState {
  const nodes = plan.flatMap((session) => session.nodes.map((node) => ({ node, session, done: progress.get(node.id)?.done === true })))
  const next = nodes.find((entry) => !entry.done)
  return { nodes, current: next ? { node: next.node, session: next.session } : null, doneCount: nodes.filter((entry) => entry.done).length }
}

// ---------------------------------------------------------------- XP

const baseXp: Record<NodeType, number> = { learn: 10, flashcards: 10, quiz: 15, explain: 20, review: 10, boss: 30, mock: 50 }

/** XP for finishing a node; a quiz with 90 % or more earns 5 extra. */
export function xpFor(type: NodeType, score: number): number {
  return baseXp[type] + (type === 'quiz' && score >= 0.9 ? 5 : 0)
}

// ---------------------------------------------------------------- Checking answers

export type Answer =
  | { type: 'mc'; index: number }
  | { type: 'true_false'; value: boolean }
  | { type: 'cloze'; gaps: string[] }
  | { type: 'match'; rights: string[] }
  | { type: 'order'; items: string[] }
  | { type: 'short'; text: string; score?: number }

export type Verdict = 'right' | 'partly' | 'wrong'
export type Check = { score: number; verdict: Verdict; typo?: boolean }

/** Lower case, single spaces, no trailing punctuation, decimal comma as point. */
export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFC')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[„“"'’`]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;:!?]+$/g, '')
    .trim()
}

function editDistance(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0]
    previous[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = previous[j]
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = above
    }
  }
  return previous[b.length]
}

/** Whether a gap answer matches: exactly, or with one typo in a longer word (not in numbers). */
function gapMatch(given: string, accepted: string[]): 'exact' | 'typo' | null {
  const answer = normalizeAnswer(given)
  if (!answer) return null
  const options = accepted.map(normalizeAnswer)
  if (options.includes(answer)) return 'exact'
  const close = options.some((option) => option.length >= 5 && !/\d/.test(option) && editDistance(answer, option) <= 1)
  return close ? 'typo' : null
}

const verdictOf = (score: number): Verdict => (score >= 0.999 ? 'right' : score > 0 ? 'partly' : 'wrong')

export function checkAnswer(question: Question, answer: Answer): Check {
  switch (question.type) {
    case 'mc':
      return answer.type === 'mc' && answer.index === question.correctIndex ? { score: 1, verdict: 'right' } : { score: 0, verdict: 'wrong' }
    case 'true_false':
      return answer.type === 'true_false' && answer.value === question.correct ? { score: 1, verdict: 'right' } : { score: 0, verdict: 'wrong' }
    case 'cloze': {
      if (answer.type !== 'cloze') return { score: 0, verdict: 'wrong' }
      const results = question.answers.map((accepted, index) => gapMatch(answer.gaps[index] ?? '', accepted))
      const score = results.filter(Boolean).length / question.answers.length
      return { score, verdict: verdictOf(score), typo: results.includes('typo') }
    }
    case 'match': {
      if (answer.type !== 'match') return { score: 0, verdict: 'wrong' }
      const right = question.pairs.filter((pair, index) => answer.rights[index] === pair.right).length
      const score = right / question.pairs.length
      return { score, verdict: verdictOf(score) }
    }
    case 'order': {
      if (answer.type !== 'order') return { score: 0, verdict: 'wrong' }
      const right = question.items.filter((item, index) => answer.items[index] === item).length
      const score = right === question.items.length ? 1 : right / question.items.length / 2
      return { score, verdict: verdictOf(score) }
    }
    case 'short': {
      const score = answer.type === 'short' ? (answer.score ?? 0) : 0
      return { score, verdict: score >= 0.8 ? 'right' : score >= 0.4 ? 'partly' : 'wrong' }
    }
  }
}

/** The question as one line of text, for "Warum?" and for the grader. */
export function questionText(question: Question): string {
  switch (question.type) {
    case 'mc':
      return `${question.stem} (${question.options.join(' / ')})`
    case 'true_false':
      return `Stimmt das? ${question.statement}`
    case 'cloze':
      return question.text.replace(/\{\{(\d+)\}\}/g, '___')
    case 'match':
      return `${question.prompt} ${question.pairs.map((pair) => pair.left).join(', ')}`
    case 'order':
      return question.prompt
    case 'short':
      return question.prompt
  }
}

export function solutionText(question: Question): string {
  switch (question.type) {
    case 'mc':
      return question.options[question.correctIndex]
    case 'true_false':
      return question.correct ? 'Stimmt.' : 'Stimmt nicht.'
    case 'cloze':
      return question.answers.map((list) => list[0]).join(', ')
    case 'match':
      return question.pairs.map((pair) => `${pair.left} → ${pair.right}`).join('; ')
    case 'order':
      return question.items.join(' → ')
    case 'short':
      return question.sampleAnswer
  }
}

export function answerText(question: Question, answer: Answer): string {
  switch (answer.type) {
    case 'mc':
      return question.type === 'mc' ? (question.options[answer.index] ?? '') : ''
    case 'true_false':
      return answer.value ? 'Stimmt.' : 'Stimmt nicht.'
    case 'cloze':
      return answer.gaps.join(', ')
    case 'match':
      return question.type === 'match' ? question.pairs.map((pair, index) => `${pair.left} → ${answer.rights[index] ?? '?'}`).join('; ') : ''
    case 'order':
      return answer.items.join(' → ')
    case 'short':
      return answer.text
  }
}

// ---------------------------------------------------------------- Mastery and readiness

const halfLifeDays = 3
const dayMs = 86_400_000

/** Tallies per topic for one attempt, from each question's score. */
export function tallyTopics(questions: Question[], scores: number[]): TopicTally {
  const tally: TopicTally = {}
  questions.forEach((question, index) => {
    const entry = (tally[question.topic] ??= [0, 0])
    entry[0] += scores[index] ?? 0
    entry[1] += 1
  })
  return tally
}

export type MasteryInput = {
  topics: string[]
  /** Progress of the exam's nodes, with the node type to tell boss rounds from practice. */
  progress: { type: NodeType; progress: StudyProgress }[]
  /** Each card's topic and recall probability now (0 for cards never reviewed). */
  cards: { topic: string; recall: number }[]
  now: Date
}

export type TopicMastery = { topic: string; mastery: number; quiz: number; recall: number; boss: number }

/** 0.5 × recent quiz accuracy (half-life 3 days) + 0.3 × flashcard recall + 0.2 × best boss or mock result. */
export function topicMastery({ topics, progress, cards, now }: MasteryInput): TopicMastery[] {
  return topics.map((topic) => {
    let weighted = 0
    let weights = 0
    let boss = 0
    for (const { type, progress: entry } of progress) {
      for (const attempt of entry.attempts) {
        const tally = attempt.topics[topic]
        if (!tally || !tally[1]) continue
        const accuracy = tally[0] / tally[1]
        if (type === 'boss' || type === 'mock') boss = Math.max(boss, accuracy)
        const age = Math.max(0, (now.getTime() - new Date(attempt.at).getTime()) / dayMs)
        const weight = 0.5 ** (age / halfLifeDays) * tally[1]
        weighted += accuracy * weight
        weights += weight
      }
    }
    const quiz = weights ? weighted / weights : 0
    const own = cards.filter((card) => card.topic === topic)
    const recall = own.length ? own.reduce((sum, card) => sum + card.recall, 0) / own.length : 0
    return { topic, mastery: 0.5 * quiz + 0.3 * recall + 0.2 * boss, quiz, recall, boss }
  })
}

export function readiness(mastery: TopicMastery[]): number {
  return mastery.length ? mastery.reduce((sum, entry) => sum + entry.mastery, 0) / mastery.length : 0
}

// ---------------------------------------------------------------- Small helpers

/** Days until the exam, or null without a date. */
export function examDaysLeft(exam: Pick<Exam, 'examDay'>, today: DayKey): number | null {
  return exam.examDay ? daysBetween(today, exam.examDay) : null
}

export function countdownText(daysLeft: number | null): string {
  if (daysLeft === null) return 'Ohne Termin'
  if (daysLeft < 0) return 'Vorbei'
  if (daysLeft === 0) return 'Heute'
  if (daysLeft === 1) return 'Morgen'
  return `In ${daysLeft} Tagen`
}

/** A stable shuffle, so the same question shows its options in the same order while it is open. */
export function shuffled<T>(list: T[], seed: string): T[] {
  let state = 0
  for (const char of seed) state = (Math.imul(state, 31) + char.charCodeAt(0)) | 0
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
  const copy = [...list]
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[copy[index], copy[other]] = [copy[other], copy[index]]
  }
  return copy
}

export function isBuiltType(type: NodeType): type is BuiltNodeType {
  return type !== 'review'
}
