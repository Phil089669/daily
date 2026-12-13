import { FileText, ImagePlus, Loader2, Sparkles, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { Stepper } from '../../components/Stepper.tsx'
import { dangerButton, primaryButton, secondaryButton, textInput } from '../../components/styles.ts'
import type { ExamRecord } from '../../data/db.ts'
import { useHabitData } from '../../data/hooks.ts'
import { db, store } from '../../data/instance.ts'
import { deleteExam, examMeta, newExam, nodeSpec, saveExam } from '../../data/learnActions.ts'
import { analyzeMaterial, suggestTopics } from '../../data/learnApi.ts'
import { buildMissing } from '../../data/learnBuilder.ts'
import { prepareMaterial } from '../../data/material.ts'
import { saveSetting } from '../../data/settings.ts'
import { supabase } from '../../data/supabase.ts'
import { formatDay, type DayKey } from '../../domain/day.ts'
import {
  buildPlan,
  commonSubjects,
  examDaysLeft,
  examKinds,
  goalText,
  nodeMinutes,
  sessionDays,
  stageTitle,
  suggestedSessions,
  type ExamTopic,
} from '../../domain/learn.ts'
import { useToday } from '../../hooks/useToday.ts'

const steps = ['Fach', 'Termin', 'Ziel', 'Material', 'Themen', 'Plan'] as const

export function ExamSetupPage() {
  const data = useHabitData()
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  const { examId } = useParams()
  const [params] = useSearchParams()
  const [exam, setExam] = useState<ExamRecord | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const stored = examId ? await db.exams.get(examId) : undefined
      if (stored && !stored.deleted) return stored
      const draft = newExam()
      const itemId = params.get('item')
      const item = itemId ? await db.schoolItems.get(itemId) : undefined
      if (item) {
        // Untis names exams by the subject's short code; the timetable knows the full name.
        const lesson = item.subject ? (await db.schoolItems.toArray()).find((other) => other.kind === 'lesson' && other.subject === item.subject) : undefined
        Object.assign(draft, { subject: lesson?.title ?? item.subject ?? item.title, title: item.details ?? '', examDay: item.day, schoolItemId: item.id })
      }
      return draft
    }
    void load().then((loaded) => {
      if (!cancelled) setExam(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [examId, params])

  if (!data || !exam) return null
  return <Setup key={exam.id} initial={exam} today={today} schoolYear={data.settings.schoolYear} />
}

function Setup({ initial, today, schoolYear }: { initial: ExamRecord; today: DayKey; schoolYear: number | null }) {
  const navigate = useNavigate()
  const [exam, setExam] = useState(initial)
  const [step, setStep] = useState(Math.min(initial.step, steps.length - 1))
  const [busy, setBusy] = useState(false)
  const daysLeft = examDaysLeft(exam, today)
  const [sessions, setSessions] = useState(() => suggestedSessions(exam.kind, daysLeft))
  const change = (patch: Partial<ExamRecord>) => setExam((before) => ({ ...before, ...patch }))

  const canGo = [exam.subject.trim() !== '', true, true, true, exam.topics.length > 0, sessions > 0][step]

  async function go(next: number) {
    const saved = await saveExam(store, { ...exam, subject: exam.subject.trim(), title: exam.title.trim(), step: next })
    setExam(saved)
    if (next === 5) setSessions(suggestedSessions(saved.kind, examDaysLeft(saved, today)))
    setStep(next)
    window.scrollTo({ top: 0 })
  }

  async function finish() {
    setBusy(true)
    const topics = exam.topics.map((topic) => topic.title)
    const plan = buildPlan({ examId: exam.id, today, examDay: exam.examDay, topics, sessions })
    const saved = await saveExam(store, { ...exam, plan, status: 'active', step: steps.length - 1 })
    const first = plan[0]
    if (first && supabase) {
      const specs = first.nodes.flatMap((node) => nodeSpec(node, first) ?? [])
      void buildMissing(saved.id, examMeta(saved, schoolYear), specs)
    }
    navigate(`/lernen/${saved.id}`, { replace: true })
  }

  async function discard() {
    if (exam.updatedAt) await deleteExam(store, exam.id)
    navigate('/lernen', { replace: true })
  }

  return (
    <>
      <PageHeader title="Neue Prüfung" back="/lernen" />
      <div className="mb-4 flex gap-1.5" aria-hidden="true">
        {steps.map((label, index) => (
          <span key={label} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${index <= step ? 'bg-accent' : 'bg-fill'}`} />
        ))}
      </div>
      <p className="mb-2 px-1 text-small text-muted">
        Schritt {step + 1} von {steps.length} · {steps[step]}
      </p>

      <section className="card rounded-[1.75rem] p-5 lg:p-7">
        {step === 0 && <SubjectStep exam={exam} change={change} />}
        {step === 1 && <DateStep exam={exam} change={change} today={today} />}
        {step === 2 && <GoalStep exam={exam} change={change} schoolYear={schoolYear} />}
        {step === 3 && <MaterialStep exam={exam} change={change} schoolYear={schoolYear} onDone={() => void go(4)} />}
        {step === 4 && <TopicsStep exam={exam} change={change} schoolYear={schoolYear} />}
        {step === 5 && <PlanStep exam={exam} today={today} sessions={sessions} setSessions={setSessions} />}
      </section>

      <div className="mt-5 flex items-center gap-3">
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} className={secondaryButton}>
            Zurück
          </button>
        ) : (
          exam.updatedAt && (
            <button type="button" onClick={() => void discard()} className={dangerButton}>
              <Trash2 size={17} aria-hidden="true" /> Entwurf löschen
            </button>
          )
        )}
        <span className="flex-1" />
        {step < steps.length - 1 ? (
          step !== 3 && (
            <button type="button" disabled={!canGo} onClick={() => void go(step + 1)} className={primaryButton}>
              Weiter
            </button>
          )
        ) : (
          <button type="button" disabled={busy || !canGo} onClick={() => void finish()} className={primaryButton}>
            {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />} Lernpfad erstellen
          </button>
        )}
      </div>
    </>
  )
}

type StepProps = { exam: ExamRecord; change: (patch: Partial<ExamRecord>) => void }

function Question({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="mb-5">
      <h2 className="text-[1.6rem] leading-tight font-light tracking-tight lg:text-[2rem]">{children}</h2>
      {hint && <p className="mt-1.5 text-muted">{hint}</p>}
    </div>
  )
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`pressable h-10 rounded-full px-4 text-small font-medium ${selected ? 'btn-accent' : 'chip-ring bg-fill text-fg'}`}
    >
      {children}
    </button>
  )
}

function SubjectStep({ exam, change }: StepProps) {
  return (
    <>
      <Question>Für welches Fach lernst du?</Question>
      <div className="flex flex-wrap gap-2">
        {commonSubjects.map((subject) => (
          <Chip key={subject} selected={exam.subject === subject} onClick={() => change({ subject })}>
            {subject}
          </Chip>
        ))}
      </div>
      <label className="mt-5 block">
        <span className="mb-1.5 block px-1 text-small text-muted">Fach</span>
        <input value={exam.subject} onChange={(event) => change({ subject: event.target.value })} maxLength={60} className={`${textInput} w-full`} placeholder="z. B. Mathe" />
      </label>
      <label className="mt-3 block">
        <span className="mb-1.5 block px-1 text-small text-muted">Worum geht es? (optional)</span>
        <input
          value={exam.title}
          onChange={(event) => change({ title: event.target.value })}
          maxLength={120}
          className={`${textInput} w-full`}
          placeholder="z. B. Lineare Funktionen"
        />
      </label>
    </>
  )
}

function DateStep({ exam, change, today }: StepProps & { today: DayKey }) {
  return (
    <>
      <Question hint="Der Plan verteilt die Lerneinheiten bis zum Tag davor.">Wann ist die Prüfung?</Question>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="date"
          min={today}
          value={exam.examDay ?? ''}
          onChange={(event) => change({ examDay: event.target.value || null })}
          className={`${textInput} w-auto min-w-44`}
          aria-label="Datum der Prüfung"
        />
        <Chip selected={exam.examDay === null} onClick={() => change({ examDay: null })}>
          Noch kein Termin
        </Chip>
      </div>
      <h3 className="mt-7 mb-3 font-semibold">Was für eine Prüfung?</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {examKinds.map((kind) => (
          <button
            key={kind.kind}
            type="button"
            aria-pressed={exam.kind === kind.kind}
            onClick={() => change({ kind: kind.kind })}
            className={`pressable rounded-2xl p-3.5 text-left ${exam.kind === kind.kind ? 'btn-accent' : 'chip-ring bg-fill'}`}
          >
            <span className="block font-semibold">{kind.label}</span>
            <span className={`text-small ${exam.kind === kind.kind ? 'text-white/75' : 'text-muted'}`}>{kind.detail}</span>
          </button>
        ))}
      </div>
    </>
  )
}

function GoalStep({ exam, change, schoolYear }: StepProps & { schoolYear: number | null }) {
  const [year, setYear] = useState(schoolYear)
  const max = exam.scale === 'grade' ? 6 : 15
  const min = exam.scale === 'grade' ? 1 : 0
  return (
    <>
      <Question hint="Daran misst Daily, wie bereit du bist.">Welche Note willst du?</Question>
      <Segmented
        name="exam-scale"
        legend="Notensystem"
        options={[
          { value: 'grade', label: 'Noten 1–6' },
          { value: 'points', label: 'Punkte 0–15' },
        ]}
        value={exam.scale}
        onChange={(scale) => change({ scale, goal: exam.goal === null ? null : scale === 'grade' ? 2 : 11 })}
      />
      <div className="mt-5 flex flex-wrap items-center gap-4">
        {exam.goal === null ? (
          <button type="button" onClick={() => change({ goal: exam.scale === 'grade' ? 2 : 11 })} className={secondaryButton}>
            Ziel setzen
          </button>
        ) : (
          <>
            <Stepper value={exam.goal} min={min} max={max} onChange={(goal) => change({ goal })} label="Zielnote" />
            <span className="text-muted">{goalText(exam.goal, exam.scale)}</span>
          </>
        )}
        <Chip selected={exam.goal === null} onClick={() => change({ goal: null })}>
          Ohne Ziel
        </Chip>
      </div>
      <h3 className="mt-7 mb-1 font-semibold">Klassenstufe</h3>
      <p className="mb-3 text-small text-muted">Damit Erklärungen und Aufgaben zu deinem Stand passen. Gilt für alle Prüfungen.</p>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 9 }, (_, index) => index + 5).map((value) => (
          <Chip
            key={value}
            selected={year === value}
            onClick={() => {
              setYear(value)
              void saveSetting(store, 'schoolYear', value)
            }}
          >
            {value}
          </Chip>
        ))}
      </div>
    </>
  )
}

function MaterialStep({ exam, change, schoolYear, onDone }: StepProps & { schoolYear: number | null; onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const online = supabase !== null

  async function analyze() {
    setBusy(true)
    setError(null)
    const prepared = await prepareMaterial(files)
    if (prepared.error) {
      setError(prepared.error)
      setBusy(false)
      return
    }
    const result = await analyzeMaterial(exam.id, examMeta(exam, schoolYear), prepared.files, text)
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    const known = new Set(exam.topics.map((topic) => topic.title.toLowerCase()))
    const added: ExamTopic[] = result.pack.topics.filter((topic) => !known.has(topic.title.toLowerCase())).map((topic) => ({ title: topic.title, source: 'material' }))
    await db.studyPacks.put({ ...result.pack, updatedAt: new Date().toISOString(), deleted: false })
    change({ topics: [...exam.topics, ...added].slice(0, 12) })
    onDone()
  }

  return (
    <>
      <Question hint="Fotos vom Heft oder der Tafel, Arbeitsblätter als PDF oder eingefügter Text. Daraus schreibt die KI deinen Lernzettel; die Dateien selbst werden nicht gespeichert.">
        Hast du Material?
      </Question>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/*,application/pdf"
        className="sr-only"
        onChange={(event) => {
          setFiles((before) => [...before, ...Array.from(event.target.files ?? [])].slice(0, 12))
          event.target.value = ''
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="pressable flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-rule bg-fill/50 px-4 py-7 text-center"
      >
        <ImagePlus size={26} className="text-accent" aria-hidden="true" />
        <span className="font-semibold">Fotos oder PDFs auswählen</span>
        <span className="text-small text-muted">bis zu 12 Dateien, zusammen höchstens 12 MB</span>
      </button>
      {files.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="chip-ring flex items-center gap-1.5 rounded-full bg-fill py-1 pr-1 pl-3 text-small">
              <FileText size={14} className="text-muted" aria-hidden="true" />
              <span className="max-w-44 truncate">{file.name}</span>
              <button
                type="button"
                aria-label={`${file.name} entfernen`}
                onClick={() => setFiles(files.filter((_, other) => other !== index))}
                className="pressable grid size-6 place-items-center rounded-full"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="mt-4 block">
        <span className="mb-1.5 block px-1 text-small text-muted">Oder Text einfügen</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={60000}
          rows={5}
          className={`${textInput} h-auto w-full py-2.5`}
          placeholder="Hefteintrag, Stichpunkte, Buchseite …"
        />
      </label>
      {!online && <p className="mt-3 text-small text-muted">Ohne Anmeldung gibt es keine KI. Du kannst die Themen im nächsten Schritt selbst eintragen.</p>}
      {error && (
        <p role="alert" className="mt-3 text-small text-redpen">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" disabled={busy || !online || (files.length === 0 && text.trim() === '')} onClick={() => void analyze()} className={primaryButton}>
          {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}
          {busy ? 'Liest dein Material …' : 'Material auswerten'}
        </button>
        <button type="button" disabled={busy} onClick={onDone} className={secondaryButton}>
          Ohne Material weiter
        </button>
      </div>
      {busy && <p className="mt-3 text-small text-muted">Das dauert meist 20 bis 60 Sekunden.</p>}
    </>
  )
}

function TopicsStep({ exam, change, schoolYear }: StepProps & { schoolYear: number | null }) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function add(titles: string[], source: ExamTopic['source']) {
    const known = new Set(exam.topics.map((topic) => topic.title.toLowerCase()))
    const fresh = titles.map((title) => title.trim()).filter((title) => title && !known.has(title.toLowerCase()))
    change({ topics: [...exam.topics, ...fresh.map((title) => ({ title, source }))].slice(0, 12) })
  }

  async function suggest() {
    setBusy(true)
    setError(null)
    const result = await suggestTopics(examMeta(exam, schoolYear), draft)
    setBusy(false)
    if (result.ok) add(result.topics, 'ai')
    else setError(result.error)
  }

  return (
    <>
      <Question hint="Je genauer, desto besser passen Lernkarten und Fragen. 3 bis 8 Themen sind ideal.">Welche Themen kommen dran?</Question>
      <ul className="flex flex-col gap-2">
        {exam.topics.map((topic, index) => (
          <li key={topic.title} className="chip-ring flex items-center gap-3 rounded-2xl bg-fill py-2 pr-2 pl-4">
            <span className="num-display w-5 text-muted">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{topic.title}</span>
            {topic.source !== 'user' && <span className="text-caption text-muted">{topic.source === 'material' ? 'aus Material' : 'Vorschlag'}</span>}
            <button
              type="button"
              aria-label={`${topic.title} entfernen`}
              onClick={() => change({ topics: exam.topics.filter((_, other) => other !== index) })}
              className="pressable grid size-8 place-items-center rounded-full text-muted"
            >
              <X size={16} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          add([draft], 'user')
          setDraft('')
        }}
      >
        <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={100} className={`${textInput} min-w-0 flex-1`} placeholder="Thema hinzufügen" />
        <button type="submit" disabled={draft.trim() === ''} className={secondaryButton}>
          Hinzufügen
        </button>
      </form>
      {supabase && (
        <button type="button" disabled={busy || exam.topics.length >= 12} onClick={() => void suggest()} className={`${secondaryButton} mt-4`}>
          {busy ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />} Themen vorschlagen
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-small text-redpen">
          {error}
        </p>
      )}
    </>
  )
}

function PlanStep({ exam, today, sessions, setSessions }: { exam: ExamRecord; today: DayKey; sessions: number; setSessions: (value: number) => void }) {
  const plan = buildPlan({ examId: exam.id, today, examDay: exam.examDay, topics: exam.topics.map((topic) => topic.title), sessions })
  const days = sessionDays(today, exam.examDay, sessions)
  return (
    <>
      <Question hint="Jede Einheit dauert etwa 15 bis 25 Minuten und endet mit einer Boss-Runde.">Dein Lernplan</Question>
      <div className="flex items-center gap-4">
        <Stepper value={sessions} min={1} max={21} onChange={setSessions} label="Lerneinheiten" />
        <span className="text-muted">{sessions === 1 ? 'Lerneinheit' : 'Lerneinheiten'}</span>
      </div>
      <ol className="mt-5 flex flex-col gap-2">
        {plan.map((session) => {
          const minutes = session.nodes.reduce((sum, node) => sum + nodeMinutes[node.type], 0)
          return (
            <li key={session.index} className="chip-ring flex items-center gap-3 rounded-2xl bg-fill px-4 py-3">
              <span className="num-display w-7 text-[1.4rem] text-muted">{session.index + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{stageTitle[session.stage]}</p>
                <p className="text-small text-muted">
                  {formatDay(days[session.index], { weekday: 'short', day: 'numeric', month: 'short' })} · {session.nodes.length} Schritte · {minutes} Min.
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </>
  )
}
