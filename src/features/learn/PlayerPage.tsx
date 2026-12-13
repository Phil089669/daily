import { Loader2, RotateCcw, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { primaryButton, secondaryButton, textInput } from '../../components/styles.ts'
import type { ExamRecord, StudyNodeRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { ensureCards, examMeta, finishNode, latestDueFor, nodeSpec } from '../../data/learnActions.ts'
import { gradeAnswer } from '../../data/learnApi.ts'
import { buildMissing, useBuildState } from '../../data/learnBuilder.ts'
import { useDueCards, useExam, type ExamBundle } from '../../data/learnHooks.ts'
import { supabase } from '../../data/supabase.ts'
import {
  nodeTypeLabel,
  tallyTopics,
  xpFor,
  type Check,
  type ExplainContent,
  type FlashcardsContent,
  type LearnContent,
  type Question,
  type QuizContent,
} from '../../domain/learn.ts'
import { CardReview, type ReviewCard } from './CardReview.tsx'
import { Completion } from './Completion.tsx'
import { findNode, type FoundNode } from './nodes.ts'
import { QuestionView } from './QuestionView.tsx'
import { Bar, RichText } from './ui.tsx'

type Result = { score: number; scores: number[]; questions: Question[]; topicScore?: { topic: string; score: number; count: number } }

export function PlayerPage() {
  const { examId, nodeId = '' } = useParams()
  const data = useHabitData()
  const bundle = useExam(examId)
  if (bundle === null) return <Shell title="Nicht gefunden" back="/lernen" progress={0} />
  if (!bundle || !data) return null
  const found = findNode(bundle.exam, nodeId)
  if (!found) return <Shell title="Nicht gefunden" back={`/lernen/${bundle.exam.id}`} progress={0} />
  return <Player key={nodeId} bundle={bundle} found={found} schoolYear={data.settings.schoolYear} />
}

function Shell({ title, back, progress, children }: { title: string; back: string; progress: number; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <div className="mb-6 flex items-center gap-3">
        <Link to={back} aria-label="Schließen" className="pressable chip-ring grid size-10 shrink-0 place-items-center rounded-full bg-fill">
          <X size={19} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-small font-semibold">{title}</p>
          <Bar value={progress} className="mt-1.5" />
        </div>
      </div>
      {children}
    </div>
  )
}

function Player({ bundle, found, schoolYear }: { bundle: ExamBundle; found: FoundNode; schoolYear: number | null }) {
  const { exam } = bundle
  const { node } = found
  const back = `/lernen/${exam.id}`
  const stored = bundle.nodes.get(node.id)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  async function done(next: Result) {
    const topics = next.topicScore
      ? { [next.topicScore.topic]: [next.topicScore.score * next.topicScore.count, next.topicScore.count] as [number, number] }
      : tallyTopics(next.questions, next.scores)
    await finishNode(store, exam.id, node, {
      score: next.score,
      topics,
      wrong: next.scores.flatMap((score, index) => (score < 1 ? [index] : [])),
    })
    setResult(next)
  }

  if (result) {
    const current = bundle.path.current
    const nextNode = current && current.node.id !== node.id ? current.node : null
    return (
      <Shell title={node.title} back={back} progress={1}>
        <Completion
          title={`${nodeTypeLabel[node.type]} geschafft`}
          score={result.score}
          xp={xpFor(node.type, result.score)}
          nextLabel={nextNode ? `Weiter: ${nextNode.title}` : 'Zum Lernpfad'}
          onNext={nextNode ? `/lernen/${exam.id}/${encodeURIComponent(nextNode.id)}` : back}
        />
      </Shell>
    )
  }

  let body: React.ReactNode
  if (node.type === 'review') body = <ReviewNode exam={exam} onDone={done} onProgress={setProgress} />
  else if (!stored || !stored.content || Object.keys(stored.content).length === 0) body = <Building exam={exam} found={found} schoolYear={schoolYear} />
  else body = <Content exam={exam} found={found} stored={stored} onDone={done} onProgress={setProgress} />

  return (
    <Shell title={node.title} back={back} progress={progress}>
      {body}
    </Shell>
  )
}

function Building({ exam, found, schoolYear }: { exam: ExamRecord; found: FoundNode; schoolYear: number | null }) {
  const build = useBuildState()
  const spec = nodeSpec(found.node, found.session)
  const error = build.errors.get(found.node.id)
  const busy = build.building.has(found.node.id)
  const start = () => spec && void buildMissing(exam.id, examMeta(exam, schoolYear), [spec])

  useEffect(() => {
    if (supabase && spec && !build.building.has(spec.id) && !build.errors.has(spec.id)) void buildMissing(exam.id, examMeta(exam, schoolYear), [spec])
    // Only when the step opens; a failure waits for "Nochmal".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found.node.id])

  if (!supabase) return <p className="card rounded-[1.375rem] p-5 text-muted">Lerninhalte entstehen mit der KI; dafür musst du angemeldet sein.</p>
  return (
    <section className="card flex flex-col items-center rounded-[1.75rem] px-6 py-12 text-center">
      {error && !busy ? (
        <>
          <p className="font-semibold">Das hat nicht geklappt.</p>
          <p className="mt-1 text-muted">{error}</p>
          <button type="button" onClick={start} className={`${primaryButton} mt-5`}>
            <RotateCcw size={17} aria-hidden="true" /> Nochmal
          </button>
        </>
      ) : (
        <>
          <Loader2 size={30} className="animate-spin text-accent" aria-hidden="true" />
          <p className="mt-4 font-semibold">{nodeTypeLabel[found.node.type]} wird erstellt …</p>
          <p className="mt-1 text-small text-muted">Das dauert meist 20 bis 60 Sekunden. Du kannst solange woanders hin; es läuft weiter.</p>
        </>
      )}
    </section>
  )
}

type ContentProps = { exam: ExamRecord; found: FoundNode; stored: StudyNodeRecord; onDone: (result: Result) => void; onProgress: (value: number) => void }

function Content({ exam, found, stored, onDone, onProgress }: ContentProps) {
  switch (stored.type) {
    case 'learn':
      return <LearnNode content={stored.content as LearnContent} seed={stored.id} onDone={onDone} onProgress={onProgress} />
    case 'flashcards':
      return <FlashcardNode exam={exam} found={found} content={stored.content as FlashcardsContent} onDone={onDone} onProgress={onProgress} />
    case 'explain':
      return <ExplainNode content={stored.content as ExplainContent} topic={found.node.topics[0] ?? exam.subject} onDone={onDone} />
    default:
      return <Quiz questions={(stored.content as QuizContent).questions} seed={stored.id} onDone={onDone} onProgress={onProgress} />
  }
}

function Quiz({ questions, seed, onDone, onProgress }: { questions: Question[]; seed: string; onDone: (result: Result) => void; onProgress: (value: number) => void }) {
  const [index, setIndex] = useState(0)
  const [scores, setScores] = useState<number[]>([])
  const question = questions[index]
  if (!question) return null
  function next(check: Check) {
    const all = [...scores, check.score]
    setScores(all)
    onProgress(all.length / questions.length)
    if (all.length >= questions.length) onDone({ score: all.reduce((sum, value) => sum + value, 0) / all.length, scores: all, questions })
    else setIndex(index + 1)
  }
  return (
    <div>
      <p className="mb-3 text-small text-muted">
        Frage {index + 1} von {questions.length}
      </p>
      <QuestionView key={index} question={question} seed={`${seed}:${index}`} onNext={next} last={index === questions.length - 1} />
    </div>
  )
}

function LearnNode({ content, seed, onDone, onProgress }: { content: LearnContent; seed: string; onDone: (result: Result) => void; onProgress: (value: number) => void }) {
  const [card, setCard] = useState(0)
  const total = content.cards.length + content.checkQuestions.length
  if (card < content.cards.length) {
    const current = content.cards[card]
    return (
      <div className="flex flex-col gap-4">
        <article className="card min-h-[16rem] rounded-[1.75rem] p-6">
          {current.kind !== 'text' && (
            <p className="mb-3 text-caption font-semibold tracking-wider text-accent uppercase">{current.kind === 'example' ? 'Beispiel' : 'Merke'}</p>
          )}
          <RichText text={current.markdown} className="text-[1.08rem]" />
        </article>
        <div className="flex gap-3">
          {card > 0 && (
            <button type="button" onClick={() => setCard(card - 1)} className={secondaryButton}>
              Zurück
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => {
              onProgress((card + 1) / total)
              if (card + 1 >= content.cards.length && content.checkQuestions.length === 0) onDone({ score: 1, scores: [], questions: [] })
              else setCard(card + 1)
            }}
            className={`${primaryButton} flex-1`}
          >
            {card + 1 < content.cards.length ? 'Weiter' : content.checkQuestions.length ? 'Kurz prüfen' : 'Fertig'}
          </button>
        </div>
      </div>
    )
  }
  return (
    <Quiz
      questions={content.checkQuestions}
      seed={seed}
      onDone={onDone}
      onProgress={(value) => onProgress((content.cards.length + value * content.checkQuestions.length) / total)}
    />
  )
}

function FlashcardNode({ exam, found, content, onDone, onProgress }: { exam: ExamRecord; found: FoundNode; content: FlashcardsContent; onDone: (result: Result) => void; onProgress: (value: number) => void }) {
  const [cards, setCards] = useState<ReviewCard[] | null>(null)
  const topic = found.node.topics[0] ?? exam.subject
  useEffect(() => {
    let cancelled = false
    void ensureCards(store, exam.id, found.node.id, content.cards, topic).then((states) => {
      if (cancelled) return
      const latestDue = latestDueFor(exam)
      setCards(states.map((state) => ({ state, ...content.cards[Number(state.id.slice(state.id.lastIndexOf(':') + 1))], latestDue })))
    })
    return () => {
      cancelled = true
    }
    // The cards of a node do not change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found.node.id])
  if (!cards) return null
  return (
    <CardReview
      cards={cards}
      onDone={(scores) => {
        onProgress(1)
        const score = scores.reduce((sum, value) => sum + value, 0) / Math.max(1, scores.length)
        onDone({ score, scores, questions: [], topicScore: { topic, score, count: scores.length } })
      }}
    />
  )
}

function ReviewNode({ exam, onDone, onProgress }: { exam: ExamRecord; onDone: (result: Result) => void; onProgress: (value: number) => void }) {
  const due = useDueCards(exam.id)
  const [round, setRound] = useState<ReviewCard[] | null>(null)
  if (due && round === null) setRound(due.slice(0, 30).map((card) => ({ ...card, latestDue: latestDueFor(exam) })))
  if (!round) return null
  if (round.length === 0) {
    return (
      <section className="card rounded-[1.75rem] p-6 text-center">
        <p className="font-semibold">Gerade ist keine Karte fällig.</p>
        <p className="mt-1 text-muted">Super, dein Gedächtnis ist auf Stand.</p>
        <button type="button" onClick={() => onDone({ score: 1, scores: [], questions: [] })} className={`${primaryButton} mt-5`}>
          Abschließen
        </button>
      </section>
    )
  }
  return (
    <CardReview
      cards={round}
      onDone={(scores) => {
        onProgress(1)
        onDone({ score: scores.reduce((sum, value) => sum + value, 0) / scores.length, scores, questions: [] })
      }}
    />
  )
}

function ExplainNode({ content, topic, onDone }: { content: ExplainContent; topic: string; onDone: (result: Result) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [graded, setGraded] = useState<{ score: number; feedback: string; missing: string[] } | null>(null)
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean).length, [text])

  async function submit() {
    setBusy(true)
    setError(null)
    const result = await gradeAnswer(content.prompt, content.keyPoints, content.sampleAnswer, text)
    setBusy(false)
    if (result.ok) setGraded(result.grade)
    else setError(result.error)
  }

  return (
    <div className="flex flex-col gap-4">
      <article className="card rounded-[1.75rem] p-6">
        <p className="mb-2 text-caption font-semibold tracking-wider text-accent uppercase">Erklär es in eigenen Worten</p>
        <RichText text={content.prompt} className="text-[1.15rem] font-medium" />
      </article>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        disabled={graded !== null || busy}
        rows={7}
        maxLength={3000}
        className={`${textInput} h-auto w-full py-3`}
        placeholder="Stell dir vor, du erklärst es einer Mitschülerin."
        aria-label="Deine Erklärung"
      />
      {error && (
        <p role="alert" className="text-small text-redpen">
          {error}
        </p>
      )}
      {graded ? (
        <div className="fade-in card rounded-[1.375rem] p-5">
          <p className="num-display text-[2.4rem]">
            {Math.round(graded.score * 100)}
            <span className="text-small tracking-normal text-muted"> %</span>
          </p>
          <RichText text={graded.feedback} className="mt-2" />
          {graded.missing.length > 0 && <RichText text={graded.missing.map((point) => `- ${point}`).join('\n')} className="mt-3 text-small text-muted" />}
          <details className="mt-4">
            <summary className="cursor-pointer text-small font-semibold text-accent">So könnte eine gute Erklärung klingen</summary>
            <RichText text={content.sampleAnswer} className="mt-2 text-small" />
          </details>
          <button
            type="button"
            onClick={() => onDone({ score: graded.score, scores: [graded.score], questions: [], topicScore: { topic, score: graded.score, count: 1 } })}
            className={`${primaryButton} mt-5 w-full`}
          >
            Fertig
          </button>
        </div>
      ) : (
        <button type="button" disabled={busy || words < 8 || !supabase} onClick={() => void submit()} className={`${primaryButton} w-full`}>
          {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />} {busy ? 'Wird bewertet …' : 'Abgeben'}
        </button>
      )}
    </div>
  )
}
