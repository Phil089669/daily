import { ArrowDown, ArrowUp, Loader2, Sparkles } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { primaryButton, secondaryButton, textInput } from '../../components/styles.ts'
import { explainMistake, gradeAnswer } from '../../data/learnApi.ts'
import { supabase } from '../../data/supabase.ts'
import { answerText, checkAnswer, questionText, shuffled, solutionText, type Answer, type Check, type Question } from '../../domain/learn.ts'
import { RichText } from './ui.tsx'

type Props = { question: Question; seed: string; onNext: (check: Check) => void; last: boolean }

/** One question: answer, check, feedback with the solution, and "Warum?" for a short explanation by the AI. */
export function QuestionView({ question, seed, onNext, last }: Props) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [check, setCheck] = useState<Check | null>(null)
  const [grading, setGrading] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (!answer) return
    if (question.type === 'short' && answer.type === 'short') {
      if (!supabase) {
        setCheck({ score: 0.5, verdict: 'partly' })
        return
      }
      setGrading(true)
      setError(null)
      const result = await gradeAnswer(question.prompt, question.rubric, question.sampleAnswer, answer.text)
      setGrading(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setFeedback([result.grade.feedback, ...result.grade.missing.map((point) => `- Fehlt: ${point}`)].join('\n\n'))
      setCheck(checkAnswer(question, { ...answer, score: result.grade.score }))
      return
    }
    setCheck(checkAnswer(question, answer))
  }

  return (
    <div className="flex flex-col gap-5">
      <Prompt question={question} />
      <fieldset disabled={check !== null || grading} className="min-w-0">
        <legend className="sr-only">Antwort</legend>
        <AnswerInput question={question} seed={seed} answer={answer} setAnswer={setAnswer} checked={check !== null} />
      </fieldset>
      {error && (
        <p role="alert" className="text-small text-redpen">
          {error}
        </p>
      )}
      {check ? (
        <Feedback question={question} answer={answer!} check={check} extra={feedback} onNext={() => onNext(check)} last={last} />
      ) : (
        <button type="button" disabled={!answer || grading || !complete(answer)} onClick={() => void submit()} className={`${primaryButton} w-full`}>
          {grading && <Loader2 size={18} className="animate-spin" aria-hidden="true" />} {grading ? 'Wird bewertet …' : 'Prüfen'}
        </button>
      )}
    </div>
  )
}

function complete(answer: Answer): boolean {
  if (answer.type === 'cloze') return answer.gaps.some((gap) => gap.trim() !== '')
  if (answer.type === 'match') return answer.rights.every((right) => right !== '')
  if (answer.type === 'short') return answer.text.trim().length >= 3
  return true
}

function Prompt({ question }: { question: Question }) {
  const text =
    question.type === 'mc'
      ? question.stem
      : question.type === 'true_false'
        ? `Stimmt das? ${question.statement}`
        : question.type === 'cloze'
          ? 'Füll die Lücken.'
          : question.prompt || questionText(question)
  return <RichText text={text} className="text-[1.2rem] leading-snug font-medium" />
}

type InputProps = { question: Question; seed: string; answer: Answer | null; setAnswer: (answer: Answer) => void; checked: boolean }

function AnswerInput({ question, seed, answer, setAnswer, checked }: InputProps) {
  switch (question.type) {
    case 'mc':
      return <Choices question={question} seed={seed} answer={answer} setAnswer={setAnswer} checked={checked} />
    case 'true_false':
      return (
        <div className="grid grid-cols-2 gap-3">
          {[true, false].map((value) => {
            const chosen = answer?.type === 'true_false' && answer.value === value
            return (
              <OptionButton key={String(value)} chosen={chosen} state={checked ? (value === question.correct ? 'right' : chosen ? 'wrong' : null) : null} onClick={() => setAnswer({ type: 'true_false', value })}>
                {value ? 'Stimmt' : 'Stimmt nicht'}
              </OptionButton>
            )
          })}
        </div>
      )
    case 'cloze':
      return <Cloze question={question} answer={answer} setAnswer={setAnswer} />
    case 'match':
      return <Match question={question} seed={seed} answer={answer} setAnswer={setAnswer} />
    case 'order':
      return <Order question={question} seed={seed} answer={answer} setAnswer={setAnswer} />
    case 'short':
      return (
        <textarea
          value={answer?.type === 'short' ? answer.text : ''}
          onChange={(event) => setAnswer({ type: 'short', text: event.target.value, score: 0 })}
          rows={5}
          maxLength={3000}
          className={`${textInput} h-auto w-full py-2.5`}
          placeholder="Deine Antwort in ein paar Sätzen"
          aria-label="Deine Antwort"
        />
      )
  }
}

function OptionButton({ chosen, state, onClick, children }: { chosen: boolean; state: 'right' | 'wrong' | null; onClick: () => void; children: ReactNode }) {
  const tone =
    state === 'right'
      ? 'bg-ink/15 shadow-[inset_0_0_0_1.5px_var(--ink)]'
      : state === 'wrong'
        ? 'bg-redpen/12 shadow-[inset_0_0_0_1.5px_var(--redpen)]'
        : chosen
          ? 'bg-accent/15 shadow-[inset_0_0_0_1.5px_var(--accent)]'
          : 'chip-ring bg-fill'
  return (
    <button type="button" aria-pressed={chosen} onClick={onClick} className={`pressable min-h-13 w-full rounded-2xl px-4 py-3 text-left font-medium disabled:opacity-100 ${tone}`}>
      {children}
    </button>
  )
}

function Choices({ question, seed, answer, setAnswer, checked }: InputProps & { question: Extract<Question, { type: 'mc' }> }) {
  const order = useMemo(() => shuffled(question.options.map((_, index) => index), seed), [question, seed])
  return (
    <div className="flex flex-col gap-2.5">
      {order.map((index) => {
        const chosen = answer?.type === 'mc' && answer.index === index
        return (
          <OptionButton
            key={index}
            chosen={chosen}
            state={checked ? (index === question.correctIndex ? 'right' : chosen ? 'wrong' : null) : null}
            onClick={() => setAnswer({ type: 'mc', index })}
          >
            {question.options[index]}
          </OptionButton>
        )
      })}
    </div>
  )
}

function Cloze({ question, answer, setAnswer }: Omit<InputProps, 'seed' | 'checked'> & { question: Extract<Question, { type: 'cloze' }> }) {
  const gaps = answer?.type === 'cloze' ? answer.gaps : question.answers.map(() => '')
  const parts = question.text.split(/(\{\{\d+\}\})/g)
  return (
    <p className="text-[1.15rem] leading-[2.6rem]">
      {parts.map((part, index) => {
        const gap = /^\{\{(\d+)\}\}$/.exec(part)
        if (!gap) return <span key={index}>{part}</span>
        const slot = Number(gap[1]) - 1
        return (
          <input
            key={index}
            value={gaps[slot] ?? ''}
            onChange={(event) => setAnswer({ type: 'cloze', gaps: gaps.map((value, other) => (other === slot ? event.target.value : value)) })}
            aria-label={`Lücke ${slot + 1}`}
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            className="mx-1 h-9 w-36 rounded-lg bg-fill px-2 text-center align-baseline text-body shadow-[inset_0_-2px_0_var(--accent)] focus-visible:outline-2 focus-visible:outline-accent"
          />
        )
      })}
    </p>
  )
}

function Match({ question, seed, answer, setAnswer }: Omit<InputProps, 'checked'> & { question: Extract<Question, { type: 'match' }> }) {
  const rights = useMemo(() => shuffled(question.pairs.map((pair) => pair.right), seed), [question, seed])
  const chosen = answer?.type === 'match' ? answer.rights : question.pairs.map(() => '')
  return (
    <ul className="flex flex-col gap-2.5">
      {question.pairs.map((pair, index) => (
        <li key={pair.left} className="chip-ring flex flex-col gap-2 rounded-2xl bg-fill p-3 sm:flex-row sm:items-center">
          <span className="flex-1 font-medium">{pair.left}</span>
          <select
            value={chosen[index]}
            onChange={(event) => setAnswer({ type: 'match', rights: chosen.map((value, other) => (other === index ? event.target.value : value)) })}
            className={`${textInput} sm:w-1/2`}
            aria-label={`Passt zu ${pair.left}`}
          >
            <option value="">Wählen …</option>
            {rights.map((right) => (
              <option key={right} value={right}>
                {right}
              </option>
            ))}
          </select>
        </li>
      ))}
    </ul>
  )
}

function Order({ question, seed, answer, setAnswer }: Omit<InputProps, 'checked'> & { question: Extract<Question, { type: 'order' }> }) {
  const start = useMemo(() => shuffled(question.items, seed), [question, seed])
  const items = answer?.type === 'order' ? answer.items : start
  const move = (index: number, by: number) => {
    const next = [...items]
    ;[next[index], next[index + by]] = [next[index + by], next[index]]
    setAnswer({ type: 'order', items: next })
  }
  return (
    <ol className="flex flex-col gap-2">
      {items.map((item, index) => (
        <li key={item} className="chip-ring flex items-center gap-2 rounded-2xl bg-fill py-1.5 pr-1.5 pl-4">
          <span className="num-display w-5 text-muted">{index + 1}</span>
          <span className="min-w-0 flex-1 py-1.5">{item}</span>
          <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`${item} nach oben`} className="pressable grid size-10 place-items-center rounded-full disabled:opacity-30">
            <ArrowUp size={18} />
          </button>
          <button
            type="button"
            disabled={index === items.length - 1}
            onClick={() => move(index, 1)}
            aria-label={`${item} nach unten`}
            className="pressable grid size-10 place-items-center rounded-full disabled:opacity-30"
          >
            <ArrowDown size={18} />
          </button>
        </li>
      ))}
    </ol>
  )
}

const verdictText = { right: 'Richtig!', partly: 'Fast …', wrong: 'Nicht ganz.' }

function Feedback({ question, answer, check, extra, onNext, last }: { question: Question; answer: Answer; check: Check; extra: string | null; onNext: () => void; last: boolean }) {
  const [why, setWhy] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const tone = check.verdict === 'right' ? 'var(--ink)' : check.verdict === 'partly' ? 'var(--sys-orange)' : 'var(--redpen)'

  async function ask() {
    setBusy(true)
    const result = await explainMistake(questionText(question), solutionText(question), answerText(question, answer), question.explanation)
    setBusy(false)
    setWhy(result.ok ? result.text : result.error)
  }

  return (
    <div role="status" className="fade-in rounded-[1.375rem] p-4" style={{ background: `color-mix(in srgb, ${tone} 13%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${tone} 35%, transparent)` }}>
      <p className="text-title font-semibold" style={{ color: tone }}>
        {verdictText[check.verdict]}
        {check.typo ? ' (kleiner Tippfehler)' : ''}
      </p>
      {check.verdict !== 'right' && question.type !== 'short' && (
        <p className="mt-1.5">
          <span className="text-muted">Lösung: </span>
          {solutionText(question)}
        </p>
      )}
      {extra && <RichText text={extra} className="mt-2 text-small" />}
      {question.explanation && <RichText text={question.explanation} className="mt-2 text-small text-muted" />}
      {question.type === 'short' && <RichText text={`**Musterlösung:** ${question.sampleAnswer}`} className="mt-2 text-small" />}
      {why && <RichText text={why} className="fade-in mt-3 rounded-2xl bg-fill p-3 text-small" />}
      <div className="mt-4 flex gap-3">
        {check.verdict !== 'right' && !why && supabase && (
          <button type="button" disabled={busy} onClick={() => void ask()} className={secondaryButton}>
            {busy ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />} Warum?
          </button>
        )}
        <button type="button" onClick={onNext} className={`${primaryButton} flex-1`} autoFocus>
          {last ? 'Fertig' : 'Weiter'}
        </button>
      </div>
    </div>
  )
}
