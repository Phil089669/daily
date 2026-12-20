import { BookOpen, Check, ChevronRight, CircleAlert, Lightbulb, Loader2, Play, RotateCcw, Square, Timer, X } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useParams } from 'react-router'
import { Sheet } from '../../components/Sheet.tsx'
import { clearDraft, readDraft, recordAttempt, useExercise, useQuantData, writeDraft, type QuantData } from '../../data/quantData.ts'
import { compareOutput, explainError, quizCorrect, type Mismatch, type QuantExercise, type QuizQuestion } from '../../domain/quant.ts'
import { BasicsView } from './Basics.tsx'
import { CodeEditor } from './CodeEditor.tsx'
import { CodeBlock, Markdown } from './Markdown.tsx'
import { Difficulty } from './parts.tsx'
import { typeLabel, typeTag } from './labels.ts'
import { QuantBar, QuantFrame } from './QuantFrame.tsx'
import { python, runOnce, runTests, type CaseResult } from './runner.ts'

type Outcome = { passed: number; total: number; solved: boolean; firstTime: boolean } | null

export function ExercisePage() {
  const { exerciseId = '' } = useParams()
  const { data: exercise, error } = useExercise(exerciseId)
  const data = useQuantData()
  const [basicsOpen, setBasicsOpen] = useState(false)

  const place = (() => {
    for (const track of data?.index.tracks ?? [])
      for (const mod of track.module) {
        const i = mod.uebungen.findIndex((e) => e.id === exerciseId)
        if (i >= 0) return { track, mod, nextId: mod.uebungen[i + 1]?.id ?? null }
      }
    return null
  })()

  const progress = data?.progress.get(exerciseId)
  const locked = place ? data?.stats.moduleState.get(place.mod.id) === 'locked' : false

  return (
    <QuantFrame>
      <QuantBar
        back={place ? `/quant/modul/${place.mod.id}` : '/quant'}
        path={`${place ? `${place.track.id} / ${place.mod.id.toUpperCase()}` : 'Quant Lab'} · ${exercise ? typeTag[exercise.typ] : ''}`}
        title={exercise?.titel ?? ''}
        action={
          <button type="button" onClick={() => setBasicsOpen(true)} className="q-btn-ghost min-h-10! px-3.5! text-[0.8125rem]">
            <BookOpen size={16} />
            Grundlagen
          </button>
        }
      />
      {error && <p className="q-glass px-4 py-3 text-[var(--q-bad)]">Übung nicht geladen. Bist du offline? ({error})</p>}
      {exercise && data && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start">
          <Statement exercise={exercise} solved={!!progress?.done} attempts={progress?.attempts.length ?? 0} />
          {locked ? (
            <div className="q-glass px-4 py-4 text-[var(--q-muted)]">Dieses Modul ist noch gesperrt. Lies die Lektion und löse erst das Modul davor zu 70 %.</div>
          ) : (
            <Task exercise={exercise} data={data} nextId={place?.nextId ?? null} moduleId={place?.mod.id ?? ''} />
          )}
        </div>
      )}
      {!exercise && !error && <p className="q-label animate-pulse py-10 text-center">Lade Übung …</p>}

      <Sheet open={basicsOpen} onClose={() => setBasicsOpen(false)} title="Grundlagen">
        <div className="quant px-1 pb-4">
          <BasicsView focusModule={place?.mod.id} />
        </div>
      </Sheet>
    </QuantFrame>
  )
}

function Statement({ exercise, solved, attempts }: { exercise: QuantExercise; solved: boolean; attempts: number }) {
  const [hints, setHints] = useState(0)
  return (
    <section aria-label="Aufgabe" className="q-glass min-w-0 px-4 py-4 md:px-5 lg:sticky lg:top-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="q-chip">{typeLabel[exercise.typ]}</span>
        <Difficulty level={exercise.schwierigkeit} />
        {solved && (
          <span className="q-mono inline-flex items-center gap-1 text-[0.75rem] text-[var(--q-ok)]">
            <Check size={13} /> gelöst
          </span>
        )}
        {attempts > 0 && <span className="q-mono text-[0.75rem] text-[var(--q-dim)]">{attempts} Versuche</span>}
      </div>
      <Markdown source={exercise.text} />
      {exercise.signatur && (
        <div className="mt-3">
          <p className="q-label mb-1">Signatur</p>
          <CodeBlock text={exercise.signatur} />
        </div>
      )}
      {exercise.hinweise.length > 0 && (
        <div className="mt-4 space-y-2">
          {exercise.hinweise.slice(0, hints).map((h, i) => (
            <div key={i} className="flex gap-2 rounded-xl border border-[var(--q-line)] bg-[rgb(255_159_74/0.06)] px-3 py-2.5 text-[0.875rem]">
              <Lightbulb size={15} className="mt-0.5 shrink-0 text-[var(--q-amber)]" />
              <Markdown source={h} />
            </div>
          ))}
          {hints < exercise.hinweise.length && (
            <button type="button" onClick={() => setHints(hints + 1)} className="q-btn-ghost min-h-9! text-[0.8125rem]">
              <Lightbulb size={15} />
              Hinweis {hints + 1} von {exercise.hinweise.length}
            </button>
          )}
        </div>
      )}
      <p className="q-mono mt-4 text-[0.6875rem] text-[var(--q-dim)]">Ohne KI lösen. Hängst du fest: Grundlagen oder Lektion ansehen.</p>
    </section>
  )
}

function Task({ exercise, data, nextId, moduleId }: { exercise: QuantExercise; data: QuantData; nextId: string | null; moduleId: string }) {
  const [outcome, setOutcome] = useState<Outcome>(null)
  const save = async (passed: number, total: number) => setOutcome({ passed, total, ...(await recordAttempt(exercise, passed, total, data.dayStart)) })
  const reset = () => setOutcome(null)
  return (
    <div className="min-w-0 space-y-3">
      {exercise.typ === 'quiz' ? (
        <QuizTask key={exercise.id} exercise={exercise} onDone={save} onReset={reset} />
      ) : exercise.typ === 'vorhersage' ? (
        <PredictTask key={exercise.id} exercise={exercise} onDone={save} onReset={reset} />
      ) : (
        <CodeTask key={exercise.id} exercise={exercise} onDone={save} onReset={reset} />
      )}
      {outcome && <Result outcome={outcome} exercise={exercise} nextId={nextId} moduleId={moduleId} />}
    </div>
  )
}

function Result({ outcome, exercise, nextId, moduleId }: { outcome: NonNullable<Outcome>; exercise: QuantExercise; nextId: string | null; moduleId: string }) {
  if (!outcome.solved)
    return (
      <div className="q-glass flex items-center gap-3 px-4 py-3">
        <span className="q-mono text-[1.3rem] text-[var(--q-bad)]">
          {outcome.passed}/{outcome.total}
        </span>
        <p className="text-[0.875rem] text-[var(--q-muted)]">Noch nicht alles richtig. Schau dir die erste rote Stelle an und versuch es nochmal.</p>
      </div>
    )
  return (
    <div className="q-glass relative overflow-hidden border-[var(--q-amber)]! px-4 py-4">
      <div aria-hidden="true" className="pointer-events-none absolute -top-20 -left-10 size-56 rounded-full bg-[radial-gradient(circle,rgb(255_159_74/0.3),transparent_70%)]" />
      <p className="q-label text-[var(--q-amber-2)]!">{outcome.firstTime ? 'Gelöst' : 'Wiederholt'}</p>
      <p className="mt-0.5 text-[1.15rem] font-semibold">
        {outcome.passed}/{outcome.total} richtig
        {outcome.firstTime && <span className="q-mono ml-2 text-[var(--q-amber)]">+{10 * exercise.schwierigkeit} XP</span>}
      </p>
      <p className="mt-1 text-[0.8125rem] text-[var(--q-muted)]">Wiederholung in 3 Tagen, dann 10, 30 und 90.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {nextId ? (
          <Link to={`/quant/uebung/${nextId}`} className="q-btn">
            Nächste Übung
            <ChevronRight size={16} />
          </Link>
        ) : (
          <Link to={`/quant/modul/${moduleId}`} className="q-btn">
            Zum Modul
          </Link>
        )}
        <Link to="/quant" className="q-btn-ghost">
          Übersicht
        </Link>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Code

function usePythonStatus() {
  return useSyncExternalStore(
    (fn) => python.subscribe(fn),
    () => python.status,
  )
}

function CodeTask({ exercise, onDone, onReset }: { exercise: QuantExercise; onDone: (p: number, t: number) => Promise<void>; onReset: () => void }) {
  const [code, setCode] = useState(() => readDraft(exercise.id) ?? exercise.vorlage ?? '')
  const [running, setRunning] = useState<null | 'check' | 'run'>(null)
  const [results, setResults] = useState<CaseResult[]>([])
  const [own, setOwn] = useState(() => {
    const first = exercise.beispiele?.[0]
    return first ? ('ein' in first ? first.ein : first.args) : ''
  })
  const [ownOut, setOwnOut] = useState<{ status: string; stdout: string; stderr: string; ms: number } | null>(null)
  const signal = useRef({ stop: false })
  const status = usePythonStatus()
  const total = (exercise.beispiele?.length ?? 0) + (exercise.tests?.length ?? 0)

  useEffect(() => {
    // Start loading Python while the task is being read.
    python.warmUp().catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => writeDraft(exercise.id, code), 300)
    return () => clearTimeout(t)
  }, [code, exercise.id])

  async function check() {
    setRunning('check')
    setResults([])
    onReset()
    signal.current = { stop: false }
    const all = await runTests(exercise, code, true, (r) => setResults((prev) => [...prev, r]), signal.current)
    setRunning(null)
    if (signal.current.stop) return
    const passed = all.filter((r) => r.status === 'ok').length
    // A run that stopped at a failing example counts the remaining tests as failed.
    await onDone(passed, total)
  }

  async function runOwn() {
    setRunning('run')
    setOwnOut(null)
    setOwnOut(await runOnce(exercise, code, own))
    setRunning(null)
  }

  function stop() {
    signal.current.stop = true
    python.stop()
    setRunning(null)
  }

  const firstBad = results.find((r) => r.status !== 'ok')
  const isFunc = exercise.schnittstelle === 'funktion'

  return (
    <section aria-label="Code" className="q-glass px-3 py-3 md:px-4">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <p className="q-label">main.py · Python</p>
        <div className="flex items-center gap-2">
          <PyStatus status={status} />
          <button
            type="button"
            onClick={() => {
              if (exercise.vorlage !== undefined) {
                setCode(exercise.vorlage)
                clearDraft(exercise.id)
              }
            }}
            className="q-mono inline-flex items-center gap-1 text-[0.6875rem] text-[var(--q-dim)]"
          >
            <RotateCcw size={12} /> Vorlage
          </button>
        </div>
      </div>
      <CodeEditor value={code} onChange={setCode} label="Dein Python-Code" />

      <div className="mt-3 flex flex-wrap gap-2">
        {running ? (
          <button type="button" onClick={stop} className="q-btn-ghost">
            <Square size={14} fill="currentColor" /> Stopp
          </button>
        ) : (
          <>
            <button type="button" onClick={check} className="q-btn flex-1 sm:flex-none">
              <Check size={16} strokeWidth={2.6} /> Prüfen
              <span className="q-mono text-[0.75rem] opacity-70">{total} Tests</span>
            </button>
            <button type="button" onClick={runOwn} className="q-btn-ghost">
              <Play size={15} /> Ausführen
            </button>
          </>
        )}
      </div>

      {/* Own input */}
      <details className="mt-3 rounded-xl border border-[var(--q-edge)] bg-black/25 px-3 py-2" open={!!ownOut}>
        <summary className="q-label cursor-pointer py-1">{isFunc ? 'Eigene Argumente (JSON-Liste)' : 'Eigene Eingabe'}</summary>
        <textarea
          value={own}
          onChange={(e) => setOwn(e.target.value)}
          rows={3}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="q-editor mt-1 w-full resize-y rounded-lg border border-[var(--q-edge)] bg-black/40 px-2.5 py-2 outline-none"
        />
        {ownOut && (
          <div className="mt-2">
            <p className="q-label mb-1">
              Ausgabe · {ownOut.ms} ms {ownOut.status === 'zeit' && '· Zeitlimit überschritten'}
            </p>
            <CodeBlock text={ownOut.stdout || '(keine Ausgabe)'} />
            {ownOut.stderr && <ErrorBox stderr={ownOut.stderr} />}
          </div>
        )}
      </details>

      {/* Test results */}
      {(results.length > 0 || running === 'check') && (
        <div className="mt-3">
          <p className="q-label mb-1.5">
            Tests · {results.filter((r) => r.status === 'ok').length}/{total} {running === 'check' && '…'}
          </p>
          <div className="flex flex-wrap gap-1" role="list">
            {Array.from({ length: total }, (_, i) => {
              const r = results[i]
              const color = !r ? 'bg-[var(--q-dim)]/25' : r.status === 'ok' ? 'bg-[var(--q-ok)]' : 'bg-[var(--q-bad)]'
              return <span key={i} role="listitem" aria-label={r ? `Test ${i + 1}: ${r.status}` : `Test ${i + 1}: offen`} className={`h-3 w-3 rounded-[3px] ${color}`} />
            })}
          </div>
          {firstBad && <CaseDetail result={firstBad} />}
          {exercise.weggelassen ? (
            <p className="q-mono mt-2 text-[0.6875rem] text-[var(--q-dim)]">{exercise.weggelassen} sehr große Tests laufen nur in Masterplan am PC.</p>
          ) : null}
        </div>
      )}
    </section>
  )
}

function PyStatus({ status }: { status: string }) {
  if (status === 'loading')
    return (
      <span className="q-mono inline-flex items-center gap-1 text-[0.6875rem] text-[var(--q-amber)]">
        <Loader2 size={12} className="animate-spin" /> Python lädt
      </span>
    )
  if (status === 'ready') return <span className="q-mono text-[0.6875rem] text-[var(--q-ok)]">● Python bereit</span>
  if (status === 'error') return <span className="q-mono text-[0.6875rem] text-[var(--q-bad)]">● Python offline</span>
  return null
}

function ErrorBox({ stderr }: { stderr: string }) {
  const tip = explainError(stderr)
  return (
    <div className="mt-2 rounded-xl border border-[rgb(255_122_107/0.35)] bg-[rgb(255_122_107/0.07)] px-3 py-2.5">
      {tip && (
        <p className="mb-1.5 flex gap-2 text-[0.875rem]">
          <CircleAlert size={15} className="mt-0.5 shrink-0 text-[var(--q-bad)]" />
          {tip}
        </p>
      )}
      <pre className="q-mono overflow-x-auto text-[0.75rem] leading-relaxed whitespace-pre-wrap text-[#ffb3a8]">{stderr.trim()}</pre>
    </div>
  )
}

function CaseDetail({ result }: { result: CaseResult }) {
  const name = result.example ? `Beispiel ${result.index + 1}` : `Versteckter Test ${result.index + 1}`
  return (
    <div className="mt-3 space-y-2">
      <p className="flex items-center gap-2 text-[0.875rem]">
        {result.status === 'zeit' ? <Timer size={15} className="text-[var(--q-bad)]" /> : <X size={15} className="text-[var(--q-bad)]" />}
        <span className="font-medium">{name}</span>
        <span className="text-[var(--q-muted)]">
          {result.status === 'zeit' ? '· Zeitlimit überschritten (Endlosschleife oder zu langsam?)' : result.status === 'fehler' ? '· Programm abgestürzt' : `· falsche Ausgabe in Zeile ${result.mismatch?.zeile}`}
        </span>
      </p>
      {result.example && (result.input !== undefined || result.call) && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <p className="q-label mb-1">{result.call ? 'Aufruf' : 'Eingabe'}</p>
            <CodeBlock text={result.call ?? result.input ?? ''} />
          </div>
          <div>
            <p className="q-label mb-1">Erwartet</p>
            <CodeBlock text={result.expected ?? ''} />
          </div>
          {result.status === 'falsch' && (
            <div className="sm:col-span-2">
              <p className="q-label mb-1">Deine Ausgabe</p>
              <CodeBlock text={result.actual || '(keine Ausgabe)'} />
            </div>
          )}
        </div>
      )}
      {result.status === 'falsch' && result.example && result.mismatch && (
        <p className="q-mono text-[0.75rem] text-[var(--q-muted)]">
          Zeile {result.mismatch.zeile}: erwartet „{result.mismatch.erwartet ?? '(nichts)'}“, bekommen „{result.mismatch.erhalten ?? '(nichts)'}“
        </p>
      )}
      {result.status === 'falsch' && !result.example && (
        <p className="text-[0.8125rem] text-[var(--q-muted)]">Die Beispiele stimmen, ein versteckter Test nicht. Denk an Randfälle: 0, 1, sehr große Werte, leere Eingabe, Duplikate.</p>
      )}
      {result.status === 'fehler' && result.stderr && <ErrorBox stderr={result.stderr} />}
    </div>
  )
}

// ---------------------------------------------------------------- Quiz

function QuizTask({ exercise, onDone, onReset }: { exercise: QuantExercise; onDone: (p: number, t: number) => Promise<void>; onReset: () => void }) {
  const questions = exercise.fragen ?? []
  const [answers, setAnswers] = useState<(number | number[] | string | undefined)[]>(() => questions.map(() => undefined))
  const [checked, setChecked] = useState(false)
  type Answer = number | number[] | string | undefined
  // An updater, so quick taps on several options each see the latest answer.
  const set = (i: number, v: Answer | ((prev: Answer) => Answer)) => {
    if (checked) {
      setChecked(false)
      onReset()
    }
    setAnswers((prev) => prev.map((a, k) => (k === i ? (typeof v === 'function' ? v(a) : v) : a)))
  }
  const correct = questions.map((q, i) => answers[i] !== undefined && quizCorrect(q, answers[i]!))
  const complete = answers.every((a) => a !== undefined && !(Array.isArray(a) && a.length === 0) && a !== '')

  return (
    <section aria-label="Quiz" className="q-glass space-y-5 px-4 py-4">
      {questions.map((q, i) => (
        <QuizItem key={i} index={i} question={q} answer={answers[i]} onAnswer={(v) => set(i, v)} checked={checked} correct={correct[i]} />
      ))}
      <button
        type="button"
        disabled={!complete}
        onClick={async () => {
          setChecked(true)
          await onDone(correct.filter(Boolean).length, questions.length)
        }}
        className="q-btn w-full"
      >
        <Check size={16} strokeWidth={2.6} /> Auswerten
      </button>
    </section>
  )
}

function QuizItem({
  index,
  question,
  answer,
  onAnswer,
  checked,
  correct,
}: {
  index: number
  question: QuizQuestion
  answer: number | number[] | string | undefined
  onAnswer: (v: number | number[] | string | ((prev: number | number[] | string | undefined) => number | number[] | string | undefined)) => void
  checked: boolean
  correct: boolean
}) {
  const multi = Array.isArray(question.richtig)
  return (
    <fieldset>
      <legend className="mb-2 flex gap-2">
        <span className="q-mono text-[var(--q-amber)]">{String(index + 1).padStart(2, '0')}</span>
        <span className="min-w-0">
          <Markdown source={question.frage} />
          {multi && <span className="q-label">mehrere richtig</span>}
        </span>
      </legend>
      {question.optionen?.length ? (
        <div className="grid gap-1.5">
          {question.optionen.map((opt, k) => {
            const chosen = multi ? Array.isArray(answer) && answer.includes(k) : answer === k
            const isRight = multi ? (question.richtig as number[]).includes(k) : question.richtig === k
            const tone = checked && (chosen || isRight) ? (isRight ? 'border-[var(--q-ok)] bg-[rgb(127_227_163/0.08)]' : 'border-[var(--q-bad)] bg-[rgb(255_122_107/0.08)]') : chosen ? 'border-[var(--q-amber)] bg-[rgb(255_159_74/0.1)]' : 'border-[var(--q-edge)]'
            return (
              <button
                key={k}
                type="button"
                aria-pressed={chosen}
                onClick={() => {
                  if (multi)
                    onAnswer((prev) => {
                      const cur = Array.isArray(prev) ? prev : []
                      return cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]
                    })
                  else onAnswer(k)
                }}
                className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 text-left text-[0.9375rem] ${tone}`}
              >
                <span className={`q-mono grid size-5 shrink-0 place-items-center ${multi ? 'rounded-md' : 'rounded-full'} border text-[0.625rem] ${chosen ? 'border-[var(--q-amber)] bg-[var(--q-amber)] text-[#1a0f06]' : 'border-[var(--q-dim)]'}`}>
                  {String.fromCharCode(65 + k)}
                </span>
                <Markdown source={opt} />
              </button>
            )
          })}
        </div>
      ) : (
        <input
          value={typeof answer === 'string' ? answer : ''}
          onChange={(e) => onAnswer(e.target.value)}
          inputMode="decimal"
          placeholder="Antwort"
          className={`q-mono min-h-11 w-40 rounded-xl border bg-black/30 px-3 outline-none ${checked ? (correct ? 'border-[var(--q-ok)]' : 'border-[var(--q-bad)]') : 'border-[var(--q-edge)]'}`}
        />
      )}
      {checked && !correct && !question.optionen?.length && <p className="q-mono mt-1 text-[0.75rem] text-[var(--q-muted)]">Nicht richtig. Rechne es Schritt für Schritt nach.</p>}
    </fieldset>
  )
}

// ---------------------------------------------------------------- Predict the output

function PredictTask({ exercise, onDone, onReset }: { exercise: QuantExercise; onDone: (p: number, t: number) => Promise<void>; onReset: () => void }) {
  const [guess, setGuess] = useState('')
  const [verdict, setVerdict] = useState<Mismatch | null>(null)
  const [checked, setChecked] = useState(false)
  return (
    <section aria-label="Ausgabe vorhersagen" className="q-glass space-y-3 px-4 py-4">
      <div>
        <p className="q-label mb-1">Code · nicht ausführen, im Kopf durchgehen</p>
        <CodeBlock text={exercise.code ?? ''} />
      </div>
      <div>
        <p className="q-label mb-1">Deine Vorhersage der Ausgabe</p>
        <textarea
          value={guess}
          onChange={(e) => {
            setGuess(e.target.value)
            if (checked) {
              setChecked(false)
              onReset()
            }
          }}
          rows={4}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className="q-editor w-full resize-y rounded-xl border border-[var(--q-edge)] bg-black/40 px-3 py-2.5 outline-none"
        />
      </div>
      <button
        type="button"
        disabled={!guess.trim()}
        onClick={async () => {
          const v = compareOutput(exercise.erwartet ?? '', guess)
          setVerdict(v)
          setChecked(true)
          await onDone(v ? 0 : 1, 1)
        }}
        className="q-btn w-full"
      >
        <Check size={16} strokeWidth={2.6} /> Prüfen
      </button>
      {checked && verdict && (
        <p className="q-mono text-[0.8125rem] text-[var(--q-bad)]">
          Zeile {verdict.zeile} stimmt nicht{verdict.erhalten === null ? ' (es fehlt eine Zeile)' : ''}. Geh den Code Zeile für Zeile durch und schreib die Variablen mit.
        </p>
      )}
    </section>
  )
}

export default ExercisePage
