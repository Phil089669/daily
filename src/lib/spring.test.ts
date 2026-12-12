import { describe, expect, it } from 'vitest'
import { bouncy, isAtRest, project, rubberband, smooth, stepSpring, velocityOf, type SpringState } from './spring.ts'

function run(config = smooth, start: SpringState = { value: 0, velocity: 0 }, target = 100, seconds = 3) {
  let state = start
  let peak = state.value
  let settledAt: number | null = null
  for (let t = 0; t < seconds; t += 1 / 60) {
    state = stepSpring(state, target, config, 1 / 60)
    peak = Math.max(peak, state.value)
    if (settledAt === null && isAtRest(state, target)) settledAt = t
  }
  return { state, peak, settledAt }
}

describe('spring', () => {
  it('reaches the target', () => {
    const { state, settledAt } = run()
    expect(state.value).toBeCloseTo(100, 1)
    expect(settledAt).not.toBeNull()
  })

  it('does not overshoot when critically damped', () => {
    expect(run(smooth).peak).toBeLessThanOrEqual(100.5)
  })

  it('overshoots a little with damping below 1', () => {
    const { peak } = run(bouncy)
    expect(peak).toBeGreaterThan(100.5)
    expect(peak).toBeLessThan(105)
  })

  it('settles faster with a shorter response', () => {
    const slow = run({ damping: 1, response: 0.6 }).settledAt!
    const fast = run({ damping: 1, response: 0.2 }).settledAt!
    expect(fast).toBeLessThan(slow)
  })

  it('carries an initial velocity forward', () => {
    const still = stepSpring({ value: 0, velocity: 0 }, 100, smooth, 0.05)
    const thrown = stepSpring({ value: 0, velocity: 2000 }, 100, smooth, 0.05)
    expect(thrown.value).toBeGreaterThan(still.value)
  })

  it('stays stable with a long frame', () => {
    const { value } = stepSpring({ value: 0, velocity: 0 }, 100, smooth, 1 / 20)
    expect(Number.isFinite(value)).toBe(true)
    expect(value).toBeLessThan(100)
  })
})

describe('gesture helpers', () => {
  it('projects further for faster flicks and keeps the direction', () => {
    expect(project(1000)).toBeGreaterThan(project(500))
    expect(project(-800)).toBeLessThan(0)
    expect(project(1000)).toBeCloseTo(499, 0)
  })

  it('resists more the further past the edge', () => {
    const small = rubberband(50, 800)
    const large = rubberband(500, 800)
    expect(small).toBeLessThan(50)
    expect(large / 500).toBeLessThan(small / 50)
    expect(rubberband(-50, 800)).toBeCloseTo(-small)
  })

  it('measures velocity over the recent samples', () => {
    const samples = [
      { t: 0, y: 0 },
      { t: 200, y: 10 },
      { t: 250, y: 60 },
      { t: 300, y: 110 },
    ]
    expect(velocityOf(samples)).toBeCloseTo(1000, 0)
    expect(velocityOf([])).toBe(0)
  })
})
