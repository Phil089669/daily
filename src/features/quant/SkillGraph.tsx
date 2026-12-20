import type { KeyboardEvent } from 'react'
import type { ModuleState, QuantTrack } from '../../domain/quant.ts'

type Props = {
  track: QuantTrack
  share: number
  moduleShare: Map<string, number>
  moduleState: Map<string, ModuleState>
  selected: string | null
  onSelect: (moduleId: string) => void
}

const W = 400
const HUB = { x: 200, y: 292 }
// Modules fan out above the hub on two elliptic rings, alternating, so neighbouring labels do not collide.
const RINGS = [
  { rx: 112, ry: 162 },
  { rx: 176, ry: 252 },
]
const FROM = 162
const TO = 18

function position(i: number, n: number) {
  const angle = ((n === 1 ? 90 : FROM - ((FROM - TO) * i) / (n - 1)) * Math.PI) / 180
  const ring = RINGS[n <= 5 ? 1 : i % 2]
  return { x: HUB.x + ring.rx * Math.cos(angle), y: HUB.y - ring.ry * Math.sin(angle) }
}

function bezier(a: { x: number; y: number }, b: { x: number; y: number }) {
  const c1 = { x: a.x + (b.x - a.x) * 0.1, y: a.y - 70 }
  const c2 = { x: b.x, y: b.y + 60 }
  const at = (t: number) => {
    const u = 1 - t
    return {
      x: u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
      y: u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
    }
  }
  return { d: `M${a.x},${a.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`, mid: at(0.58) }
}

const short = (text: string, max = 13) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

const stateLabel: Record<ModuleState, string> = { done: 'gemeistert', open: 'offen', locked: 'gesperrt', soon: 'in Vorbereitung' }

/** The radial skill map of one path: hub with progress ring, branches to its modules. */
export function SkillGraph({ track, share, moduleShare, moduleState, selected, onSelect }: Props) {
  const n = track.module.length
  const ticks = Array.from({ length: 72 }, (_, i) => i)
  const circumference = 2 * Math.PI * 40
  const key = (event: KeyboardEvent, id: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(id)
    }
  }
  return (
    <svg viewBox={`0 0 ${W} 358`} className="block h-auto w-full select-none" role="group" aria-label={`Skill-Karte ${track.titel}`}>
      <defs>
        <radialGradient id="q-hub" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#3a2414" />
          <stop offset="100%" stopColor="#120b07" />
        </radialGradient>
      </defs>

      {/* Big faded path name, as in the reference. */}
      <text x={W / 2} y={212} textAnchor="middle" fontSize={track.bereich.length > 9 ? 46 : 64} fontWeight={800} fill="var(--q-amber)" opacity={0.17} letterSpacing={-1.5}>
        {track.bereich}
      </text>

      {/* Guide arcs */}
      {RINGS.map((ring, i) => (
        <path
          key={i}
          d={`M${HUB.x - ring.rx * 1.02},${HUB.y} A${ring.rx * 1.02},${ring.ry * 1.02} 0 0 1 ${HUB.x + ring.rx * 1.02},${HUB.y}`}
          fill="none"
          stroke="var(--q-line)"
          strokeOpacity={0.35}
          strokeDasharray="2 6"
        />
      ))}

      {track.module.map((mod, i) => {
        const p = position(i, n)
        const state = moduleState.get(mod.id) ?? 'locked'
        const { d, mid } = bezier(HUB, p)
        const lit = state === 'done' || state === 'open'
        return (
          <g key={mod.id}>
            <path d={d} fill="none" stroke={lit ? 'var(--q-amber)' : 'var(--q-dim)'} strokeOpacity={lit ? 0.75 : 0.35} strokeWidth={lit ? 1.2 : 0.8} strokeDasharray={state === 'soon' ? '3 4' : undefined} />
            {lit && (
              <g transform={`translate(${mid.x - 6},${mid.y - 6})`}>
                <rect width={12} height={12} rx={2.5} fill="#1b120b" stroke="var(--q-amber)" strokeWidth={0.9} />
                <text x={6} y={8.6} textAnchor="middle" fontSize={7} fill="var(--q-amber)" fontFamily="var(--q-mono)">
                  {'//'}
                </text>
              </g>
            )}
          </g>
        )
      })}

      {/* Hub */}
      <g>
        {ticks.map((t) => {
          const a = (t / ticks.length) * Math.PI * 2
          const long = t % 6 === 0
          return (
            <line
              key={t}
              x1={HUB.x + Math.cos(a) * 31}
              y1={HUB.y + Math.sin(a) * 31}
              x2={HUB.x + Math.cos(a) * (long ? 36 : 34)}
              y2={HUB.y + Math.sin(a) * (long ? 36 : 34)}
              stroke="var(--q-amber)"
              strokeOpacity={long ? 0.8 : 0.4}
              strokeWidth={0.8}
            />
          )
        })}
        <circle cx={HUB.x} cy={HUB.y} r={40} fill="none" stroke="var(--q-line)" strokeWidth={1} />
        <circle
          cx={HUB.x}
          cy={HUB.y}
          r={40}
          fill="none"
          stroke="var(--q-amber)"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeDasharray={`${circumference * share} ${circumference}`}
          transform={`rotate(-90 ${HUB.x} ${HUB.y})`}
        />
        <circle cx={HUB.x} cy={HUB.y} r={27} fill="url(#q-hub)" stroke="var(--q-amber)" strokeOpacity={0.6} />
        <text x={HUB.x} y={HUB.y - 1} textAnchor="middle" fontSize={17} fontWeight={700} fill="var(--q-amber-2)" fontFamily="var(--q-mono)">
          {track.id}
        </text>
        <text x={HUB.x} y={HUB.y + 13} textAnchor="middle" fontSize={8.5} fill="var(--q-muted)" fontFamily="var(--q-mono)">
          {Math.round(share * 100)}%
        </text>
        <text x={HUB.x} y={HUB.y + 56} textAnchor="middle" fontSize={10} fill="var(--q-muted)" fontFamily="var(--q-mono)">
          {track.titel} · {n} Module
        </text>
      </g>

      {/* Nodes with their labels; the selected one last, so its long label sits on top. */}
      {track.module
        .map((mod, i) => [mod, i] as const)
        .sort(([a], [b]) => Number(a.id === selected) - Number(b.id === selected))
        .map(([mod, i]) => {
        const p = position(i, n)
        const state = moduleState.get(mod.id) ?? 'locked'
        const s = moduleShare.get(mod.id) ?? 0
        const isSel = selected === mod.id
        const label = isSel ? `${mod.id.toUpperCase()} · ${short(mod.titel, 20)}` : mod.id.toUpperCase()
        const width = label.length * 6.3 + 12
        const above = p.y > 70
        const ly = above ? p.y - 29 : p.y + 14
        const lx = Math.max(2, Math.min(W - width - 2, p.x - width / 2))
        const lit = state === 'done' || state === 'open'
        return (
          <g
            key={mod.id}
            role="button"
            tabIndex={0}
            aria-pressed={isSel}
            aria-label={`${mod.id.toUpperCase()} ${mod.titel}, ${stateLabel[state]}, ${Math.round(s * 100)} Prozent`}
            onClick={() => onSelect(mod.id)}
            onKeyDown={(e) => key(e, mod.id)}
            className="cursor-pointer outline-none [&:focus-visible_.q-ring]:opacity-100"
          >
            <circle cx={p.x} cy={p.y} r={22} fill="transparent" />
            <g transform={`translate(${lx},${ly})`}>
              <rect width={width} height={17} rx={4.5} fill="rgb(18 12 8 / 0.82)" stroke={isSel ? 'var(--q-amber)' : 'var(--q-line)'} strokeWidth={isSel ? 1.1 : 0.7} />
              <text x={width / 2} y={12} textAnchor="middle" fontSize={10.5} fill={lit ? 'var(--q-amber-2)' : 'var(--q-muted)'} fontFamily="var(--q-mono)">
                {label}
              </text>
            </g>
            {state === 'open' && <circle className="q-pulse" cx={p.x} cy={p.y} r={12} fill="none" stroke="var(--q-amber)" strokeWidth={0.8} />}
            <circle className="q-ring" cx={p.x} cy={p.y} r={12.5} fill="none" stroke="var(--q-amber-2)" strokeWidth={1.2} opacity={isSel ? 1 : 0} />
            <circle
              cx={p.x}
              cy={p.y}
              r={7}
              fill={state === 'done' ? 'var(--q-amber)' : '#140d08'}
              stroke={lit ? 'var(--q-amber)' : 'var(--q-dim)'}
              strokeWidth={1.3}
              strokeDasharray={state === 'soon' ? '2 2' : undefined}
            />
            {state === 'open' && s > 0 && (
              <circle
                cx={p.x}
                cy={p.y}
                r={4}
                fill="none"
                stroke="var(--q-amber)"
                strokeWidth={2}
                strokeDasharray={`${2 * Math.PI * 4 * s} 100`}
                transform={`rotate(-90 ${p.x} ${p.y})`}
              />
            )}
            {state === 'locked' && <rect x={p.x - 2} y={p.y - 1.5} width={4} height={3.4} rx={0.6} fill="var(--q-dim)" />}
          </g>
        )
      })}
    </svg>
  )
}
