import { describe, expect, it } from 'vitest'
import { activeItems, logId } from '../domain/sport.ts'
import { seedWorkouts } from '../domain/sportCatalog.ts'
import { readSettings } from './settings.ts'
import { ensureSeeds } from './seed.ts'
import { saveRun, saveSet, saveSportPlan, saveSportStart, setWorkoutDone } from './sportActions.ts'
import { FakeRemote, makeDevice } from './test-helpers.ts'

const day = '2026-12-14'
const couch = seedWorkouts.find((workout) => workout.id === 'seed-einheit-couch')!
const stretch = 'seed-ue-couch-stretch'

describe('sport', () => {
  it('seeds the training plan once on every device', async () => {
    const remote = new FakeRemote()
    const phone = makeDevice(remote)
    const pc = makeDevice(remote)
    await ensureSeeds(phone.store, day)
    await ensureSeeds(pc.store, day)
    for (const device of [phone, pc, phone]) await device.engine.sync()
    expect(await pc.db.workouts.count()).toBe(seedWorkouts.length)
    expect((await phone.db.workouts.toArray()).every((workout) => !workout.deleted)).toBe(true)
    expect(await pc.db.exercises.get('seed-ue-pogo')).toMatchObject({ name: 'Pogo Jumps', media: 'figure:pogo' })
  })

  it('finishes a workout when its last set is ticked and syncs it', async () => {
    const remote = new FakeRemote()
    const phone = makeDevice(remote)
    const pc = makeDevice(remote)
    const items = activeItems(couch, 1)
    const set = (index: number) => ({ exerciseId: stretch, set: index, reps: 60, kg: null, done: true })

    await saveSet(phone.store, day, couch.id, undefined, set(0), items)
    let log = await phone.db.workoutLogs.get(logId(day, couch.id))
    expect(log?.done).toBe(false)
    await saveSet(phone.store, day, couch.id, log, set(1), items, new Date('2026-12-14T07:00:00Z'))
    log = await phone.db.workoutLogs.get(logId(day, couch.id))
    expect(log).toMatchObject({ done: true, doneAt: '2026-12-14T07:00:00.000Z' })
    expect(log?.sets).toHaveLength(2)

    await phone.engine.sync()
    await pc.engine.sync()
    expect(await pc.db.workoutLogs.get(logId(day, couch.id))).toMatchObject({ day, done: true, doneAt: '2026-12-14T07:00:00.000Z' })
    expect(remote.row('workoutLogs', logId(day, couch.id))?.workout_id).toBe(couch.id)
  })

  it('replaces a set instead of adding it twice', async () => {
    const phone = makeDevice(new FakeRemote())
    const items = activeItems(couch, 1)
    await saveSet(phone.store, day, couch.id, undefined, { exerciseId: stretch, set: 0, reps: 45, kg: null, done: true }, items)
    const log = await phone.db.workoutLogs.get(logId(day, couch.id))
    await saveSet(phone.store, day, couch.id, log, { exerciseId: stretch, set: 0, reps: 60, kg: null, done: false }, items)
    expect((await phone.db.workoutLogs.get(logId(day, couch.id)))?.sets).toEqual([{ exerciseId: stretch, set: 0, reps: 60, kg: null, done: false }])
  })

  it('keeps both sets when two are ticked before the screen shows the first', async () => {
    const phone = makeDevice(new FakeRemote())
    const items = activeItems(couch, 1)
    // Both taps still see "no log yet", as a screen that has not re-rendered would.
    await saveSet(phone.store, day, couch.id, undefined, { exerciseId: stretch, set: 0, reps: 60, kg: null, done: true }, items)
    const undo = await saveSet(phone.store, day, couch.id, undefined, { exerciseId: stretch, set: 1, reps: 60, kg: null, done: true }, items)
    let log = await phone.db.workoutLogs.get(logId(day, couch.id))
    expect(log?.sets.map((entry) => entry.set).sort()).toEqual([0, 1])
    expect(log?.done).toBe(true)
    await undo()
    log = await phone.db.workoutLogs.get(logId(day, couch.id))
    expect(log).toMatchObject({ deleted: false, done: false })
    expect(log?.sets.map((entry) => entry.set)).toEqual([0])
  })

  it('ticks off from Heute and undoes it again', async () => {
    const phone = makeDevice(new FakeRemote())
    const undo = await setWorkoutDone(phone.store, day, 'seed-einheit-a', undefined, true)
    expect((await phone.db.workoutLogs.get(logId(day, 'seed-einheit-a')))?.done).toBe(true)
    await undo()
    expect((await phone.db.workoutLogs.get(logId(day, 'seed-einheit-a')))?.deleted).toBe(true)
  })

  it('logs a run with pain score', async () => {
    const phone = makeDevice(new FakeRemote())
    await saveRun(phone.store, day, 'seed-einheit-joggen', undefined, { minutes: 32, km: 5.1, pain: 3, note: '  Waden fest ' })
    expect(await phone.db.workoutLogs.get(logId(day, 'seed-einheit-joggen'))).toMatchObject({
      done: true,
      runMinutes: 32,
      runKm: 5.1,
      pain: 3,
      note: 'Waden fest',
    })
  })

  it('keeps the plan and the programme start in the settings', async () => {
    const phone = makeDevice(new FakeRemote())
    expect(readSettings(await phone.db.settings.toArray())).toMatchObject({ sportStart: null })
    const plan = { days: Array.from({ length: 7 }, (_, index) => (index === 0 ? [{ workoutId: 'w', fromWeek: 2 }] : [])), daily: [] }
    await saveSportPlan(phone.store, plan)
    await saveSportStart(phone.store, '2026-12-14')
    expect(readSettings(await phone.db.settings.toArray())).toMatchObject({ sportStart: '2026-12-14', sportPlan: plan })
  })
})
