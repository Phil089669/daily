import { Dumbbell } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { buildPose, ground, pointsText, timeline, type FigureSpec, type Pose, type Prop, type Pt } from './figure.ts'
import { figures, shortFootLabel } from './figures.ts'
import { parseMedia, photoUrl } from './media.ts'

type Props = {
  media: string | null
  name: string
  /** A small, still picture for lists. */
  thumb?: boolean
  className?: string
}

const reducedQuery = '(prefers-reduced-motion: reduce)'

function subscribe(onChange: () => void) {
  const query = matchMedia(reducedQuery)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => matchMedia(reducedQuery).matches, () => false)
}

/** The picture of an exercise: two photos fading into each other, or a looping stick figure. */
export function ExerciseMedia({ media, name, thumb = false, className = '' }: Props) {
  const reduced = useReducedMotion()
  const parsed = parseMedia(media)
  const still = thumb || reduced

  if (parsed?.kind === 'photo') {
    if (thumb) return <img src={photoUrl(parsed.key, 1)} alt="" className={`object-cover ${className}`} loading="lazy" decoding="async" />
    if (reduced) {
      return (
        <div className={`grid grid-cols-2 gap-1 ${className}`}>
          <img src={photoUrl(parsed.key, 0)} alt={`${name}, Start`} className="size-full rounded-lg object-cover" />
          <img src={photoUrl(parsed.key, 1)} alt={`${name}, Ende`} className="size-full rounded-lg object-cover" />
        </div>
      )
    }
    return (
      <div className={`relative ${className}`} role="img" aria-label={`${name}: Start- und Endposition im Wechsel`}>
        <img src={photoUrl(parsed.key, 0)} alt="" className="absolute inset-0 size-full object-contain" />
        <img
          src={photoUrl(parsed.key, 1)}
          alt=""
          className="absolute inset-0 size-full object-contain"
          style={{ animation: 'photo-swap 3.6s ease-in-out infinite' }}
        />
      </div>
    )
  }

  if (parsed?.kind === 'figure' && parsed.key === 'short-foot') {
    return <ShortFoot still={still} className={className} label={`${name}: ${shortFootLabel}`} />
  }

  const spec = parsed?.kind === 'figure' ? figures[parsed.key] : undefined
  if (spec) return <Figure spec={spec} still={still} thumb={thumb} className={className} label={`${name}: ${spec.label}`} />

  return (
    <div className={`grid place-items-center text-muted ${className}`} aria-hidden="true">
      <Dumbbell size={thumb ? 20 : 40} strokeWidth={1.6} />
    </div>
  )
}

const ease = '0.42 0 0.58 1'

function PropShape({ prop }: { prop: Prop }) {
  if (prop.type === 'rect') return <rect x={prop.x} y={prop.y} width={prop.w} height={prop.h} rx={prop.r ?? 0} className="fill-fill stroke-rule" strokeWidth={0.8} />
  if (prop.type === 'ellipse') return <ellipse cx={prop.cx} cy={prop.cy} rx={prop.rx} ry={prop.ry} className="fill-fill" />
  return (
    <line
      x1={prop.from[0]}
      y1={prop.from[1]}
      x2={prop.to[0]}
      y2={prop.to[1]}
      className="stroke-muted"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeDasharray={prop.dashed ? '2 2' : undefined}
    />
  )
}

type Chain = (pose: Pose) => Pt[]

const chains: { pick: Chain; far: boolean }[] = [
  { pick: (pose) => pose.armF, far: true },
  { pick: (pose) => pose.legF, far: true },
  { pick: (pose) => pose.girdles[0] ?? [], far: false },
  { pick: (pose) => pose.girdles[1] ?? [], far: false },
  { pick: (pose) => pose.torso, far: false },
  { pick: (pose) => pose.legN, far: false },
  { pick: (pose) => pose.armN, far: false },
]

function weightPoint(spec: FigureSpec, pose: Pose): Pt | null {
  if (!spec.weight) return null
  const base = spec.weight.at === 'hip' ? pose.torso[0] : spec.weight.at === 'handN' ? pose.armN[2] : pose.armF[2]
  const [dx, dy] = spec.weight.offset ?? [0, 0]
  return [base[0] + dx, base[1] + dy]
}

function Body({ spec, poses, order, keyTimes, duration, animate, ghost = false }: {
  spec: FigureSpec
  poses: Pose[]
  order: number[]
  keyTimes: string
  duration: number
  animate: boolean
  ghost?: boolean
}) {
  const first = poses[order[0]]
  const splines = Array.from({ length: order.length - 1 }, () => ease).join(';')
  const animation = (attribute: string, values: string[]) =>
    animate ? (
      <animate attributeName={attribute} values={values.join(';')} keyTimes={keyTimes} dur={`${duration}s`} repeatCount="indefinite" calcMode="spline" keySplines={splines} />
    ) : null
  const weight = weightPoint(spec, first)
  return (
    <g opacity={ghost ? 0.28 : 1} strokeDasharray={ghost ? '2.5 2' : undefined}>
      {chains.map(({ pick, far }, index) =>
        pick(first).length === 0 ? null : (
          <polyline key={index} points={pointsText(pick(first))} fill="none" stroke="currentColor" strokeOpacity={far ? 0.42 : 1} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
            {animation('points', order.map((frame) => pointsText(pick(poses[frame]))))}
          </polyline>
        ),
      )}
      <circle cx={first.head[0]} cy={first.head[1]} r={5} fill="currentColor">
        {animation('cx', order.map((frame) => poses[frame].head[0].toFixed(1)))}
        {animation('cy', order.map((frame) => poses[frame].head[1].toFixed(1)))}
      </circle>
      {weight && (
        <circle cx={weight[0]} cy={weight[1]} r={3.3} className="fill-sport">
          {animation('cx', order.map((frame) => weightPoint(spec, poses[frame])![0].toFixed(1)))}
          {animation('cy', order.map((frame) => weightPoint(spec, poses[frame])![1].toFixed(1)))}
        </circle>
      )}
    </g>
  )
}

function Figure({ spec, still, thumb, className, label }: { spec: FigureSpec; still: boolean; thumb: boolean; className: string; label: string }) {
  const poses = spec.frames.map((frame) => buildPose(frame, spec.front))
  const { keyTimes, order, duration } = timeline(spec)
  const peak = spec.peak ?? 1
  return (
    <svg viewBox="0 0 100 100" className={`text-fg ${className}`} role="img" aria-label={label}>
      <line x1={2} y1={ground + 0.5} x2={98} y2={ground + 0.5} className="stroke-rule" strokeWidth={1} />
      {spec.props?.map((prop, index) => <PropShape key={index} prop={prop} />)}
      {still ? (
        <>
          {/* Lists show the main position; reduced motion shows both ends, the second faint. */}
          {!thumb && <Body spec={spec} poses={poses} order={[peak]} keyTimes="" duration={0} animate={false} ghost />}
          <Body spec={spec} poses={poses} order={[thumb ? peak : 0]} keyTimes="" duration={0} animate={false} />
        </>
      ) : (
        <Body spec={spec} poses={poses} order={order} keyTimes={keyTimes} duration={duration} animate />
      )}
    </svg>
  )
}

// The foot from the side: the arch lifts while the toes stay long.
const footPaths = [
  'M30 46 C28 56 22 66 23 74 C24 79 28 80 33 80 L38 80 C44 78 54 77 62 79 L70 80 L88 80 C92 80 92 75 88 75 C76 74 62 66 52 58 C47 54 43 49 42 44',
  'M30 46 C28 56 22 66 23 74 C24 79 28 80 33 80 L38 80 C43 72 52 71 60 79 L68 80 L86 80 C90 80 90 75 86 75 C74 73 60 63 52 56 C47 52 43 48 42 44',
]

function ShortFoot({ still, className, label }: { still: boolean; className: string; label: string }) {
  return (
    <svg viewBox="0 0 100 100" className={`text-fg ${className}`} role="img" aria-label={label}>
      <line x1={4} y1={80.8} x2={96} y2={80.8} className="stroke-rule" strokeWidth={1} />
      <path d="M30 8 L30 46 M42 8 L42 44" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" />
      {still && <path d={footPaths[1]} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeDasharray="2.5 2" strokeWidth={2.6} />}
      <path d={footPaths[0]} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        {!still && (
          <animate
            attributeName="d"
            values={[footPaths[0], footPaths[1], footPaths[1], footPaths[0], footPaths[0]].join(';')}
            keyTimes="0;0.25;0.65;0.85;1"
            dur="4s"
            repeatCount="indefinite"
            calcMode="spline"
            keySplines={Array.from({ length: 4 }, () => ease).join(';')}
          />
        )}
      </path>
      <path d="M44 86 L52 86 M48 83 L52 86 L48 89" className="stroke-sport" fill="none" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" transform="rotate(180 48 86)" />
    </svg>
  )
}
