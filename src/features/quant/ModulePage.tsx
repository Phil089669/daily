import { Link, useParams } from 'react-router'
import { useQuantData } from '../../data/quantData.ts'
import { LessonBody } from './Basics.tsx'
import { Difficulty, ShareBar, StatusDot } from './parts.tsx'
import { typeTag } from './labels.ts'
import { QuantBar, QuantFrame } from './QuantFrame.tsx'

export function ModulePage() {
  const { moduleId = '' } = useParams()
  const data = useQuantData()
  const track = data?.index.tracks.find((t) => t.module.some((m) => m.id === moduleId))
  const mod = track?.module.find((m) => m.id === moduleId)
  const state = data?.stats.moduleState.get(moduleId) ?? 'locked'
  const dueIds = new Set(data?.stats.due.map((d) => d.exerciseId))

  return (
    <QuantFrame>
      <QuantBar back="/quant" path={track ? `${track.titel} · ${moduleId.toUpperCase()}` : 'Quant Lab'} title={mod?.titel ?? ''} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="q-glass min-w-0 px-4 py-5 md:px-7">{mod?.lektion ? <LessonBody moduleId={moduleId} /> : <p className="text-[var(--q-muted)]">Für dieses Modul gibt es noch keine Lektion.</p>}</div>
        {mod && data && mod.uebungen.length > 0 && (
          <section aria-labelledby="m-ex" className="q-glass overflow-hidden lg:sticky lg:top-4">
            <div className="px-4 pt-4 pb-3">
              <h2 id="m-ex" className="q-label mb-2">
                Übungen · {mod.uebungen.length}
              </h2>
              <ShareBar share={data.stats.moduleShare.get(mod.id) ?? 0} />
              {state === 'locked' && <p className="mt-2 text-[0.8125rem] text-[var(--q-muted)]">Gesperrt, bis das Modul davor zu 70 % gelöst ist.</p>}
            </div>
            <ul className="border-t border-[var(--q-edge)]">
              {mod.uebungen.map((ex) => {
                const p = data.progress.get(ex.id)
                const inner = (
                  <>
                    <span className="q-mono w-12 text-[0.6875rem] text-[var(--q-dim)]">{typeTag[ex.typ]}</span>
                    <span className="min-w-0 flex-1 truncate">{ex.titel}</span>
                    <Difficulty level={ex.schwierigkeit} />
                    <StatusDot solved={!!p?.done} due={dueIds.has(ex.id)} locked={state === 'locked'} tried={!!p && !p.done} />
                  </>
                )
                return (
                  <li key={ex.id} className="border-b border-[var(--q-edge)] last:border-b-0">
                    {state === 'locked' ? (
                      <div className="flex min-h-12 items-center gap-3 px-4 opacity-55">{inner}</div>
                    ) : (
                      <Link to={`/quant/uebung/${ex.id}`} className="flex min-h-12 items-center gap-3 px-4 active:bg-white/5">
                        {inner}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </QuantFrame>
  )
}

export default ModulePage
