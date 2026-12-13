import { describe, expect, it } from 'vitest'
import {
  activeItems,
  emptyLog,
  exerciseHistory,
  lastSets,
  pace,
  parseSportPlan,
  plannedFor,
  prescription,
  programWeek,
  runHistory,
  setProgress,
  suggestion,
  videoSearchUrl,
  type SetLog,
  type Workout,
  type WorkoutLog,
} from './sport.ts'
import { defaultSportPlan, seedExercises, seedWorkouts } from './sportCatalog.ts'

const workouts = new Map(seedWorkouts.map((workout) => [workout.id, workout]))
const workout = (id: string) => workouts.get(id)!
const names = (list: Workout[]) => list.map((entry) => entry.name)

function logWith(day: string, workoutId: string, sets: SetLog[], fields: Partial<WorkoutLog> = {}): WorkoutLog {
  return { ...emptyLog(day, workoutId), sets, ...fields }
}

const set = (exerciseId: string, index: number, reps: number | null, kg: number | null = null, done = true): SetLog => ({
  exerciseId,
  set: index,
  reps,
  kg,
  done,
})

describe('programme week', () => {
  it('counts weeks from the start day', () => {
    expect(programWeek('2026-12-14', '2026-12-14')).toBe(1)
    expect(programWeek('2026-12-14', '2026-12-20')).toBe(1)
    expect(programWeek('2026-12-14', '2026-12-21')).toBe(2)
    expect(programWeek('2026-12-14', '2027-01-25')).toBe(7)
  })

  it('is 0 before the start and 1 without a start', () => {
    expect(programWeek('2026-12-14', '2026-12-13')).toBe(0)
    expect(programWeek(null, '2026-12-13')).toBe(1)
  })

  it('counts across the change to summer time', () => {
    expect(programWeek('2027-03-22', '2027-03-29')).toBe(2)
  })
})

describe('the week plan', () => {
  it('gives each weekday its workouts plus the daily stretch', () => {
    // 2026-12-14 is a Monday.
    expect(names(plannedFor(defaultSportPlan, workouts, '2026-12-14', 1))).toEqual(['Einheit A', 'Couch Stretch'])
    expect(names(plannedFor(defaultSportPlan, workouts, '2026-12-15', 1))).toEqual(['Oberkörper', 'Joggen', 'Couch Stretch'])
    expect(names(plannedFor(defaultSportPlan, workouts, '2026-12-16', 1))).toEqual(['Einheit B', 'Couch Stretch'])
    expect(names(plannedFor(defaultSportPlan, workouts, '2026-12-20', 1))).toEqual(['Joggen', 'Couch Stretch'])
  })

  it('adds the Saturday sprints from week 7', () => {
    expect(names(plannedFor(defaultSportPlan, workouts, '2026-12-19', 6))).toEqual(['Couch Stretch'])
    expect(names(plannedFor(defaultSportPlan, workouts, '2026-12-19', 7))).toEqual(['Sprints', 'Couch Stretch'])
  })

  it('plans nothing before the programme starts and skips deleted workouts', () => {
    expect(plannedFor(defaultSportPlan, workouts, '2026-12-14', 0)).toEqual([])
    const withoutA = new Map(workouts)
    withoutA.delete('seed-einheit-a')
    expect(names(plannedFor(defaultSportPlan, withoutA, '2026-12-14', 1))).toEqual(['Couch Stretch'])
  })

  it('lists a workout planned twice on one day once', () => {
    const plan = { ...defaultSportPlan, daily: [{ workoutId: 'seed-einheit-a', fromWeek: 1 }] }
    expect(names(plannedFor(plan, workouts, '2026-12-14', 1))).toEqual(['Einheit A'])
  })
})

describe('progression', () => {
  const b = workout('seed-einheit-b')

  it('keeps workout B to pogo and squat jumps with half the sets in weeks 1–3', () => {
    for (const week of [1, 2, 3]) {
      const items = activeItems(b, week)
      expect(items.map((entry) => [entry.exerciseId, entry.sets, entry.reps])).toEqual([
        ['seed-ue-pogo', 2, 20],
        ['seed-ue-squat-jump', 2, 5],
      ])
    }
  })

  it('runs the full workout B from week 4', () => {
    const items = activeItems(b, 4)
    expect(items).toHaveLength(b.items.length)
    expect(items[0].sets).toBe(3)
    expect(items[1].sets).toBe(4)
    expect(items.map((entry) => entry.exerciseId)).toContain('seed-ue-seit-hops')
  })

  it('suggests holding at the top once every calf raise set reached 12', () => {
    const calf = workout('seed-einheit-a').items[0]
    const id = calf.exerciseId
    expect(suggestion(calf, [set(id, 0, 12), set(id, 1, 12), set(id, 2, 11)])).toBeNull()
    expect(suggestion(calf, [set(id, 0, 12), set(id, 1, 12)])).toBeNull()
    expect(suggestion(calf, [set(id, 0, 12), set(id, 1, 13), set(id, 2, 12)])).toMatch(/3 Sek/)
  })
})

describe('prescriptions', () => {
  it('reads like the plan', () => {
    const [calf, seated] = workout('seed-einheit-a').items
    expect(prescription(calf, 'Bein')).toBe('3 × 8–12 pro Bein')
    expect(prescription(seated, null)).toBe('3 × 15')
    expect(prescription(workout('seed-einheit-couch').items[0], 'Seite')).toBe('2 × 1 Min pro Seite')
    expect(prescription(workout('seed-einheit-sprints').items[0], null)).toBe('8 × 20–30 m')
    expect(prescription({ sets: 1, reps: 30, repsMax: null, measure: 'seconds' }, null)).toBe('30 Sek')
  })
})

describe('logs', () => {
  const calf = 'seed-ue-wadenheben-stufe'
  const a = workout('seed-einheit-a')

  it('counts ticked sets against the sets of the week', () => {
    const items = activeItems(a, 1)
    const log = logWith('2026-12-14', a.id, [set(calf, 0, 10), set(calf, 1, 10), set(calf, 2, 9, null, false), set(calf, 5, 10)])
    expect(setProgress(log, items)).toEqual({ done: 2, total: 18 })
    expect(setProgress(undefined, items)).toEqual({ done: 0, total: 18 })
  })

  it('finds the sets of the latest earlier session', () => {
    const logs = [
      logWith('2026-12-11', a.id, [set(calf, 0, 8, 10)]),
      logWith('2026-12-14', a.id, [set(calf, 1, 10, 12), set(calf, 0, 9, 12), set(calf, 2, 7, 12, false)]),
      logWith('2026-12-18', a.id, [set(calf, 0, 12, 12)]),
    ]
    expect(lastSets(logs, calf, '2026-12-18').map((entry) => entry.reps)).toEqual([9, 10])
    expect(lastSets(logs, calf, '2026-12-11')).toEqual([])
  })

  it('draws one history point per day with best reps and heaviest weight', () => {
    const logs = [
      logWith('2026-12-18', a.id, [set(calf, 0, 12, 12)]),
      logWith('2026-12-14', a.id, [set(calf, 0, 9, 10), set(calf, 1, 11, 12), set(calf, 2, 15, 14, false)]),
    ]
    expect(exerciseHistory(logs, calf)).toEqual([
      { day: '2026-12-14', sets: 2, bestReps: 11, maxKg: 12 },
      { day: '2026-12-18', sets: 1, bestReps: 12, maxKg: 12 },
    ])
  })

  it('keeps finished runs with their pain score', () => {
    const logs = [
      logWith('2026-12-15', 'seed-einheit-joggen', [], { done: true, runMinutes: 30, runKm: 4.5, pain: 2 }),
      logWith('2026-12-17', 'seed-einheit-joggen', [], { done: false, runMinutes: 20 }),
      logWith('2026-12-14', 'seed-einheit-a', [], { done: true }),
    ]
    expect(runHistory(logs, new Set(['seed-einheit-joggen']))).toEqual([{ day: '2026-12-15', minutes: 30, km: 4.5, pain: 2 }])
    expect(pace(30, 4.5)).toBe('6:40 /km')
    expect(pace(30, null)).toBeNull()
  })
})

describe('the catalogue', () => {
  it('refers only to exercises that exist', () => {
    const ids = new Set(seedExercises.map((exercise) => exercise.id))
    for (const entry of seedWorkouts) {
      for (const used of [...entry.items.map((part) => part.exerciseId), ...entry.warmupIds]) expect(ids).toContain(used)
    }
    for (const entry of [...defaultSportPlan.days.flat(), ...defaultSportPlan.daily]) expect(workouts.has(entry.workoutId)).toBe(true)
  })

  it('gives every exercise cues, mistakes and a picture', () => {
    for (const exercise of seedExercises) {
      expect(exercise.cues.length).toBeGreaterThanOrEqual(3)
      expect(exercise.cues.length).toBeLessThanOrEqual(5)
      expect(exercise.mistakes.length).toBeGreaterThanOrEqual(2)
      expect(exercise.mistakes.length).toBeLessThanOrEqual(3)
      expect(exercise.media).toMatch(/^(photo|figure):[a-z-]+$/)
    }
  })

  it('links to a YouTube search, not a fixed video', () => {
    expect(videoSearchUrl('Pogo Jumps')).toBe('https://www.youtube.com/results?search_query=Pogo%20Jumps%20richtige%20Ausf%C3%BChrung')
  })
})

describe('stored plans', () => {
  it('fall back to the default when malformed', () => {
    expect(parseSportPlan(null, defaultSportPlan)).toBe(defaultSportPlan)
    expect(parseSportPlan({ days: [[]] }, defaultSportPlan)).toBe(defaultSportPlan)
  })

  it('keep valid entries and repair odd weeks', () => {
    const days = Array.from({ length: 7 }, () => [] as unknown[])
    days[2] = [{ workoutId: 'x', fromWeek: 0 }, { nope: true }]
    expect(parseSportPlan({ days, daily: 'nope' }, defaultSportPlan)).toEqual({
      days: [[], [], [{ workoutId: 'x', fromWeek: 1 }], [], [], [], []],
      daily: [],
    })
  })
})
