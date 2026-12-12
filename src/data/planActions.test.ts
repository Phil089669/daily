import { describe, expect, it } from 'vitest'
import { blockChangeId } from '../domain/plan.ts'
import { addTask, changeBlockOn, deleteProject, saveBlock, saveProject, setTaskDone } from './planActions.ts'
import { FakeRemote, makeDevice } from './test-helpers.ts'

const block = { title: 'Schule', kind: 'school' as const, weekdays: [0, 1, 2, 3, 4], startMinute: 465, endMinute: 780, projectId: null, validFrom: null, validUntil: null }

describe('day plan sync', () => {
  it('brings blocks, day changes and tasks to the other device', async () => {
    const remote = new FakeRemote()
    const phone = makeDevice(remote)
    const pc = makeDevice(remote)

    await saveBlock(phone.store, undefined, block)
    const [saved] = await phone.db.blocks.toArray()
    await changeBlockOn(phone.store, saved.id, '2026-12-14', { cancelled: true, startMinute: null, endMinute: null }, undefined)
    const project = await saveProject(phone.store, undefined, { name: 'Wettbewerb', color: 'orange', activeUntil: '2026-12-18' }, 0)
    await addTask(phone.store, project.id, 'Fünf Einträge', 0)
    await phone.engine.sync()
    await pc.engine.sync()

    expect(await pc.db.blocks.get(saved.id)).toMatchObject({ title: 'Schule', weekdays: [0, 1, 2, 3, 4] })
    expect(await pc.db.blockChanges.get(blockChangeId(saved.id, '2026-12-14'))).toMatchObject({ cancelled: true, deleted: false })
    expect((await pc.db.tasks.toArray()).map((task) => task.title)).toEqual(['Fünf Einträge'])
    expect(remote.row('blockChanges', blockChangeId(saved.id, '2026-12-14'))?.block_id).toBe(saved.id)
  })

  it('undoes a day change and a ticked task', async () => {
    const phone = makeDevice(new FakeRemote())
    await saveBlock(phone.store, undefined, block)
    const [saved] = await phone.db.blocks.toArray()
    const undoChange = await changeBlockOn(phone.store, saved.id, '2026-12-14', { cancelled: true, startMinute: null, endMinute: null }, undefined)
    phone.advance(1000)
    await undoChange()
    expect((await phone.db.blockChanges.get(blockChangeId(saved.id, '2026-12-14')))?.deleted).toBe(true)

    await addTask(phone.store, null, 'Aufräumen', 0)
    const [task] = await phone.db.tasks.toArray()
    const undoTick = await setTaskDone(phone.store, task, true, new Date('2026-12-14T10:00:00Z'))
    expect(await phone.db.tasks.get(task.id)).toMatchObject({ done: true, doneAt: '2026-12-14T10:00:00.000Z' })
    phone.advance(1000)
    await undoTick()
    expect(await phone.db.tasks.get(task.id)).toMatchObject({ done: false, doneAt: null })
  })

  it('deletes a project with its tasks and brings both back on undo', async () => {
    const phone = makeDevice(new FakeRemote())
    const project = await saveProject(phone.store, undefined, { name: 'Wettbewerb', color: 'orange', activeUntil: null }, 0)
    await addTask(phone.store, project.id, 'Eintrag', 0)
    await addTask(phone.store, null, 'Lose', 1)
    const undo = await deleteProject(phone.store, project, await phone.db.tasks.toArray())
    expect((await phone.db.tasks.toArray()).filter((task) => !task.deleted).map((task) => task.title)).toEqual(['Lose'])
    phone.advance(1000)
    await undo()
    expect((await phone.db.projects.get(project.id))?.deleted).toBe(false)
    expect((await phone.db.tasks.toArray()).filter((task) => !task.deleted)).toHaveLength(2)
  })
})
