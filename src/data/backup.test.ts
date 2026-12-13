import { describe, expect, it } from 'vitest'
import { changeCount, createCategory, createHabit, deleteHabit, type HabitInput } from './actions.ts'
import { startFocus, stopFocus, updateDay } from './dayActions.ts'
import { BackupError, describePlanFile, exportBackup, importBackup, importPlan, parseBackup, parseImportFile } from './backup.ts'
import { saveSetting } from './settings.ts'
import { FakeRemote, makeDevice } from './test-helpers.ts'

const input: HabitInput = { name: 'Lesen', slug: 'lesen', categoryId: null, frequency: { type: 'daily' }, target: 1, unit: null }

describe('backup', () => {
  it('restores everything after export and import on another device', async () => {
    const phone = makeDevice(new FakeRemote())
    const category = await createCategory(phone.store, 'Fokus', 0)
    const habit = await createHabit(phone.store, { ...input, categoryId: category.id }, '2026-10-20', 0)
    await changeCount(phone.store, habit.id, '2026-10-24', 1)
    await saveSetting(phone.store, 'dayStartMinutes', 300)
    const session = await startFocus(phone.store, [], { day: '2026-10-24', plannedMinutes: 25, projectId: null, label: null }, new Date('2026-10-24T10:00:00Z'))
    await stopFocus(phone.store, session, new Date('2026-10-24T10:20:00Z'))
    await updateDay(phone.store, '2026-10-24', undefined, { mood: 4, top: ['t1'], screenMinutes: 80 })
    const backup = parseBackup(JSON.stringify(await exportBackup(phone.db)))
    expect(backup.version).toBe(4)
    expect(backup.focusSessions).toHaveLength(1)
    expect(backup.dayEntries).toHaveLength(1)

    const pc = makeDevice(new FakeRemote())
    await importBackup(pc.store, backup)
    expect(await exportBackup(pc.db, new Date(backup.exportedAt))).toEqual(backup)
  })

  it('leaves out deleted habits and their events', async () => {
    const phone = makeDevice(new FakeRemote())
    const habit = await createHabit(phone.store, input, '2026-10-20', 0)
    await changeCount(phone.store, habit.id, '2026-10-24', 1)
    await deleteHabit(phone.store, habit)
    const backup = await exportBackup(phone.db)
    expect(backup.habits).toEqual([])
    expect(backup.habitEvents).toEqual([])
  })

  it('deletes what is not in the backup and queues everything for upload', async () => {
    const phone = makeDevice(new FakeRemote())
    await createHabit(phone.store, input, '2026-10-20', 0)
    const backup = await exportBackup(phone.db)
    const extra = await createHabit(phone.store, { ...input, slug: 'extra' }, '2026-10-21', 1)
    await phone.db.outbox.clear()

    await importBackup(phone.store, backup)
    expect((await phone.db.habits.get(extra.id))?.deleted).toBe(true)
    expect(await phone.db.outbox.count()).toBe(2)
  })

  it('rejects files that are no Daily backup', () => {
    expect(() => parseBackup('nicht json')).toThrow(BackupError)
    expect(() => parseBackup('{"app":"other"}')).toThrow('kein Daily-Backup')
  })

  it('imports a phase 1 backup without touching the day plan', async () => {
    const phone = makeDevice(new FakeRemote())
    await phone.store.save('projects', [{ id: 'p', name: 'Wettbewerb', color: 'orange', activeUntil: null, sortOrder: 0, archived: false, updatedAt: '', deleted: false }])
    const { projects: _p, tasks: _t, blocks: _b, blockChanges: _c, appointments: _a, focusSessions: _f, dayEntries: _d, exercises: _e, workouts: _w, workoutLogs: _l, ...rest } = await exportBackup(phone.db)
    await importBackup(phone.store, parseBackup(JSON.stringify({ ...rest, version: 1 })))
    expect((await phone.db.projects.get('p'))?.deleted).toBe(false)
  })
})

describe('plan file', () => {
  const file = JSON.stringify({
    app: 'daily',
    kind: 'plan',
    projects: [{ id: 'p-contest', name: 'Wettbewerb', color: 'orange', activeUntil: '2026-12-18' }],
    blocks: [{ id: 'b-check', title: 'Marktcheck', kind: 'trading', weekdays: [0, 1, 2, 3, 4], startMinute: 900, endMinute: 915 }],
    appointments: [{ id: 'a-contest', title: 'Wettbewerbsende', day: '2026-12-18', startMinute: 780, deadline: true, projectId: 'p-contest' }],
    tasks: [{ id: 't-1', title: 'Fünf Einträge', projectId: 'p-contest' }],
  })

  it('fills in defaults and adds the records next to existing ones', async () => {
    const parsed = parseImportFile(file)
    expect(parsed.type).toBe('plan')
    if (parsed.type !== 'plan') return
    expect(describePlanFile(parsed.plan)).toBe('1 Projekt, 1 Block, 1 Termin, 1 Aufgabe')
    expect(parsed.plan.appointments[0].warnDays).toEqual([7, 1])

    const phone = makeDevice(new FakeRemote())
    await createHabit(phone.store, input, '2026-10-20', 0)
    await importPlan(phone.store, parsed.plan)
    await importPlan(phone.store, parsed.plan)
    expect(await phone.db.habits.count()).toBe(1)
    expect(await phone.db.appointments.count()).toBe(1)
    expect(await phone.db.blocks.get('b-check')).toMatchObject({ validFrom: null, projectId: null, deleted: false })
  })

  it('names the broken field', () => {
    const broken = JSON.stringify({ app: 'daily', kind: 'plan', blocks: [{ id: 'x', title: 'X', weekdays: [], startMinute: 0, endMinute: 60 }] })
    expect(() => parseImportFile(broken)).toThrow(/blocks\.0\.weekdays/)
  })
})
