// Stick figures built from a few joint targets: hip, torso lean, and where hands and feet go. Knees and elbows are
// solved like a two-bone arm, so limbs keep their length in every frame.

export type Pt = [number, number]

/** A hand or foot target; the middle joint bends towards `bend`. Or the middle joint given directly with `via`. */
export type Limb = { to: Pt; bend?: Pt; via?: Pt }

export type LegSpec = Limb & { foot: number }

export type PoseSpec = {
  hip: Pt
  /** Degrees from upright, positive leans forward (to the right). */
  torso: number
  /** Extra head tilt in degrees. */
  head?: number
  armN: Limb
  armF: Limb
  legN: LegSpec
  legF: LegSpec
}

export type Pose = {
  head: Pt
  torso: Pt[]
  armN: Pt[]
  armF: Pt[]
  legN: Pt[]
  legF: Pt[]
  /** Shoulder and hip girdles, front view only. */
  girdles: Pt[][]
}

export type Prop =
  | { type: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { type: 'line'; from: Pt; to: Pt; dashed?: boolean }
  | { type: 'ellipse'; cx: number; cy: number; rx: number; ry: number }

export type FigureSpec = {
  label: string
  frames: PoseSpec[]
  /** Moves: go to frame `index` in `seconds`. Should end on frame 0 so the loop is seamless. */
  sequence: [number, number][]
  props?: Prop[]
  /** A dumbbell drawn at a joint of the pose. */
  weight?: { at: 'handN' | 'handF' | 'hip'; offset?: Pt }
  /** Front view: limbs start left and right of the spine. */
  front?: boolean
  /** Shown as a faint second pose when motion is reduced. */
  peak?: number
}

export const lengths = { torso: 24, neck: 7, head: 5, upperArm: 12, foreArm: 11, thigh: 16, shin: 16, foot: 6.5 }

export const ground = 88

const rad = (degrees: number) => (degrees * Math.PI) / 180

/** A point `length` away from `from`, at an angle measured from straight down, positive towards the right. */
function down(from: Pt, angle: number, length: number): Pt {
  return [from[0] + Math.sin(rad(angle)) * length, from[1] + Math.cos(rad(angle)) * length]
}

/** The middle joint of a two-bone limb from `root` to `target`, on the side `bend` points to. */
export function solveJoint(root: Pt, target: Pt, upper: number, lower: number, bend: Pt): { joint: Pt; end: Pt } {
  const dx = target[0] - root[0]
  const dy = target[1] - root[1]
  const reach = Math.hypot(dx, dy) || 0.0001
  const distance = Math.min(Math.max(reach, Math.abs(upper - lower) + 0.01), upper + lower - 0.01)
  const end: Pt = [root[0] + (dx / reach) * distance, root[1] + (dy / reach) * distance]
  const direction = Math.atan2(dy, dx)
  const opening = Math.acos((upper * upper + distance * distance - lower * lower) / (2 * upper * distance))
  const candidates = [direction + opening, direction - opening].map((angle): Pt => [root[0] + Math.cos(angle) * upper, root[1] + Math.sin(angle) * upper])
  const middle: Pt = [(root[0] + end[0]) / 2, (root[1] + end[1]) / 2]
  const score = (point: Pt) => (point[0] - middle[0]) * bend[0] + (point[1] - middle[1]) * bend[1]
  return { joint: score(candidates[0]) >= score(candidates[1]) ? candidates[0] : candidates[1], end }
}

function limb(root: Pt, spec: Limb, upper: number, lower: number, bend: Pt): Pt[] {
  if (spec.via) return [root, spec.via, spec.to]
  const { joint, end } = solveJoint(root, spec.to, upper, lower, spec.bend ?? bend)
  return [root, joint, end]
}

/** Joint positions of a pose. */
export function buildPose(spec: PoseSpec, front = false): Pose {
  const { hip } = spec
  const neck: Pt = [hip[0] + Math.sin(rad(spec.torso)) * lengths.torso, hip[1] - Math.cos(rad(spec.torso)) * lengths.torso]
  const tilt = spec.torso + (spec.head ?? 0)
  const head: Pt = [neck[0] + Math.sin(rad(tilt)) * lengths.neck, neck[1] - Math.cos(rad(tilt)) * lengths.neck]
  const shoulderN: Pt = front ? [neck[0] + 6, neck[1] + 1] : neck
  const shoulderF: Pt = front ? [neck[0] - 6, neck[1] + 1] : neck
  const hipN: Pt = front ? [hip[0] + 3.5, hip[1]] : hip
  const hipF: Pt = front ? [hip[0] - 3.5, hip[1]] : hip
  const leg = (root: Pt, spec: LegSpec, outward: number) => {
    const points = limb(root, spec, lengths.thigh, lengths.shin, front ? [outward, 0] : [1, 0])
    return [...points, down(points[2], spec.foot, front ? 3.5 : lengths.foot)]
  }
  return {
    head,
    torso: [hip, neck],
    armN: limb(shoulderN, spec.armN, lengths.upperArm, lengths.foreArm, front ? [1, 0] : [-1, 0]),
    armF: limb(shoulderF, spec.armF, lengths.upperArm, lengths.foreArm, front ? [-1, 0] : [-1, 0]),
    legN: leg(hipN, spec.legN, 1),
    legF: leg(hipF, spec.legF, -1),
    girdles: front
      ? [
          [shoulderF, shoulderN],
          [hipF, hipN],
        ]
      : [],
  }
}

export function pointsText(points: Pt[]): string {
  return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

/** Key times and frame order of one loop. */
export function timeline(spec: FigureSpec): { keyTimes: string; order: number[]; duration: number } {
  const duration = spec.sequence.reduce((sum, [, seconds]) => sum + seconds, 0)
  const times = [0]
  let elapsed = 0
  for (const [, seconds] of spec.sequence) {
    elapsed += seconds
    times.push(elapsed / duration)
  }
  return { keyTimes: times.map((time) => time.toFixed(4)).join(';'), order: [0, ...spec.sequence.map(([index]) => index)], duration }
}
