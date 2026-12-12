import { describe, expect, it } from 'vitest'
import { closeOverdue, startFocus, stopFocus, updateDay } from './dayActions.ts'
import { FakeRemote, makeDevice } from './test-helpers.ts'

const start = { day: '2026-12-14', plannedMinutes: 25, projectId: 'p', label: ' Backtest ' }

describe('focus sessions and day entries', () => {
  it('sync a stopped session and a day entry to the other device', async () => {
    const remote = new FakeRemote()
    const phone = makeDevice(remote)
    const pc = makeDevice(remote)

    const session = await startFocus(phone.store, [], start, new Date('2026-12-14T14:00:00Z'))
    await stopFocus(phone.store, session, new Date('2026-12-14T14:10:00Z'))
    await updateDay(phone.store, '2026-12-14', undefined, { mood: 4, note: '  Guter Tag ', top: ['t1', 't2', 't1', 't3', 't4'], screenMinutes: 95 })
    await phone.engine.sync()
    await pc.engine.sync()

    expect(await pc.db.focusSessions.get(session.id)).toMatchObject({
      label: 'Backtest',
      startedAt: '2026-12-14T14:00:00.000Z',
      endedAt: '2026-12-14T14:10:00.000Z',
      plannedMinutes: 25,
    })
    expect(await pc.db.dayEntries.get('2026-12-14')).toMatchObject({ mood: 4, note: 'Guter Tag', top: ['t1', 't2', 't3'], screenMinutes: 95 })
    expect(remote.row('focusSessions', session.id)?.started_at).toBe('2026-12-14T14:00:00.000Z')
  })

  it('stop the running session when a new one starts', async () => {
    const phone = makeDevice(new FakeRemote())
    const first = await startFocus(phone.store, [], start, new Date('2026-12-14T14:00:00Z'))
    phone.advance(1000)
    await startFocus(phone.store, [first], { ...start, plannedMinutes: null }, new Date('2026-12-14T14:05:00Z'))
    const sessions = await phone.db.focusSessions.toArray()
    expect(sessions.filter((session) => session.endedAt === null)).toHaveLength(1)
    expect((await phone.db.focusSessions.get(first.id))?.endedAt).toBe('2026-12-14T14:05:00.000Z')
  })

  it('close a timer that ran out while the app was closed at its planned end', async () => {
    const phone = makeDevice(new FakeRemote())
    const session = await startFocus(phone.store, [], start, new Date('2026-12-14T14:00:00Z'))
    phone.advance(1000)
    const closed = await closeOverdue(phone.store, [session], new Date('2026-12-14T18:00:00Z'))
    expect(closed).toHaveLength(1)
    expect((await phone.db.focusSessions.get(session.id))?.endedAt).toBe('2026-12-14T14:25:00.000Z')
  })

  it('undo a day change', async () => {
    const phone = makeDevice(new FakeRemote())
    await updateDay(phone.store, '2026-12-14', undefined, { mood: 2 })
    const before = await phone.db.dayEntries.get('2026-12-14')
    phone.advance(1000)
    const undo = await updateDay(phone.store, '2026-12-14', before, { mood: 5 })
    phone.advance(1000)
    await undo()
    expect((await phone.db.dayEntries.get('2026-12-14'))?.mood).toBe(2)
  })
})
