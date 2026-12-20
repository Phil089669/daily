import { Layers, Plus, Sparkles } from 'lucide-react'
import { Link } from 'react-router'
import { primaryButton } from '../../components/styles.ts'
import { useLearnData, type ExamSummary } from '../../data/learnHooks.ts'
import type { DayKey } from '../../domain/day.ts'
import { countdownText, examDaysLeft, examKindLabel, subjectTile } from '../../domain/learn.ts'
import type { SchoolItem } from '../../domain/school.ts'
import { QuantBanner } from '../quant/QuantBanner.tsx'
import { ArrowLink, Bar, ReadinessRing } from './ui.tsx'
import { tileStyle } from './tiles.ts'

type Props = { today: DayKey; schoolExams: SchoolItem[] }

/** The learning half of Lernen: exams with their path, cards due, set-ups to finish and Untis exams without a plan. */
export function StudyBoard({ today, schoolExams }: Props) {
  const data = useLearnData()
  if (!data) return <div className="h-48" />
  const [next, ...others] = data.exams
  const planned = new Set([...data.exams.map((entry) => entry.exam.schoolItemId), ...data.drafts.map((exam) => exam.schoolItemId)])
  const unplanned = schoolExams.filter((item) => !planned.has(item.id)).slice(0, 4)

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {next ? <NextExam summary={next} today={today} /> : <Empty />}
      <QuantBanner />

      {(others.length > 0 || data.dueCards > 0) && (
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
          {data.dueCards > 0 && <DueCards count={data.dueCards} />}
          {others.map((summary) => (
            <ExamTile key={summary.exam.id} summary={summary} today={today} />
          ))}
        </div>
      )}

      {(data.drafts.length > 0 || unplanned.length > 0) && (
        <section aria-labelledby="learn-todo-plans" className="card rounded-[1.375rem] p-4">
          <h2 id="learn-todo-plans" className="font-semibold">
            Lernpläne
          </h2>
          <ul className="mt-2 divide-y-[0.5px] divide-rule">
            {data.drafts.map((exam) => (
              <li key={exam.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{exam.subject || 'Neue Prüfung'}</p>
                  <p className="text-small text-muted">Noch nicht fertig eingerichtet</p>
                </div>
                <Link to={`/lernen/neu/${exam.id}`} className="pressable chip-ring rounded-full bg-fill px-3.5 py-1.5 text-small font-semibold">
                  Weiter
                </Link>
              </li>
            ))}
            {unplanned.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.title || item.subject}</p>
                  <p className="text-small text-muted">
                    {countdownText(examDaysLeft({ examDay: item.day }, today))} · aus WebUntis
                  </p>
                </div>
                <Link to={`/lernen/neu?item=${encodeURIComponent(item.id)}`} className="pressable btn-accent rounded-full px-3.5 py-1.5 text-small font-semibold">
                  Plan erstellen
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function NextExam({ summary, today }: { summary: ExamSummary; today: DayKey }) {
  const { exam, path, readiness, xp } = summary
  const total = path.nodes.length
  const current = path.current
  return (
    <section aria-label={`Nächste Prüfung: ${exam.subject}`} className="glass-tile relative overflow-hidden rounded-[1.75rem] p-5 lg:p-6" style={tileStyle(subjectTile(exam.subject))}>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-caption font-semibold tracking-wider text-white/75 uppercase">
            {examKindLabel[exam.kind]} · {countdownText(examDaysLeft(exam, today))}
          </p>
          <h2 className="mt-1 truncate text-[1.9rem] leading-tight font-light tracking-tight lg:text-[2.4rem]">{exam.subject}</h2>
          {exam.title && <p className="truncate text-white/75">{exam.title}</p>}
        </div>
        <ArrowLink to={`/lernen/${exam.id}`} label="Lernpfad öffnen" light />
      </div>
      <div className="mt-5 flex items-end gap-5">
        <ReadinessRing value={readiness} size={84} light label={`${Math.round(readiness * 100)} % bereit`} />
        <div className="min-w-0 flex-1">
          <p className="text-small text-white/75">
            {path.doneCount} von {total} Schritten · {xp} XP
          </p>
          <Bar value={total ? path.doneCount / total : 0} light className="mt-2" />
          {current ? (
            <Link
              to={`/lernen/${exam.id}/${encodeURIComponent(current.node.id)}`}
              className="pressable mt-4 inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-white px-5 font-semibold text-[#15161b] shadow-[0_8px_20px_-10px_rgb(0_0_0/0.5)]"
            >
              <span className="truncate">Weiterlernen: {current.node.title}</span>
            </Link>
          ) : (
            <p className="mt-4 font-medium">Alles geschafft. Viel Erfolg!</p>
          )}
        </div>
      </div>
    </section>
  )
}

function ExamTile({ summary, today }: { summary: ExamSummary; today: DayKey }) {
  const { exam, path, readiness } = summary
  return (
    <Link
      to={`/lernen/${exam.id}`}
      className="pressable glass-tile flex w-[15.5rem] shrink-0 snap-start flex-col rounded-[1.375rem] p-4 md:w-auto"
      style={tileStyle(subjectTile(exam.subject))}
    >
      <p className="truncate font-semibold">{exam.subject}</p>
      <p className="truncate text-caption text-white/70">{countdownText(examDaysLeft(exam, today))}</p>
      <p className="num-display mt-4 text-[2.4rem]">
        {Math.round(readiness * 100)}
        <span className="ml-0.5 text-small font-normal tracking-normal text-white/70">% bereit</span>
      </p>
      <Bar value={path.nodes.length ? path.doneCount / path.nodes.length : 0} light className="mt-3" />
      <p className="mt-1.5 text-caption text-white/70">
        {path.doneCount}/{path.nodes.length} Schritte
      </p>
    </Link>
  )
}

function DueCards({ count }: { count: number }) {
  return (
    <Link to="/lernen/karten" className="pressable card flex w-[15.5rem] shrink-0 snap-start flex-col rounded-[1.375rem] p-4 md:w-auto">
      <p className="flex items-center gap-2 font-semibold">
        <span aria-hidden="true" className="chip-ring grid size-7 place-items-center rounded-full bg-fill text-accent">
          <Layers size={14} />
        </span>
        Karteikarten
      </p>
      <p className="mt-0.5 text-caption text-muted">Heute fällig</p>
      <p className="num-display mt-4 text-[2.4rem]">
        {count}
        <span className="ml-1 text-small font-normal tracking-normal text-muted">{count === 1 ? 'Karte' : 'Karten'}</span>
      </p>
      <p className="mt-auto pt-3 text-small font-semibold text-accent">Jetzt wiederholen</p>
    </Link>
  )
}

function Empty() {
  return (
    <section className="card-hero relative overflow-hidden rounded-[1.75rem] p-6 lg:p-8">
      <p className="flex items-center gap-2 text-caption font-semibold tracking-wider text-white/75 uppercase">
        <Sparkles size={14} aria-hidden="true" /> Lernen mit KI
      </p>
      <h2 className="mt-2 max-w-lg text-[1.7rem] leading-tight font-light tracking-tight lg:text-[2.2rem]">Leg deine nächste Prüfung an.</h2>
      <p className="mt-2 max-w-lg text-white/75">
        Fotos vom Heft, Arbeitsblätter als PDF oder einfach die Themen. Daraus entsteht ein Lernpfad bis zum Termin: Lernkarten, Karteikarten, Quiz und eine
        Generalprobe.
      </p>
      <Link to="/lernen/neu" className={`${primaryButton} mt-5 !bg-white ![background-image:none] !text-[#15161b]`}>
        <Plus size={18} aria-hidden="true" /> Prüfung anlegen
      </Link>
    </section>
  )
}
