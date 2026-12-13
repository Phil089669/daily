import { X } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { primaryButton } from '../../components/styles.ts'
import { latestDueFor } from '../../data/learnActions.ts'
import { useDueCards } from '../../data/learnHooks.ts'
import { CardReview, type ReviewCard } from './CardReview.tsx'
import { Completion } from './Completion.tsx'

/** Daily review of the flashcards that are due, across all exams or for one. */
export function CardsPage() {
  const { examId } = useParams()
  const due = useDueCards(examId)
  // Taken once: rating a card changes what is due, and the round should not shift under you.
  const [round, setRound] = useState<ReviewCard[] | null>(null)
  const [scores, setScores] = useState<number[] | null>(null)
  if (due && round === null) setRound(due.slice(0, 40).map((card) => ({ ...card, latestDue: latestDueFor(card.exam) })))
  const back = examId ? `/lernen/${examId}` : '/lernen'

  return (
    <div className="mx-auto max-w-xl pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <div className="mb-5 flex items-center gap-3">
        <Link to={back} aria-label="Schließen" className="pressable chip-ring grid size-10 place-items-center rounded-full bg-fill">
          <X size={19} />
        </Link>
        <h1 className="text-title font-semibold">Karteikarten</h1>
      </div>
      {round === null ? null : scores ? (
        <Completion title="Wiederholt" score={scores.reduce((sum, value) => sum + value, 0) / Math.max(1, scores.length)} xp={0} detail={`${scores.length} Karten`} nextLabel="Fertig" onNext={back} />
      ) : round.length === 0 ? (
        <section className="card rounded-[1.75rem] p-6 text-center">
          <p className="num-display text-[3rem]">0</p>
          <p className="mt-2 font-semibold">Nichts fällig</p>
          <p className="mt-1 text-muted">Karteikarten kommen wieder, kurz bevor du sie vergessen würdest.</p>
          <Link to={back} className={`${primaryButton} mt-5`}>
            Zurück
          </Link>
        </section>
      ) : (
        <CardReview cards={round} onDone={setScores} />
      )}
    </div>
  )
}
