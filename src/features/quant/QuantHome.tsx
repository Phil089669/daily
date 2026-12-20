import { ArrowRight, BookOpen, FlaskConical, Play, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useQuantData, type QuantData } from '../../data/quantData.ts'
import { useToday } from '../../hooks/useToday.ts'
import type { QuantModule, QuantTrack } from '../../domain/quant.ts'
import { ActivityTape, Difficulty, ShareBar, StatusDot } from './parts.tsx'
import { stateText, typeTag } from './labels.ts'
import { Figure, QuantBar, QuantFrame } from './QuantFrame.tsx'
import { SkillGraph } from './SkillGraph.tsx'

const TRACK_KEY = 'quant-track'

export function QuantHome() {
  const data = useQuantData()
  return <QuantFrame>{data ? <Home data={data} /> : <Loading />}</QuantFrame>
}

function Loading() {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <p className="q-label animate-pulse">Lade Quant Lab …</p>
    </div>
  )
}

function Home({ data }: { data: QuantData }) {
  const { index, stats } = data
  const today = useToday(data.dayStart)
  const total = index.tracks.reduce((sum, t) => sum + t.module.reduce((s, m) => s + m.uebungen.length, 0), 0)
  const [trackId, setTrackId] = useState(() => sessionStorage.getItem(TRACK_KEY) ?? stats.next?.track.id ?? index.tracks[0].id)
  const track = index.tracks.find((t) => t.id === trackId) ?? index.tracks[0]
  const [moduleId, setModuleId] = useState<string | null>(null)
  const fallback = track.module.find((m) => stats.moduleState.get(m.id) === 'open') ?? track.module[0]
  const mod = track.module.find((m) => m.id === moduleId) ?? fallback

  const pickTrack = (id: string) => {
    sessionStorage.setItem(TRACK_KEY, id)
    setTrackId(id)
    setModuleId(null)
  }

  return (
    <div className="pb-6">
      <QuantBar
        path="Quant Lab · Ziel Jane Street / Citadel"
        title="Quant Lab"
        action={
          <Link to="/quant/grundlagen" className="q-btn-ghost min-h-10! px-3.5! text-[0.8125rem]">
            <BookOpen size={16} />
            Grundlagen
          </Link>
        }
      />

      {/* Ticker row */}
      <section aria-label="Kennzahlen" className="q-glass grid grid-cols-3 gap-x-4 gap-y-4 px-4 py-3.5 sm:grid-cols-5">
        <Figure label="Streak" value={stats.streak} unit="Tage" tone={stats.streak > 0 ? 'amber' : undefined} />
        <Figure label="Heute" value={stats.solvedToday} unit="gelöst" tone={stats.solvedToday > 0 ? 'ok' : undefined} />
        <Figure label="Fällig" value={stats.due.length} unit="Wdh." tone={stats.due.length ? 'amber' : undefined} />
        <Figure label="XP" value={stats.xp.toLocaleString('de-DE')} />
        <Figure label="Gelöst" value={`${stats.solved.size}/${total}`} />
      </section>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <NextUp data={data} />

          {/* Path switcher + skill graph */}
          <section aria-label="Skill-Karte" className="q-glass overflow-hidden">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pt-3 pb-1">
              {index.tracks.map((t) => (
                <TrackChip key={t.id} track={t} share={stats.trackShare.get(t.id) ?? 0} active={t.id === track.id} onClick={() => pickTrack(t.id)} />
              ))}
            </div>
            <div className="px-1 pb-2">
              <SkillGraph
                track={track}
                share={stats.trackShare.get(track.id) ?? 0}
                moduleShare={stats.moduleShare}
                moduleState={stats.moduleState}
                selected={mod.id}
                onSelect={setModuleId}
              />
            </div>
            {!track.freigeschaltet && <p className="q-mono border-t border-[var(--q-edge)] px-4 py-2.5 text-[0.75rem] text-[var(--q-muted)]">Gesperrt: {track.hinweis}</p>}
          </section>
        </div>

        <div className="min-w-0 space-y-3">
          <ModulePanel data={data} track={track} mod={mod} />

          {stats.due.length > 0 && <DueList data={data} />}

          <section aria-labelledby="q-activity" className="q-glass px-4 py-3.5">
            <div className="mb-2.5 flex items-baseline justify-between">
              <h2 id="q-activity" className="q-label">
                Aktivität · 14 Wochen
              </h2>
              <span className="q-mono text-[0.75rem] text-[var(--q-muted)]">{[...stats.perDay.values()].reduce((a, b) => a + b, 0)} Lösungen</span>
            </div>
            <ActivityTape perDay={stats.perDay} today={today} />
          </section>

          <p className="q-mono px-1 text-[0.6875rem] leading-relaxed text-[var(--q-dim)]">
            Regel aus Masterplan: Jede Lösung schreibst du selbst, ohne KI. Die App zeigt nie eine Lösung. Python läuft direkt im Browser, am PC wie
            am Handy; der Fortschritt synchronisiert.
          </p>
        </div>
      </div>
    </div>
  )
}

function TrackChip({ track, share, active, onClick }: { track: QuantTrack; share: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`q-mono flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[0.75rem] transition-colors ${
        active ? 'border-[var(--q-amber)] bg-[rgb(255_159_74/0.14)] text-[var(--q-amber-2)]' : 'border-[var(--q-edge)] text-[var(--q-muted)]'
      }`}
    >
      <span className="font-semibold">{track.id}</span>
      <span className="max-w-28 truncate">{track.titel}</span>
      <span className={active ? 'text-[var(--q-amber)]' : 'text-[var(--q-dim)]'}>{Math.round(share * 100)}%</span>
    </button>
  )
}

function NextUp({ data }: { data: QuantData }) {
  const next = data.stats.next
  if (!next)
    return (
      <section className="q-glass px-4 py-4">
        <p className="q-label">Nächste Aufgabe</p>
        <p className="mt-1 text-[var(--q-muted)]">Alles Freigeschaltete ist gelöst. Stark. Wiederholungen halten es frisch.</p>
      </section>
    )
  const { track, module, exercise } = next
  return (
    <section aria-labelledby="q-next" className="q-glass relative overflow-hidden px-4 py-4">
      <div aria-hidden="true" className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-[radial-gradient(circle,rgb(255_159_74/0.25),transparent_70%)]" />
      <p className="q-label">
        Nächste Aufgabe · {track.id} / {module.id.toUpperCase()} · {typeTag[exercise.typ]}
      </p>
      <h2 id="q-next" className="mt-1 text-[1.2rem] leading-snug font-semibold tracking-tight">
        {exercise.titel}
      </h2>
      <div className="mt-1.5 flex items-center gap-3 text-[0.8125rem] text-[var(--q-muted)]">
        <span className="truncate">{module.titel}</span>
        <Difficulty level={exercise.schwierigkeit} />
      </div>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <Link to={`/quant/uebung/${exercise.id}`} className="q-btn">
          <Play size={16} fill="currentColor" />
          Starten
        </Link>
        {module.lektion && (
          <Link to={`/quant/modul/${module.id}`} className="q-btn-ghost">
            <BookOpen size={16} />
            Lektion
          </Link>
        )}
      </div>
    </section>
  )
}

function ModulePanel({ data, track, mod }: { data: QuantData; track: QuantTrack; mod: QuantModule }) {
  const { stats, progress } = data
  const state = stats.moduleState.get(mod.id) ?? 'locked'
  const dueIds = new Set(stats.due.map((d) => d.exerciseId))
  return (
    <section aria-labelledby="q-module" className="q-glass overflow-hidden">
      <div className="px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="q-label">
              {track.titel} · {mod.id.toUpperCase()}
            </p>
            <h2 id="q-module" className="mt-0.5 text-[1.1rem] leading-snug font-semibold tracking-tight">
              {mod.titel}
            </h2>
          </div>
          <span className="q-chip shrink-0">{stateText[state]}</span>
        </div>
        {mod.skills.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {mod.skills.map((s) => (
              <span key={s} className="rounded-md border border-[var(--q-edge)] px-2 py-0.5 text-[0.75rem] text-[var(--q-muted)]">
                {s}
              </span>
            ))}
          </div>
        )}
        {mod.uebungen.length > 0 && (
          <div className="mt-3">
            <ShareBar share={stats.moduleShare.get(mod.id) ?? 0} />
          </div>
        )}
        {state === 'locked' && track.freigeschaltet && (
          <p className="mt-2.5 text-[0.8125rem] text-[var(--q-muted)]">Öffnet bei 70 % im Modul davor. Die Lektion kannst du schon jetzt lesen.</p>
        )}
        {mod.lektion && (
          <Link to={`/quant/modul/${mod.id}`} className="q-btn-ghost mt-3 w-full">
            <BookOpen size={16} />
            Lektion lesen
          </Link>
        )}
        {state === 'soon' && <p className="mt-2.5 text-[0.8125rem] text-[var(--q-muted)]">Inhalte für dieses Modul werden in Masterplan noch geschrieben.</p>}
      </div>
      {mod.uebungen.length > 0 && (
        <ul className="border-t border-[var(--q-edge)]">
          {mod.uebungen.map((ex, i) => {
            const p = progress.get(ex.id)
            const locked = state === 'locked'
            const row = (
              <>
                <span className="q-mono w-6 text-[0.75rem] text-[var(--q-dim)]">{String(i + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1 truncate text-[0.9375rem]">{ex.titel}</span>
                <span className="q-mono hidden text-[0.6875rem] text-[var(--q-dim)] sm:inline">{typeTag[ex.typ]}</span>
                <Difficulty level={ex.schwierigkeit} />
                <StatusDot solved={!!p?.done} due={dueIds.has(ex.id)} locked={locked} tried={!!p && !p.done} />
              </>
            )
            return (
              <li key={ex.id} className="border-b border-[var(--q-edge)] last:border-b-0">
                {locked ? (
                  <div className="flex min-h-12 items-center gap-3 px-4 opacity-55">{row}</div>
                ) : (
                  <Link to={`/quant/uebung/${ex.id}`} className="flex min-h-12 items-center gap-3 px-4 active:bg-white/5">
                    {row}
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function DueList({ data }: { data: QuantData }) {
  const titles = new Map(data.index.tracks.flatMap((t) => t.module.flatMap((m) => m.uebungen.map((e) => [e.id, e.titel] as const))))
  return (
    <section aria-labelledby="q-due" className="q-glass overflow-hidden">
      <div className="flex items-center gap-2 px-4 pt-3.5 pb-2">
        <RotateCcw size={15} className="text-[var(--q-amber)]" />
        <h2 id="q-due" className="q-label flex-1">
          Wiederholung fällig · {data.stats.due.length}
        </h2>
        <FlaskConical size={14} className="text-[var(--q-dim)]" />
      </div>
      <ul>
        {data.stats.due.slice(0, 6).map((d) => (
          <li key={d.exerciseId} className="border-t border-[var(--q-edge)]">
            <Link to={`/quant/uebung/${d.exerciseId}`} className="flex min-h-11 items-center gap-3 px-4 active:bg-white/5">
              <span className="q-mono text-[0.75rem] text-[var(--q-amber)]">{d.exerciseId.toUpperCase()}</span>
              <span className="min-w-0 flex-1 truncate text-[0.9375rem]">{titles.get(d.exerciseId) ?? d.exerciseId}</span>
              <span className="q-mono text-[0.6875rem] text-[var(--q-dim)]">Stufe {d.stage}</span>
              <ArrowRight size={14} className="text-[var(--q-dim)]" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default QuantHome
