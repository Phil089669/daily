import { ChevronRight, Play, Sigma } from 'lucide-react'
import { Link } from 'react-router'
import { widgetAction } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import { useQuantData } from '../../data/quantData.ts'
import { typeTag } from './labels.ts'

/** Today's Quant Lab line: streak, solved today, reviews due, and the next exercise one tap away. */
export function QuantWidget() {
  const data = useQuantData()
  if (!data) return null
  const { stats } = data
  const titleOf = (id: string) => data.index.tracks.flatMap((t) => t.module.flatMap((m) => m.uebungen)).find((e) => e.id === id)?.titel ?? id
  const due = stats.due[0]
  const next = due
    ? { id: due.exerciseId, label: `Wiederholung · ${due.exerciseId.toUpperCase()}`, title: titleOf(due.exerciseId) }
    : stats.next
      ? { id: stats.next.exercise.id, label: `${stats.next.module.id.toUpperCase()} · ${typeTag[stats.next.exercise.typ]}`, title: stats.next.exercise.titel }
      : null
  const done = stats.solvedToday > 0
  return (
    <Widget
      id="quant-widget"
      title="Quant Lab"
      icon={Sigma}
      color="var(--sys-orange)"
      action={
        <Link to="/quant" className={`${widgetAction} inline-flex shrink-0 items-center`}>
          Öffnen
          <ChevronRight size={15} />
        </Link>
      }
    >
      <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
        <Cell label="Streak" value={`${stats.streak} T`} />
        <Cell label="Heute" value={String(stats.solvedToday)} accent={done} />
        <Cell label="Fällig" value={String(stats.due.length)} />
      </div>
      <p className="mt-3 text-small text-muted">{done ? 'Heute schon eine Übung ohne KI gelöst. Stark.' : 'Heute noch keine Übung gelöst. Eine reicht für den Streak.'}</p>
      {next && (
        <Link to={`/quant/uebung/${next.id}`} className="row-press mt-3 flex min-h-12 items-center gap-3 rounded-2xl bg-fill px-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ff9f4a] text-[#1a0f06]">
            <Play size={14} fill="currentColor" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[0.6875rem] tracking-wider text-muted uppercase">{next.label}</span>
            <span className="block truncate font-medium">{next.title}</span>
          </span>
          <ChevronRight size={16} className="text-muted" />
        </Link>
      )}
    </Widget>
  )
}

function Cell({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <p className="text-[0.6875rem] tracking-wider text-muted uppercase">{label}</p>
      <p className={`text-[1.35rem] leading-tight font-light ${accent ? 'text-ink' : ''}`}>{value}</p>
    </div>
  )
}
