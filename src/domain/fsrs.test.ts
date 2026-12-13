import { describe, expect, it } from 'vitest'
import { intervalText, newCardState, previewCard, rateCard, recallOf } from './fsrs.ts'

describe('flashcard memory', () => {
  it('schedules a card and remembers it in JSON', async () => {
    const now = new Date('2026-12-14T10:00:00Z')
    const fresh = await newCardState('e:0:3:0', 'e', 'A', now)
    expect(fresh.dueAt).toBe(now.toISOString())
    expect(await recallOf(fresh, now)).toBe(0)
    const good = await rateCard(JSON.parse(JSON.stringify(fresh)), 'good', now)
    expect(new Date(good.dueAt).getTime()).toBeGreaterThan(now.getTime() + 86_400_000)
    expect(good.memory.reps).toBe(1)
    const later = new Date('2026-12-16T10:00:00Z')
    const recall = await recallOf(JSON.parse(JSON.stringify(good)), later)
    expect(recall).toBeGreaterThan(0.5)
    expect(recall).toBeLessThan(1)
    const again = await rateCard(good, 'again', later)
    expect(new Date(again.dueAt).getTime() - later.getTime()).toBeLessThan(3_600_000)
  })

  it('never puts a card past the day before the exam', async () => {
    const now = new Date('2026-12-14T10:00:00Z')
    const latest = new Date('2026-12-15T16:00:00Z')
    const easy = await rateCard(await newCardState('c', 'e', 'A', now), 'easy', now, latest)
    expect(easy.dueAt).toBe(latest.toISOString())
  })

  it('previews and names the intervals', async () => {
    const now = new Date('2026-12-14T10:00:00Z')
    const preview = await previewCard(await newCardState('c', 'e', 'A', now), now)
    expect(preview.again.getTime()).toBeLessThan(preview.easy.getTime())
    expect(intervalText(new Date(now.getTime() + 600_000), now)).toBe('10 Min.')
    expect(intervalText(new Date(now.getTime() + 4 * 86_400_000), now)).toBe('4 Tage')
  })
})
