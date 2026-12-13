import { Check, ChevronRight, FileCheck2, Layers, Loader2, NotebookText, Play, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { dangerButton, primaryButton, secondaryButton } from '../../components/styles.ts'
import { useHabitData } from '../../data/hooks.ts'
import { store } from '../../data/instance.ts'
import { deleteExam, examMeta, nodeSpec } from '../../data/learnActions.ts'
import { useBuildState, buildMissing } from '../../data/learnBuilder.ts'
import { useExam, type ExamBundle } from '../../data/learnHooks.ts'
import { supabase } from '../../data/supabase.ts'
import { formatDay, type DayKey } from '../../domain/day.ts'
import {
  countdownText,
  examDaysLeft,
  examKindLabel,
  goalText,
  mockNodeId,
  nodeMinutes,
  nodeTypeLabel,
  predictedGrade,
  sessionTile,
  stageTitle,
  subjectTile,
  tileColor,
  type PlanNode,
} from '../../domain/learn.ts'
import { useToday } from '../../hooks/useToday.ts'
import { nodeIcons } from './nodes.ts'
import { Bar, ReadinessRing, RichText } from './ui.tsx'
import { tileStyle } from './tiles.ts'

export function PathPage() {
  const { examId } = useParams()
  const data = useHabitData()
  const bundle = useExam(examId)
  const today = useToday(data?.settings.dayStartMinutes, data?.settings.timeZone)
  if (bundle === null) {
    return (
      <>
        <PageHeader title="Lernpfad" back="/lernen" />
        <p className="text-muted">Diese Prüfung gibt es nicht mehr.</p>
      </>
    )
  }
  if (!data || !bundle) return null
  return <Path bundle={bundle} today={today} schoolYear={data.settings.schoolYear} />
}

/** Sideways offset of the n-th node, so the path winds like a river. */
const sway = [0, 1, 1.4, 1, 0, -1, -1.4, -1]

function Path({ bundle, today, schoolYear }: { bundle: ExamBundle; today: DayKey; schoolYear: number | null }) {
  const navigate = useNavigate()
  const { exam, path, readiness, mastery, xp, pack, due } = bundle
  const build = useBuildState()
  const [skipTo, setSkipTo] = useState<PlanNode | null>(null)
  const [sheet, setSheet] = useState<'notes' | 'ready' | 'delete' | null>(null)
  const current = path.current

  // Keep the session at hand built, and the next one too, so nothing waits when you get there.
  useEffect(() => {
    if (!supabase || !current) return
    const sessions = exam.plan.slice(current.session.index, current.session.index + 2)
    const specs = sessions.flatMap((session) => session.nodes.flatMap((node) => nodeSpec(node, session) ?? []))
    void buildMissing(exam.id, examMeta(exam, schoolYear), specs)
  }, [exam, current, schoolYear])

  const tile = subjectTile(exam.subject)
  const grade = exam.goal !== null ? predictedGrade(readiness, exam.scale) : null
  const open = (node: PlanNode) => navigate(`/lernen/${exam.id}/${encodeURIComponent(node.id)}`)
  let position = 0

  return (
    <>
      <PageHeader title={exam.subject} back="/lernen" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)] lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="glass-tile rounded-[1.75rem] p-5 lg:p-6" style={tileStyle(tile)}>
            <p className="text-caption font-semibold tracking-wider text-white/75 uppercase">
              {examKindLabel[exam.kind]} · {countdownText(examDaysLeft(exam, today))}
              {exam.examDay ? ` · ${formatDay(exam.examDay, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
            </p>
            <h1 className="mt-1 text-[1.9rem] leading-tight font-light tracking-tight lg:text-[2.5rem]">{exam.title || exam.subject}</h1>
            <div className="mt-5 flex items-center gap-5">
              <button type="button" onClick={() => setSheet('ready')} className="pressable rounded-full" aria-label="Wie die Bereitschaft berechnet wird">
                <ReadinessRing value={readiness} size={92} light />
              </button>
              <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3">
                <div>
                  <dt className="text-caption text-white/70">Schritte</dt>
                  <dd className="num-display text-[1.6rem]">
                    {path.doneCount}
                    <span className="text-small tracking-normal text-white/70">/{path.nodes.length}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-white/70">XP</dt>
                  <dd className="num-display text-[1.6rem]">{xp}</dd>
                </div>
                {grade !== null && (
                  <div className="col-span-2">
                    <dt className="text-caption text-white/70">Stand heute · Ziel {goalText(exam.goal, exam.scale)}</dt>
                    <dd className="font-medium">etwa {goalText(grade, exam.scale)}</dd>
                  </div>
                )}
              </dl>
            </div>
            {current && (
              <button
                type="button"
                onClick={() => open(current.node)}
                className="pressable mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white font-semibold text-[#15161b] shadow-[0_8px_20px_-10px_rgb(0_0_0/0.5)]"
              >
                <Play size={17} aria-hidden="true" className="fill-current" /> {path.doneCount === 0 ? 'Loslegen' : 'Weiterlernen'}
              </button>
            )}
          </section>

          {exam.plan.map((session) => {
            const color = tileColor(sessionTile(session.index))
            const sessionDone = session.nodes.every((node) => bundle.progress.get(node.id)?.done)
            return (
              <section key={session.index} aria-labelledby={`session-${session.index}`} className="card rounded-[1.75rem] px-4 pt-4 pb-6">
                <header className="flex items-center gap-3">
                  <span className="glass-tile grid size-10 shrink-0 place-items-center rounded-full text-small font-semibold" style={tileStyle(sessionTile(session.index))}>
                    {sessionDone ? <Check size={18} strokeWidth={2.6} /> : session.index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 id={`session-${session.index}`} className="truncate font-semibold">
                      {stageTitle[session.stage]}
                    </h2>
                    <p className="text-small text-muted">
                      {session.day ? formatDay(session.day, { weekday: 'long', day: 'numeric', month: 'long' }) : ''} ·{' '}
                      {session.nodes.reduce((sum, node) => sum + nodeMinutes[node.type], 0)} Min.
                    </p>
                  </div>
                </header>
                <ol className="mt-5 flex flex-col items-center gap-4">
                  {session.nodes.map((node) => {
                    const done = bundle.progress.get(node.id)?.done === true
                    const isCurrent = current?.node.id === node.id
                    const Icon = nodeIcons[node.type]
                    const offset = sway[position++ % sway.length]
                    const building = build.building.has(node.id)
                    const failed = build.errors.get(node.id)
                    return (
                      <li key={node.id} className="flex w-full justify-center" style={{ transform: `translateX(${offset * 2.6}rem)` }}>
                        <button
                          type="button"
                          onClick={() => (done || isCurrent ? open(node) : setSkipTo(node))}
                          className="pressable group flex w-44 flex-col items-center gap-1.5 text-center"
                          aria-label={`${nodeTypeLabel[node.type]}: ${node.title}${done ? ', erledigt' : isCurrent ? ', jetzt dran' : ''}`}
                        >
                          <span
                            className={`relative grid place-items-center rounded-full transition-transform ${isCurrent ? 'size-18' : 'size-14'} ${done ? 'text-white' : isCurrent ? 'text-white' : 'chip-ring bg-fill text-muted'}`}
                            style={
                              done || isCurrent
                                ? {
                                    background: `radial-gradient(120% 90% at 20% 10%, rgb(255 255 255 / 0.3), transparent 60%), ${color}`,
                                    boxShadow: isCurrent ? `0 0 0 6px color-mix(in srgb, ${color} 25%, transparent), 0 12px 26px -10px ${color}` : undefined,
                                  }
                                : undefined
                            }
                          >
                            {done ? <Check size={24} strokeWidth={2.6} /> : <Icon size={isCurrent ? 28 : 22} strokeWidth={2} />}
                            {!done && building && (
                              <Loader2 size={16} className="absolute -top-1 -right-1 animate-spin rounded-full bg-paper text-accent" aria-label="wird erstellt" />
                            )}
                            {!done && !building && failed && (
                              <TriangleAlert size={16} className="absolute -top-1 -right-1 rounded-full bg-paper text-redpen" aria-label={failed} />
                            )}
                          </span>
                          <span className={`line-clamp-2 text-small leading-tight ${isCurrent ? 'font-semibold' : done ? '' : 'text-muted'}`}>{node.title}</span>
                          {isCurrent && (
                            <span className="text-caption text-muted">
                              {nodeTypeLabel[node.type]} · {nodeMinutes[node.type]} Min.
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </section>
            )
          })}
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-6">
          <section aria-labelledby="path-topics" className="card rounded-[1.375rem] p-4">
            <h2 id="path-topics" className="font-semibold">
              Themen
            </h2>
            <ul className="mt-3 flex flex-col gap-3">
              {mastery.map((entry) => (
                <li key={entry.topic}>
                  <div className="flex items-baseline justify-between gap-3 text-small">
                    <span className="truncate">{entry.topic}</span>
                    <span className="shrink-0 text-muted tabular-nums">{Math.round(entry.mastery * 100)} %</span>
                  </div>
                  <Bar value={entry.mastery} className="mt-1.5" />
                </li>
              ))}
            </ul>
          </section>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 xl:grid-cols-2">
            <Link to={`/lernen/${exam.id}/karten`} className="pressable card flex flex-col rounded-[1.375rem] p-4">
              <Layers size={18} className="text-accent" aria-hidden="true" />
              <span className="num-display mt-3 text-[2rem]">{due}</span>
              <span className="text-small text-muted">Karten fällig</span>
            </Link>
            <Link to={`/lernen/${exam.id}/${encodeURIComponent(mockNodeId(exam.id))}`} className="pressable card flex flex-col rounded-[1.375rem] p-4">
              <FileCheck2 size={18} className="text-accent" aria-hidden="true" />
              <span className="mt-3 font-semibold">Probeklausur</span>
              <span className="text-small text-muted">{bundle.progress.get(mockNodeId(exam.id)) ? `Bestes: ${Math.round((bundle.progress.get(mockNodeId(exam.id))?.best ?? 0) * 100)} %` : 'etwa 30 Min.'}</span>
            </Link>
          </div>

          {pack && (
            <button type="button" onClick={() => setSheet('notes')} className="pressable card flex items-center gap-3 rounded-[1.375rem] p-4 text-left">
              <span aria-hidden="true" className="chip-ring grid size-9 place-items-center rounded-full bg-fill text-accent">
                <NotebookText size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Lernzettel</span>
                <span className="line-clamp-2 text-small text-muted">{pack.summary}</span>
              </span>
              <ChevronRight size={18} className="text-muted" aria-hidden="true" />
            </button>
          )}

          <button type="button" onClick={() => setSheet('delete')} className={`${dangerButton} w-full`}>
            <Trash2 size={17} aria-hidden="true" /> Prüfung löschen
          </button>
        </aside>
      </div>

      <Sheet open={skipTo !== null} onClose={() => setSkipTo(null)} title="Vorspringen?">
        <p className="text-muted">Der Pfad baut aufeinander auf. Du kannst trotzdem schon „{skipTo?.title}“ machen.</p>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={() => setSkipTo(null)} className={`${secondaryButton} flex-1`}>
            Abbrechen
          </button>
          <button type="button" onClick={() => skipTo && open(skipTo)} className={`${primaryButton} flex-1`}>
            Vorspringen
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === 'ready'} onClose={() => setSheet(null)} title="So rechnet Daily">
        <p className="text-muted">Die Bereitschaft ist der Durchschnitt über alle Themen. Pro Thema zählen:</p>
        <ul className="mt-3 flex flex-col gap-2">
          <li>
            <b className="font-semibold">50 %</b> Quizfragen der letzten Tage (neuere zählen mehr)
          </li>
          <li>
            <b className="font-semibold">30 %</b> wie gut du die Karteikarten gerade noch weißt
          </li>
          <li>
            <b className="font-semibold">20 %</b> dein bestes Ergebnis in Boss-Runde oder Probeklausur
          </li>
        </ul>
        <Link to={`/lernen/${exam.id}/${encodeURIComponent(mockNodeId(exam.id))}`} className={`${primaryButton} mt-5 w-full`}>
          Probeklausur schreiben
        </Link>
      </Sheet>

      <Sheet open={sheet === 'notes'} onClose={() => setSheet(null)} title="Lernzettel">
        <div className="max-h-[65dvh] overflow-y-auto pr-1">
          {pack && <RichText text={pack.notes || pack.summary} />}
        </div>
      </Sheet>

      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} title="Prüfung löschen?">
        <p className="text-muted">Lernpfad, Fortschritt, Karteikarten und Lernzettel verschwinden auf allen Geräten.</p>
        <button
          type="button"
          onClick={() => void deleteExam(store, exam.id).then(() => navigate('/lernen', { replace: true }))}
          className={`${dangerButton} mt-5 w-full`}
        >
          Endgültig löschen
        </button>
      </Sheet>
    </>
  )
}
