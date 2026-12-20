import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import {
  computeStats,
  QUANT_EXAM,
  quantProgressId,
  reviewState,
  xpForSolve,
  type QuantExercise,
  type QuantIndex,
  type QuantStats,
} from '../domain/quant.ts'
import type { StudyProgress } from '../domain/learn.ts'
import { db, store } from './instance.ts'
import { readSettings } from './settings.ts'

// Content is exported from Masterplan (scripts/quant-export.py) to public/quant and fetched on demand;
// the service worker keeps a copy, so lessons and exercises also open offline once seen.
const base = `${import.meta.env.BASE_URL}quant/`
const cache = new Map<string, Promise<unknown>>()

function fetchJson<T>(path: string): Promise<T> {
  let entry = cache.get(path)
  if (!entry) {
    entry = fetch(base + path).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      return r.json()
    })
    entry.catch(() => cache.delete(path))
    cache.set(path, entry)
  }
  return entry as Promise<T>
}

export const loadIndex = () => fetchJson<QuantIndex>('index.json')
export const loadExercise = (id: string) => fetchJson<QuantExercise>(`ex/${id}.json`)
export const loadLesson = (moduleId: string) => fetchJson<{ id: string; titel: string; markdown: string }>(`lessons/${moduleId}.json`)

function useAsync<T>(load: (() => Promise<T>) | null, key: string): { data?: T; error?: string } {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key })
  useEffect(() => {
    if (!load) return
    let live = true
    load().then(
      (data) => live && setState({ key, data }),
      (error: unknown) => live && setState({ key, error: String(error) }),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : {}
}

export const useQuantIndex = () => useAsync(loadIndex, 'index')
export const useExercise = (id: string | undefined) => useAsync(id ? () => loadExercise(id) : null, `ex:${id}`)
export const useLesson = (moduleId: string | null) => useAsync(moduleId ? () => loadLesson(moduleId) : null, `lesson:${moduleId}`)

export type QuantData = { index: QuantIndex; stats: QuantStats; progress: Map<string, StudyProgress>; dayStart: number }

/** The paths plus where you stand, live from the synced study_progress rows. */
export function useQuantData(): QuantData | undefined {
  const { data: index } = useQuantIndex()
  return useLiveQuery(async () => {
    if (!index) return undefined
    const [rows, settings] = await Promise.all([db.studyProgress.where('examId').equals(QUANT_EXAM).toArray(), db.settings.toArray()])
    const live = rows.filter((r) => !r.deleted)
    const dayStart = readSettings(settings).dayStartMinutes
    const progress = new Map(live.map((r) => [r.id.slice(QUANT_EXAM.length + 1), r]))
    return { index, stats: computeStats(index, live, new Date(), dayStart), progress, dayStart }
  }, [index])
}

/** Saves one attempt. Solved means every test passed; XP for the first solve and for each review on time. */
export async function recordAttempt(exercise: Pick<QuantExercise, 'id' | 'schwierigkeit'>, passed: number, total: number, dayStart: number) {
  const id = quantProgressId(exercise.id)
  const before = await db.studyProgress.get(id)
  const prev = before && !before.deleted ? before : null
  const now = new Date().toISOString()
  const score = total ? passed / total : 0
  const solved = total > 0 && passed === total
  let xp = prev?.xp ?? 0
  if (solved) {
    if (!prev?.done) xp += xpForSolve(exercise.schwierigkeit, true)
    else {
      // A review counts when it moves the exercise to the next stage (3 → 10 → 30 → 90 days).
      const stage = reviewState(prev.attempts, dayStart).stage
      const after = reviewState([...prev.attempts, { at: now, score: 1, topics: {}, wrong: [] }], dayStart).stage
      if (after > stage) xp += xpForSolve(exercise.schwierigkeit, false)
    }
  }
  const record = {
    id,
    examId: QUANT_EXAM,
    done: (prev?.done ?? false) || solved,
    best: Math.max(prev?.best ?? 0, score),
    xp,
    attempts: [...(prev?.attempts ?? []), { at: now, score, topics: { tests: [passed, total] as [number, number] }, wrong: [] }].slice(-30),
    doneAt: prev?.doneAt ?? (solved ? now : null),
    updatedAt: before?.updatedAt ?? '',
    deleted: false,
  }
  await store.save('studyProgress', [record])
  return { solved, firstTime: solved && !prev?.done }
}

// Code drafts stay on the device (they can be long and change on every key).
const draftKey = (id: string) => `quant-code:${id}`
export const readDraft = (id: string) => localStorage.getItem(draftKey(id))
export const writeDraft = (id: string, code: string) => localStorage.setItem(draftKey(id), code)
export const clearDraft = (id: string) => localStorage.removeItem(draftKey(id))
