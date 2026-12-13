import { useEffect, useState } from 'react'
import { previewCard, intervalText, type CardRating } from '../../domain/fsrs.ts'
import type { CardStateRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { rateFlashcard } from '../../data/learnActions.ts'
import { RichText } from './ui.tsx'

export type ReviewCard = { state: CardStateRecord; front: string; back: string; hint: string; latestDue: Date | null }

const ratings: { rating: CardRating; label: string; tone: string }[] = [
  { rating: 'again', label: 'Nochmal', tone: 'var(--redpen)' },
  { rating: 'hard', label: 'Schwer', tone: 'var(--sys-orange)' },
  { rating: 'good', label: 'Gut', tone: 'var(--ink)' },
  { rating: 'easy', label: 'Leicht', tone: 'var(--sys-blue)' },
]

const ratingScore: Record<CardRating, number> = { again: 0, hard: 0.5, good: 1, easy: 1 }

/** Flashcards one by one: think, turn over, say how well you knew it. FSRS picks the next date. */
export function CardReview({ cards, onDone }: { cards: ReviewCard[]; onDone: (scores: number[]) => void }) {
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [scores, setScores] = useState<number[]>([])
  const [preview, setPreview] = useState<{ at: Date; dates: Record<CardRating, Date> } | null>(null)
  const card = cards[index]

  useEffect(() => {
    let cancelled = false
    const at = new Date()
    if (card) void previewCard(card.state, at).then((dates) => !cancelled && setPreview({ at, dates }))
    return () => {
      cancelled = true
    }
  }, [card])

  async function rate(rating: CardRating) {
    await rateFlashcard(store, card.state, rating, card.latestDue)
    const next = [...scores, ratingScore[rating]]
    setScores(next)
    setShown(false)
    setPreview(null)
    if (index + 1 >= cards.length) onDone(next)
    else setIndex(index + 1)
  }

  if (!card) return null
  return (
    <div className="flex flex-col gap-4">
      <p className="text-small text-muted">
        Karte {index + 1} von {cards.length}
      </p>
      <button
        type="button"
        onClick={() => setShown(true)}
        aria-label={shown ? undefined : 'Karte umdrehen'}
        className="card relative flex min-h-[18rem] w-full flex-col justify-center rounded-[1.75rem] p-6 text-left"
      >
        <RichText text={card.front} className="text-[1.3rem] leading-snug font-medium" />
        {shown ? (
          <div className="fade-in mt-5 border-t-[0.5px] border-rule pt-5">
            <RichText text={card.back} />
          </div>
        ) : (
          <>
            {card.hint && <p className="mt-4 text-small text-muted">Tipp: {card.hint}</p>}
            <span className="mt-6 text-small font-semibold text-accent">Tippen zum Umdrehen</span>
          </>
        )}
      </button>
      {shown && (
        <div className="fade-in grid grid-cols-4 gap-2">
          {ratings.map(({ rating, label, tone }) => (
            <button
              key={rating}
              type="button"
              onClick={() => void rate(rating)}
              className="pressable flex flex-col items-center gap-0.5 rounded-2xl py-3 font-semibold"
              style={{ background: `color-mix(in srgb, ${tone} 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${tone} 35%, transparent)` }}
            >
              <span style={{ color: tone }}>{label}</span>
              <span className="text-caption font-normal text-muted">{preview ? intervalText(preview.dates[rating], preview.at) : ' '}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
