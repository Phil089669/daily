import { describe, expect, it } from 'vitest'
import { setSchoolDone } from './schoolActions.ts'
import { FakeRemote, makeDevice } from './test-helpers.ts'

describe('school ticks', () => {
  it('sync to the other device and undo cleanly', async () => {
    const remote = new FakeRemote()
    const phone = makeDevice(remote)
    const pc = makeDevice(remote)
    const undo = await setSchoolDone(phone.store, 'untis-hw-1', true)
    await phone.engine.sync()
    await pc.engine.sync()
    expect(await pc.db.schoolMarks.get('untis-hw-1')).toMatchObject({ done: true, deleted: false })
    await undo()
    await phone.engine.sync()
    await pc.engine.sync()
    expect(await pc.db.schoolMarks.get('untis-hw-1')).toMatchObject({ deleted: true })
  })

  it('undo after a second tick restores the first', async () => {
    const remote = new FakeRemote()
    const phone = makeDevice(remote)
    await setSchoolDone(phone.store, 'iserv-task-5', true)
    const undo = await setSchoolDone(phone.store, 'iserv-task-5', false)
    await undo()
    expect(await phone.db.schoolMarks.get('iserv-task-5')).toMatchObject({ done: true, deleted: false })
  })
})
