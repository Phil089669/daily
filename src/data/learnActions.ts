import { newCardState, rateCard, type CardRating } from '../domain/fsrs.ts'
import { addDays } from '../domain/day.ts'
import {
  goalText,
  xpFor,
  type ExamMeta,
  type Flashcard,
  type PlanNode,
  type PlanSession,
  type StudyProgress,
  type TopicTally,
} from '../domain/learn.ts'
import type { NodeSpec } from '../../supabase/functions/_shared/learn.ts'
import type { CardStateRecord, ExamRecord, StudyProgressRecord } from './db.ts'
import { forgetExam } from './learnApi.ts'
import type { Store } from './store.ts'

/** What the AI needs to know about an exam. */
export function examMeta(exam: ExamRecord, schoolYear: number | null): ExamMeta {
  return {
    subject: exam.subject,
    title: exam.title,
    kind: exam.kind,
    schoolYear,
    goal: exam.goal === null ? null : goalText(exam.goal, exam.scale),
    topics: exam.topics.map((topic) => topic.title),
  }
}

export function nodeSpec(node: PlanNode, session: Pick<PlanSession, 'stage'>): NodeSpec | null {
  if (node.type === 'review') return null
  return { id: node.id, type: node.type, title: node.title, topics: node.topics, stage: session.stage, hard: node.hard === true }
}

export function newExam(): ExamRecord {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    subject: '',
    title: '',
    examDay: null,
    kind: 'test',
    scale: 'grade',
    goal: null,
    topics: [],
    plan: [],
    schoolItemId: null,
    step: 0,
    status: 'draft',
    createdAt: now,
    updatedAt: '',
    deleted: false,
  }
}

export async function saveExam(store: Store, exam: ExamRecord): Promise<ExamRecord> {
  const [saved] = await store.save('exams', [exam])
  return saved
}

/** Removes an exam with its progress and cards here, and its notes and built content on the server. */
export async function deleteExam(store: Store, examId: string): Promise<void> {
  const exam = await store.db.exams.get(examId)
  if (exam) await store.save('exams', [{ ...exam, deleted: true }])
  const progress = await store.db.studyProgress.where('examId').equals(examId).toArray()
  if (progress.length) await store.save('studyProgress', progress.map((entry) => ({ ...entry, deleted: true, attempts: [] })))
  const cards = await store.db.cardStates.where('examId').equals(examId).toArray()
  if (cards.length) await store.save('cardStates', cards.map((card) => ({ ...card, deleted: true })))
  await store.db.studyNodes.where('examId').equals(examId).modify({ deleted: true })
  await store.db.studyPacks.update(examId, { deleted: true })
  await forgetExam(examId)
}

export type NodeResult = { score: number; topics: TopicTally; wrong: number[] }

/** Keeps the best score and XP of a node and its last 20 attempts. */
export async function finishNode(store: Store, examId: string, node: Pick<PlanNode, 'id' | 'type'>, result: NodeResult): Promise<StudyProgressRecord> {
  const before = await store.db.studyProgress.get(node.id)
  const now = new Date().toISOString()
  const live = before && !before.deleted ? before : null
  const record: StudyProgress & { updatedAt: string; deleted: boolean } = {
    id: node.id,
    examId,
    done: true,
    best: Math.max(live?.best ?? 0, Math.min(1, Math.max(0, result.score))),
    xp: Math.max(live?.xp ?? 0, xpFor(node.type, result.score)),
    attempts: [...(live?.attempts ?? []), { at: now, score: result.score, topics: result.topics, wrong: result.wrong }].slice(-20),
    doneAt: live?.doneAt ?? now,
    updatedAt: before?.updatedAt ?? '',
    deleted: false,
  }
  const [saved] = await store.save('studyProgress', [record])
  return saved
}

export const cardId = (nodeId: string, index: number) => `${nodeId}:${index}`

/** Starts FSRS memory for the cards of a flashcard node the first time they are studied. */
export async function ensureCards(store: Store, examId: string, nodeId: string, cards: Flashcard[], topic: string): Promise<CardStateRecord[]> {
  const ids = cards.map((_, index) => cardId(nodeId, index))
  const existing = await store.db.cardStates.bulkGet(ids)
  const now = new Date()
  const missing: CardStateRecord[] = []
  for (const [index, id] of ids.entries()) {
    const found = existing[index]
    if (!found || found.deleted) missing.push({ ...(await newCardState(id, examId, topic, now)), updatedAt: found?.updatedAt ?? '', deleted: false })
  }
  if (missing.length) await store.save('cardStates', missing)
  return (await store.db.cardStates.bulkGet(ids)).filter((card): card is CardStateRecord => !!card && !card.deleted)
}

/** The last moment a card may be due: the evening before the exam. */
export function latestDueFor(exam: Pick<ExamRecord, 'examDay'> | undefined): Date | null {
  return exam?.examDay ? new Date(`${addDays(exam.examDay, -1)}T18:00:00`) : null
}

export async function rateFlashcard(store: Store, card: CardStateRecord, rating: CardRating, latestDue: Date | null): Promise<CardStateRecord> {
  const next = await rateCard(card, rating, new Date(), latestDue)
  const [saved] = await store.save('cardStates', [{ ...next, updatedAt: card.updatedAt, deleted: false }])
  return saved
}
