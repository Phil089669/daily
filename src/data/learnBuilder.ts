import { useSyncExternalStore } from 'react'
import type { NodeSpec } from '../../supabase/functions/_shared/learn.ts'
import type { ExamMeta } from '../domain/learn.ts'
import { db } from './instance.ts'
import { buildNode } from './learnApi.ts'

/** Which nodes are being built right now and which failed, for the path and the player. */
type BuildState = { building: ReadonlySet<string>; errors: ReadonlyMap<string, string> }

let state: BuildState = { building: new Set(), errors: new Map() }
const listeners = new Set<() => void>()
const running = new Map<string, Promise<boolean>>()

function update(change: (building: Set<string>, errors: Map<string, string>) => void) {
  const building = new Set(state.building)
  const errors = new Map(state.errors)
  change(building, errors)
  state = { building, errors }
  for (const listener of listeners) listener()
}

export function useBuildState(): BuildState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
}

function buildOne(examId: string, exam: ExamMeta, spec: NodeSpec): Promise<boolean> {
  const known = running.get(spec.id)
  if (known) return known
  update((building, errors) => {
    building.add(spec.id)
    errors.delete(spec.id)
  })
  const task = buildNode(examId, exam, spec)
    .then(async (result) => {
      if (!result.ok) {
        update((_, errors) => errors.set(spec.id, result.error))
        return false
      }
      // The server saved it too; this copy shows it at once, the sync brings the same row later.
      await db.studyNodes.put({ ...result.node, updatedAt: new Date().toISOString(), deleted: false })
      return true
    })
    .catch(() => {
      update((_, errors) => errors.set(spec.id, 'Die Verbindung ist abgebrochen.'))
      return false
    })
    .finally(() => {
      running.delete(spec.id)
      update((building) => building.delete(spec.id))
    })
  running.set(spec.id, task)
  return task
}

/**
 * Builds the nodes that have no content yet. The first runs alone so the next ones read the exam from the
 * prompt cache; after that three at a time. Stops after the first failure that is not just one node.
 */
export async function buildMissing(examId: string, exam: ExamMeta, specs: NodeSpec[]): Promise<void> {
  const have = await db.studyNodes.bulkGet(specs.map((spec) => spec.id))
  const missing = specs.filter((_, index) => {
    const node = have[index]
    return !node || node.deleted || !node.content || Object.keys(node.content).length === 0
  })
  if (!missing.length) return
  const [first, ...rest] = missing
  if (!(await buildOne(examId, exam, first)) && state.errors.get(first.id)?.includes('Limit')) return
  for (let start = 0; start < rest.length; start += 3) {
    const results = await Promise.all(rest.slice(start, start + 3).map((spec) => buildOne(examId, exam, spec)))
    if (results.every((ok) => !ok)) return
  }
}
