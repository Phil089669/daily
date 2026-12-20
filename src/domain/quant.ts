// Quant Lab: the Masterplan learning paths (Jane Street / Citadel track) inside Daily.
// Pure rules only: unlocking, reviews after 3/10/30/90 days, streaks and output checking (same as Masterplan's runner).
import { addDays, daysBetween, logicalDay, type DayKey } from './day.ts'
import type { Attempt, StudyProgress } from './learn.ts'

/** examId of all Quant Lab rows in study_progress; row ids are `quant:<exercise id>`. */
export const QUANT_EXAM = 'quant'
export const quantProgressId = (exerciseId: string) => `${QUANT_EXAM}:${exerciseId}`

export type ExerciseType = 'code' | 'quiz' | 'vorhersage' | 'fehlersuche'

export type ExerciseRef = { id: string; titel: string; typ: ExerciseType; schwierigkeit: number; skills: string[] }
export type QuantModule = { id: string; titel: string; skills: string[]; voraussetzungen: string[]; lektion: boolean; uebungen: ExerciseRef[] }
export type QuantTrack = {
  id: string
  titel: string
  bereich: string
  beschreibung: string
  freigeschaltet: boolean
  hinweis: string
  module: QuantModule[]
}
export type QuantIndex = { version: number; tracks: QuantTrack[] }

export type IoTest = { ein: string; aus: string }
/** Arguments and expected value as JSON text: big integers must stay exact. */
export type CallTest = { args: string; erwartet: string }
export type QuizQuestion = { frage: string; optionen?: string[]; richtig: number | number[] | string }
export type QuantExercise = {
  id: string
  titel: string
  typ: ExerciseType
  text: string
  skills: string[]
  schwierigkeit: number
  hinweise: string[]
  // code / fehlersuche
  vorlage?: string
  schnittstelle?: 'stdin_stdout' | 'funktion'
  funktion?: string
  signatur?: string
  zeitlimitMs?: number
  vergleich?: Comparison
  toleranz?: number
  beispiele?: (IoTest | CallTest)[]
  tests?: (IoTest | CallTest)[]
  weggelassen?: number
  // quiz
  fragen?: QuizQuestion[]
  // vorhersage
  code?: string
  erwartet?: string
}

/** A module opens when the one before it in its path is at least this far solved (as in Masterplan). */
export const UNLOCK_SHARE = 0.7
/** Days until the next review after the 1st, 2nd, 3rd and 4th successful solve. */
export const REVIEW_DAYS = [3, 10, 30, 90]

export type ModuleState = 'locked' | 'open' | 'done' | 'soon'

// ---------------------------------------------------------------- Progress

export type QuantStats = {
  solved: Set<string>
  moduleShare: Map<string, number>
  moduleState: Map<string, ModuleState>
  trackShare: Map<string, number>
  /** Exercises whose review is due today or earlier, oldest first. */
  due: { exerciseId: string; dueDay: DayKey; stage: number }[]
  next: { track: QuantTrack; module: QuantModule; exercise: ExerciseRef } | null
  solvedToday: number
  streak: number
  xp: number
  /** Solved exercises per day, for the activity strip. */
  perDay: Map<DayKey, number>
}

function passedDays(attempts: Attempt[], dayStart: number): DayKey[] {
  const days = attempts.filter((a) => a.score >= 1).map((a) => logicalDay(new Date(a.at), dayStart))
  return [...new Set(days)].sort()
}

/** Review stage = successful solves on different days, at least the review interval apart. */
export function reviewState(attempts: Attempt[], dayStart = 240): { stage: number; dueDay: DayKey | null } {
  const days = passedDays(attempts, dayStart)
  if (!days.length) return { stage: 0, dueDay: null }
  let stage = 1
  let last = days[0]
  for (const day of days.slice(1)) {
    if (stage > REVIEW_DAYS.length) break
    if (daysBetween(last, day) >= REVIEW_DAYS[stage - 1]) {
      stage += 1
      last = day
    }
  }
  if (stage > REVIEW_DAYS.length) return { stage, dueDay: null }
  return { stage, dueDay: addDays(last, REVIEW_DAYS[stage - 1]) }
}

export function computeStats(index: QuantIndex, progress: StudyProgress[], now: Date, dayStart = 240): QuantStats {
  const today = logicalDay(now, dayStart)
  const byId = new Map(progress.filter((p) => p.examId === QUANT_EXAM).map((p) => [p.id.slice(QUANT_EXAM.length + 1), p]))
  const solved = new Set([...byId].filter(([, p]) => p.done).map(([id]) => id))

  const moduleShare = new Map<string, number>()
  for (const track of index.tracks)
    for (const mod of track.module) {
      const n = mod.uebungen.length
      moduleShare.set(mod.id, n ? mod.uebungen.filter((e) => solved.has(e.id)).length / n : 0)
    }

  const moduleState = new Map<string, ModuleState>()
  const trackShare = new Map<string, number>()
  let next: QuantStats['next'] = null
  for (const track of index.tracks) {
    let total = 0
    let done = 0
    track.module.forEach((mod, i) => {
      total += mod.uebungen.length
      done += mod.uebungen.filter((e) => solved.has(e.id)).length
      const share = moduleShare.get(mod.id) ?? 0
      let state: ModuleState
      if (!mod.uebungen.length) state = 'soon'
      else if (!track.freigeschaltet) state = 'locked'
      else {
        const prevOk = i === 0 || (moduleShare.get(track.module[i - 1].id) ?? 0) >= UNLOCK_SHARE || !track.module[i - 1].uebungen.length
        const reqOk = mod.voraussetzungen.every((id) => (moduleShare.get(id) ?? 0) >= UNLOCK_SHARE)
        state = !(prevOk && reqOk) ? 'locked' : share >= 1 ? 'done' : 'open'
      }
      moduleState.set(mod.id, state)
      if (!next && state === 'open') {
        const exercise = mod.uebungen.find((e) => !solved.has(e.id))
        if (exercise) next = { track, module: mod, exercise }
      }
    })
    trackShare.set(track.id, total ? done / total : 0)
  }

  const due: QuantStats['due'] = []
  const perDay = new Map<DayKey, number>()
  let xp = 0
  for (const [exerciseId, p] of byId) {
    xp += p.xp
    const r = reviewState(p.attempts, dayStart)
    if (r.dueDay && r.dueDay <= today) due.push({ exerciseId, dueDay: r.dueDay, stage: r.stage })
    for (const day of passedDays(p.attempts, dayStart)) perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }
  due.sort((a, b) => a.dueDay.localeCompare(b.dueDay))

  let streak = 0
  // Today without a solve does not break the streak yet.
  let day = perDay.has(today) ? today : addDays(today, -1)
  while (perDay.has(day)) {
    streak += 1
    day = addDays(day, -1)
  }

  return { solved, moduleShare, moduleState, trackShare, due, next, solvedToday: perDay.get(today) ?? 0, streak, xp, perDay }
}

/** XP for a solve: the first one counts by difficulty, a review on its due day a little. */
export function xpForSolve(schwierigkeit: number, firstTime: boolean): number {
  return firstTime ? 10 * Math.max(1, Math.min(5, schwierigkeit)) : 5
}

// ---------------------------------------------------------------- Checking output (Masterplan's runner)

export type Comparison = 'exakt' | 'gleitkomma' | 'json'

export function normalizeLines(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/\s+$/, ''))
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines
}

function tokensEqual(expected: string, actual: string, tolerance: number): boolean {
  const e = expected.split(/\s+/).filter(Boolean)
  const a = actual.split(/\s+/).filter(Boolean)
  if (e.length !== a.length) return false
  return e.every((token, i) => {
    if (token === a[i]) return true
    const ef = Number(token)
    const af = Number(a[i])
    if (!Number.isFinite(ef) || !Number.isFinite(af) || token.trim() === '' || a[i].trim() === '') return false
    return Math.abs(ef - af) <= tolerance * Math.max(1, Math.abs(ef))
  })
}

/** Deep equality like Python's == on parsed JSON (2.0 equals 2). */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return a === b
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => jsonEqual(x, b[i]))
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a).sort()
    const kb = Object.keys(b).sort()
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && jsonEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  }
  return a === b
}

export type Mismatch = { zeile: number; erwartet: string | null; erhalten: string | null }

export function compareOutput(expected: string, actual: string, comparison: Comparison = 'exakt', tolerance = 1e-6): Mismatch | null {
  if (comparison === 'json') {
    // Same text is equal. Otherwise compare parsed values (2.0 == 2), but not with integers beyond what a
    // JavaScript number holds exactly: there only the text counts.
    if (expected.trim() === actual.trim()) return null
    const huge = /\d{16,}/
    try {
      if (!huge.test(expected) && !huge.test(actual) && jsonEqual(JSON.parse(expected), JSON.parse(actual))) return null
    } catch {
      // falls through to the line comparison
    }
  }
  const e = normalizeLines(expected)
  const a = normalizeLines(actual)
  for (let i = 0; i < Math.max(e.length, a.length); i++) {
    const ex = e[i] ?? null
    const ac = a[i] ?? null
    const same = ex !== null && ac !== null && (ex === ac || (comparison === 'gleitkomma' && tokensEqual(ex, ac, tolerance)))
    if (!same) return { zeile: i + 1, erwartet: ex, erhalten: ac }
  }
  return null
}

/** A quiz answer: one option index, several (any order), or a typed number/text. */
export function quizCorrect(question: QuizQuestion, answer: number | number[] | string): boolean {
  const right = question.richtig
  if (Array.isArray(right)) {
    if (!Array.isArray(answer)) return false
    return [...right].sort().join(',') === [...answer].sort().join(',')
  }
  if (question.optionen?.length) return answer === right
  const typed = String(answer).trim().replace(',', '.')
  const goal = String(right).trim()
  if (typed === goal) return true
  const a = Number(typed)
  const b = Number(goal)
  return typed !== '' && Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-9
}

/** German explanation of a Python error, so a crash says what to look at. */
export function explainError(stderr: string): string | null {
  const last = stderr.trim().split('\n').pop() ?? ''
  const rules: [RegExp, string][] = [
    [/SyntaxError: .*(was never closed|unexpected EOF)/, 'Eine Klammer oder ein Anführungszeichen ist nicht geschlossen.'],
    [/SyntaxError: expected ':'/, 'Nach if, for, while, def oder else fehlt der Doppelpunkt.'],
    [/SyntaxError/, 'Python versteht die Zeile nicht (Tippfehler, fehlende Klammer oder fehlender Doppelpunkt).'],
    [/IndentationError/, 'Die Einrückung passt nicht: Alles im selben Block braucht gleich viele Leerzeichen (4 pro Ebene).'],
    [/NameError: name '(\w+)'/, 'Den Namen gibt es (noch) nicht: Tippfehler oder Variable vor der Zuweisung benutzt?'],
    [/TypeError: can only concatenate str/, 'String und Zahl lassen sich nicht mit + verbinden. Nutze str(x), int(x) oder einen f-String.'],
    [/TypeError: unsupported operand type\(s\).*'str'/, 'Du rechnest mit einem String. input() liefert immer Text: int(input()) wandelt um.'],
    [/TypeError/, 'Ein Wert hat den falschen Typ für diese Operation.'],
    [/ValueError: invalid literal for int/, 'int() hat Text bekommen, der keine ganze Zahl ist. Mehrere Zahlen in einer Zeile? Dann .split() benutzen.'],
    [/ValueError: not enough values to unpack|too many values to unpack/, 'Links und rechts vom = stehen unterschiedlich viele Werte.'],
    [/IndexError/, 'Ein Index liegt außerhalb der Liste (erlaubt sind 0 bis len-1).'],
    [/KeyError/, 'Diesen Schlüssel gibt es im Dictionary nicht. d.get(k, 0) liefert einen Standardwert.'],
    [/ZeroDivisionError/, 'Division durch 0.'],
    [/EOFError/, 'Dein Programm liest mehr Zeilen mit input(), als die Eingabe hat.'],
    [/RecursionError/, 'Die Rekursion hört nicht auf: Fehlt der Basisfall?'],
    [/AttributeError/, 'Diese Methode oder dieses Attribut gibt es für den Typ nicht.'],
  ]
  for (const [pattern, text] of rules) if (pattern.test(last) || pattern.test(stderr)) return text
  return null
}
