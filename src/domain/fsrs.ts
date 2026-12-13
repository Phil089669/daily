import { DefaultScheduler, Rating } from 'ts-fsrs'
import type { CardMemory, CardState } from './learn.ts'

/** The four buttons under a flashcard. */
export type CardRating = 'again' | 'hard' | 'good' | 'easy'

const grades = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const

/** FSRS-7 with the default weights and no random fuzz. */
const createScheduler = () => DefaultScheduler({ version: 'FSRS-7', enableFuzz: false })
type Scheduler = Awaited<ReturnType<typeof createScheduler>>
let scheduler: Promise<Scheduler> | null = null

function getScheduler(): Promise<Scheduler> {
  return (scheduler ??= createScheduler())
}

type SchedulerCard = Parameters<Scheduler['review']>[0]['card']

function toCard(state: Pick<CardState, 'id' | 'dueAt' | 'reviewedAt' | 'memory'>): SchedulerCard {
  return {
    ...state.memory,
    dueAt: new Date(state.dueAt),
    lastReviewAt: state.reviewedAt ? new Date(state.reviewedAt) : null,
    cardId: state.id,
  } as unknown as SchedulerCard
}

function toMemory(card: SchedulerCard): CardMemory {
  return {
    stability: card.stability,
    stabilityFast: card.stabilityFast,
    difficulty: card.difficulty,
    state: card.state,
    scheduleStatus: card.scheduleStatus,
    reps: card.reps,
    lapses: card.lapses,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep ?? 0,
  }
}

/** A card nobody has seen yet, due now. */
export async function newCardState(id: string, examId: string, topic: string, now: Date): Promise<CardState> {
  const card = (await getScheduler()).newCard({ now })
  return { id, examId, topic, dueAt: now.toISOString(), reviewedAt: null, memory: toMemory(card) }
}

/**
 * The card after a rating. Before an exam a card is never due later than the day before it,
 * so everything comes round once more in time.
 */
export async function rateCard(state: CardState, rating: CardRating, now: Date, latestDue: Date | null = null): Promise<CardState> {
  const { card } = (await getScheduler()).review({ card: toCard(state), grade: grades[rating], now })
  let due = card.dueAt
  if (latestDue && due > latestDue && latestDue > now) due = latestDue
  return { ...state, dueAt: due.toISOString(), reviewedAt: now.toISOString(), memory: toMemory(card) }
}

/** When each rating would bring the card back, for the labels under the buttons. */
export async function previewCard(state: CardState, now: Date): Promise<Record<CardRating, Date>> {
  const result = {} as Record<CardRating, Date>
  const byGrade = new Map<number, Date>()
  for (const item of (await getScheduler()).preview({ card: toCard(state), now })) byGrade.set(item.grade, item.card.dueAt)
  for (const [rating, grade] of Object.entries(grades) as [CardRating, Rating][]) result[rating] = byGrade.get(grade) ?? now
  return result
}

/** How likely the card is remembered now, 0 to 1; 0 for a card never reviewed. */
export async function recallOf(state: CardState, now: Date): Promise<number> {
  if (!state.reviewedAt) return 0
  const instance = await getScheduler()
  const elapsed = Math.max(0, instance.chrono.difference(new Date(state.reviewedAt), now))
  return instance.model.forgettingCurve(toCard(state), elapsed)
}

/** "in 10 Min.", "morgen", "in 4 Tagen" */
export function intervalText(due: Date, now: Date): string {
  const minutes = Math.round((due.getTime() - now.getTime()) / 60_000)
  if (minutes < 60) return `${Math.max(1, minutes)} Min.`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} Std.`
  const days = Math.round(hours / 24)
  if (days < 31) return days === 1 ? '1 Tag' : `${days} Tage`
  const months = Math.round(days / 30)
  return months === 1 ? '1 Monat' : `${months} Monate`
}
