/**
 * Springs as Apple describes them: a damping ratio (1 = no overshoot, lower = bouncier) and a response
 * in seconds (how quickly the value gets there). A spring has no fixed duration, it can be retargeted
 * at any moment and keeps its velocity, which is what makes motion interruptible.
 */
export type SpringConfig = { damping: number; response: number }

/** Default for UI that just appears: settles without overshoot. */
export const smooth: SpringConfig = { damping: 1, response: 0.35 }
/** After a flick: a little overshoot, because the gesture carried momentum. */
export const bouncy: SpringConfig = { damping: 0.8, response: 0.3 }

export type SpringState = { value: number; velocity: number }

/** Advances a spring by `dt` seconds (semi-implicit Euler in small steps, stable for UI frame times). */
export function stepSpring(state: SpringState, target: number, config: SpringConfig, dt: number): SpringState {
  const stiffness = (2 * Math.PI / config.response) ** 2
  const friction = (4 * Math.PI * config.damping) / config.response
  let { value, velocity } = state
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)))
  const h = dt / steps
  for (let i = 0; i < steps; i++) {
    const acceleration = -stiffness * (value - target) - friction * velocity
    velocity += acceleration * h
    value += velocity * h
  }
  return { value, velocity }
}

export function isAtRest(state: SpringState, target: number): boolean {
  return Math.abs(state.value - target) < 0.5 && Math.abs(state.velocity) < 5
}

/**
 * Where a flick would come to rest, using the deceleration Apple uses for scrolling.
 * `velocity` in px/s.
 */
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate)
}

/** Resistance past a boundary: the further out, the less the element follows. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

/** Velocity in px/s from the last pointer samples within `windowMs`. */
export function velocityOf(samples: { t: number; y: number }[], windowMs = 100): number {
  const last = samples.at(-1)
  if (!last) return 0
  const first = samples.find((sample) => last.t - sample.t <= windowMs) ?? last
  const dt = last.t - first.t
  return dt > 0 ? ((last.y - first.y) / dt) * 1000 : 0
}

/**
 * Drives one value with a spring on animation frames. `to()` retargets from the current value and
 * velocity, so a running animation can be taken over at any time.
 */
export class SpringAnimator {
  private state: SpringState
  private target: number
  private config: SpringConfig = smooth
  private frame = 0
  private last = 0
  private readonly onUpdate: (value: number) => void
  private onRest: (() => void) | null = null

  constructor(value: number, onUpdate: (value: number) => void) {
    this.state = { value, velocity: 0 }
    this.target = value
    this.onUpdate = onUpdate
  }

  get value(): number {
    return this.state.value
  }

  /** Jumps without animation, e.g. while a finger drags the element. Keeps the given velocity for a later `to()`. */
  set(value: number, velocity = 0) {
    this.stop()
    this.state = { value, velocity }
    this.target = value
    this.onUpdate(value)
  }

  to(target: number, config: SpringConfig = smooth, options: { velocity?: number; onRest?: () => void } = {}) {
    this.target = target
    this.config = config
    if (options.velocity !== undefined) this.state = { ...this.state, velocity: options.velocity }
    this.onRest = options.onRest ?? null
    if (!this.frame) {
      this.last = performance.now()
      this.frame = requestAnimationFrame(this.tick)
    }
  }

  stop() {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private tick = (now: number) => {
    // A long pause (background tab) must not make the spring explode.
    const dt = Math.min((now - this.last) / 1000, 1 / 20)
    this.last = now
    this.state = stepSpring(this.state, this.target, this.config, dt)
    if (isAtRest(this.state, this.target)) {
      this.state = { value: this.target, velocity: 0 }
      this.frame = 0
      this.onUpdate(this.target)
      const done = this.onRest
      this.onRest = null
      done?.()
      return
    }
    this.onUpdate(this.state.value)
    this.frame = requestAnimationFrame(this.tick)
  }
}
