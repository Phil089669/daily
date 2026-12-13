import { useLiveQuery } from 'dexie-react-hooks'
import { recallOf } from '../domain/fsrs.ts'
import { mockNodeId, pathState, readiness, topicMastery, type NodeType, type PathState, type TopicMastery } from '../domain/learn.ts'
import type { CardStateRecord, ExamRecord, StudyNodeRecord, StudyPackRecord, StudyProgressRecord } from './db.ts'
import { db } from './instance.ts'

export type ExamSummary = {
  exam: ExamRecord
  path: PathState
  mastery: TopicMastery[]
  readiness: number
  xp: number
  /** Flashcards of this exam due now. */
  due: number
}

export type LearnData = { exams: ExamSummary[]; drafts: ExamRecord[]; dueCards: number }

function nodeTypes(exam: ExamRecord): Map<string, NodeType> {
  const types = new Map<string, NodeType>(exam.plan.flatMap((session) => session.nodes.map((node) => [node.id, node.type] as const)))
  types.set(mockNodeId(exam.id), 'mock')
  return types
}

async function summarize(exam: ExamRecord, progress: StudyProgressRecord[], cards: CardStateRecord[], now: Date): Promise<ExamSummary> {
  const types = nodeTypes(exam)
  const own = progress.filter((entry) => entry.examId === exam.id)
  const ownCards = cards.filter((card) => card.examId === exam.id)
  const recalls = await Promise.all(ownCards.map(async (card) => ({ topic: card.topic, recall: await recallOf(card, now) })))
  const mastery = topicMastery({
    topics: exam.topics.map((topic) => topic.title),
    progress: own.flatMap((entry) => {
      const type = types.get(entry.id)
      return type ? [{ type, progress: entry }] : []
    }),
    cards: recalls,
    now,
  })
  return {
    exam,
    path: pathState(exam.plan, new Map(own.map((entry) => [entry.id, entry]))),
    mastery,
    readiness: readiness(mastery),
    xp: own.reduce((sum, entry) => sum + entry.xp, 0),
    due: ownCards.filter((card) => new Date(card.dueAt) <= now).length,
  }
}

/** Active exams (soonest first) with where the learner stands, unfinished set-ups, and cards due. */
export function useLearnData(): LearnData | undefined {
  return useLiveQuery(async () => {
    const [exams, progress, cards] = await Promise.all([db.exams.toArray(), db.studyProgress.toArray(), db.cardStates.toArray()])
    const now = new Date()
    const live = exams.filter((exam) => !exam.deleted)
    const active = live.filter((exam) => exam.status === 'active')
    const liveProgress = progress.filter((entry) => !entry.deleted)
    const activeIds = new Set(active.map((exam) => exam.id))
    const liveCards = cards.filter((card) => !card.deleted && activeIds.has(card.examId))
    const summaries = await Promise.all(active.map((exam) => summarize(exam, liveProgress, liveCards, now)))
    summaries.sort((a, b) => (a.exam.examDay ?? '9999').localeCompare(b.exam.examDay ?? '9999'))
    return {
      exams: summaries,
      drafts: live.filter((exam) => exam.status === 'draft').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      dueCards: liveCards.filter((card) => new Date(card.dueAt) <= now).length,
    }
  })
}

export type ExamBundle = ExamSummary & {
  pack: StudyPackRecord | null
  nodes: Map<string, StudyNodeRecord>
  progress: Map<string, StudyProgressRecord>
  cards: CardStateRecord[]
}

/** Everything about one exam. Undefined while loading, null if it does not exist. */
export function useExam(examId: string | undefined): ExamBundle | null | undefined {
  return useLiveQuery(async () => {
    if (!examId) return null
    const exam = await db.exams.get(examId)
    if (!exam || exam.deleted) return null
    const [pack, nodes, progress, cards] = await Promise.all([
      db.studyPacks.get(examId),
      db.studyNodes.where('examId').equals(examId).toArray(),
      db.studyProgress.where('examId').equals(examId).toArray(),
      db.cardStates.where('examId').equals(examId).toArray(),
    ])
    const liveProgress = progress.filter((entry) => !entry.deleted)
    const liveCards = cards.filter((card) => !card.deleted)
    return {
      ...(await summarize(exam, liveProgress, liveCards, new Date())),
      pack: pack && !pack.deleted ? pack : null,
      nodes: new Map(nodes.filter((node) => !node.deleted).map((node) => [node.id, node])),
      progress: new Map(liveProgress.map((entry) => [entry.id, entry])),
      cards: liveCards,
    }
  }, [examId])
}

export type DueCard = { state: CardStateRecord; front: string; back: string; hint: string; exam: ExamRecord }

/** Flashcards due now across all active exams (or one), with their text. */
export function useDueCards(examId?: string): DueCard[] | undefined {
  return useLiveQuery(async () => {
    const now = new Date()
    const states = (examId ? await db.cardStates.where('examId').equals(examId).toArray() : await db.cardStates.where('dueAt').belowOrEqual(now.toISOString()).toArray())
      .filter((card) => !card.deleted && new Date(card.dueAt) <= now)
      .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    const exams = new Map((await db.exams.toArray()).filter((exam) => !exam.deleted && exam.status === 'active').map((exam) => [exam.id, exam]))
    const nodeIds = [...new Set(states.map((card) => card.id.slice(0, card.id.lastIndexOf(':'))))]
    const nodes = new Map((await db.studyNodes.bulkGet(nodeIds)).flatMap((node) => (node && !node.deleted ? [[node.id, node] as const] : [])))
    return states.flatMap((state) => {
      const exam = exams.get(state.examId)
      const split = state.id.lastIndexOf(':')
      const content = nodes.get(state.id.slice(0, split))?.content as { cards?: { front: string; back: string; hint: string }[] } | undefined
      const card = content?.cards?.[Number(state.id.slice(split + 1))]
      return exam && card ? [{ state, exam, ...card }] : []
    })
  }, [examId])
}
