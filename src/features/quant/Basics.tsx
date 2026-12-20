import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useLesson, useQuantIndex } from '../../data/quantData.ts'
import { basics } from './basics.ts'
import { CodeBlock, Markdown } from './Markdown.tsx'
import { QuantBar, QuantFrame } from './QuantFrame.tsx'

type View = { kind: 'spick' } | { kind: 'lektionen' } | { kind: 'lektion'; id: string; from: 'spick' | 'lektionen' }

/**
 * All basics in one place: a cheat sheet of Python syntax and patterns, and every lesson readable,
 * locked or not. Used as its own page and as the "Grundlagen" sheet next to the code editor.
 */
export function BasicsView({ focusModule }: { focusModule?: string }) {
  const [view, setView] = useState<View>({ kind: 'spick' })
  const [query, setQuery] = useState('')
  const { data: index } = useQuantIndex()

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? basics
          .map((s) => ({ ...s, items: s.titel.toLowerCase().includes(q) ? s.items : s.items.filter((i) => `${i.was} ${i.code}`.toLowerCase().includes(q)) }))
          .filter((s) => s.items.length)
      : basics
    // The section of the current exercise's module first.
    return focusModule ? [...list].sort((a, b) => Number(b.modul === focusModule) - Number(a.modul === focusModule)) : list
  }, [query, focusModule])

  if (view.kind === 'lektion')
    return (
      <div>
        <button type="button" onClick={() => setView({ kind: view.from === 'spick' ? 'spick' : 'lektionen' })} className="q-btn-ghost mb-3 min-h-9! px-3! text-[0.8125rem]">
          <ChevronLeft size={16} />
          Zurück
        </button>
        <LessonBody moduleId={view.id} />
      </div>
    )

  return (
    <div>
      <div role="tablist" className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-[var(--q-edge)] bg-black/30 p-1">
        {(
          [
            ['spick', 'Spickzettel'],
            ['lektionen', 'Alle Lektionen'],
          ] as const
        ).map(([kind, label]) => (
          <button
            key={kind}
            type="button"
            role="tab"
            aria-selected={view.kind === kind}
            onClick={() => setView({ kind })}
            className={`min-h-9 rounded-lg text-[0.875rem] font-medium ${view.kind === kind ? 'bg-[rgb(255_159_74/0.16)] text-[var(--q-amber-2)]' : 'text-[var(--q-muted)]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {view.kind === 'spick' ? (
        <>
          <label className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--q-edge)] bg-black/30 px-3">
            <Search size={16} className="text-[var(--q-dim)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Suchen: split, dict, sort, while …"
              className="min-h-11 w-full bg-transparent text-[0.9375rem] outline-none placeholder:text-[var(--q-dim)]"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          <div className="space-y-5">
            {sections.map((s) => (
              <section key={s.id} aria-labelledby={`b-${s.id}`}>
                <div className="mb-2 flex items-center gap-2">
                  <span aria-hidden="true" className="h-px w-4 bg-[var(--q-amber)]" />
                  <h3 id={`b-${s.id}`} className="flex-1 font-semibold tracking-tight">
                    {s.titel}
                  </h3>
                  {s.modul && (
                    <button type="button" onClick={() => setView({ kind: 'lektion', id: s.modul!, from: 'spick' })} className="q-chip">
                      Lektion {s.modul.toUpperCase()}
                    </button>
                  )}
                </div>
                <div className="space-y-2.5">
                  {s.items.map((item) => (
                    <div key={item.was}>
                      <p className="mb-1 text-[0.8125rem] text-[var(--q-muted)]">{item.was}</p>
                      <CodeBlock text={item.code} />
                    </div>
                  ))}
                </div>
              </section>
            ))}
            {!sections.length && <p className="text-[var(--q-muted)]">Nichts gefunden.</p>}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          {index?.tracks
            .filter((t) => t.module.some((m) => m.lektion))
            .map((t) => (
              <section key={t.id}>
                <p className="q-label mb-1.5">
                  {t.id} · {t.titel}
                </p>
                <ul className="overflow-hidden rounded-xl border border-[var(--q-edge)]">
                  {t.module
                    .filter((m) => m.lektion)
                    .map((m) => (
                      <li key={m.id} className="border-b border-[var(--q-edge)] last:border-b-0">
                        <button type="button" onClick={() => setView({ kind: 'lektion', id: m.id, from: 'lektionen' })} className="flex min-h-11 w-full items-center gap-3 px-3.5 text-left active:bg-white/5">
                          <span className="q-mono w-8 text-[0.75rem] text-[var(--q-amber)]">{m.id.toUpperCase()}</span>
                          <span className="min-w-0 flex-1 truncate">{m.titel}</span>
                          <ChevronRight size={15} className="text-[var(--q-dim)]" />
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          {!index && <p className="q-label animate-pulse">Lade …</p>}
        </div>
      )}
    </div>
  )
}

export function LessonBody({ moduleId }: { moduleId: string }) {
  const { data, error } = useLesson(moduleId)
  if (error) return <p className="text-[var(--q-bad)]">Lektion nicht geladen. Offline? {error}</p>
  if (!data) return <p className="q-label animate-pulse">Lade Lektion …</p>
  return (
    <article>
      <p className="q-label">Lektion {data.id.toUpperCase()}</p>
      <h2 className="mt-0.5 mb-3 text-[1.3rem] leading-tight font-semibold tracking-tight">{data.titel}</h2>
      <Markdown source={data.markdown} />
    </article>
  )
}

export function BasicsPage() {
  return (
    <QuantFrame>
      <QuantBar back="/quant" path="Quant Lab · Nachschlagen" title="Grundlagen" />
      <div className="q-glass px-4 py-4 md:px-6">
        <BasicsView />
      </div>
    </QuantFrame>
  )
}

export default BasicsPage
