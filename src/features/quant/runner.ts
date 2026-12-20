import { compareOutput, type CallTest, type IoTest, type Mismatch, type QuantExercise } from '../../domain/quant.ts'
import type { WorkerRequest, WorkerResponse } from './py.worker.ts'

/** Python in WebAssembly is slower than on the PC: Masterplan's factor 3 for Python, times 2. */
const SLOWDOWN = 6
const MIN_LIMIT_MS = 2500

export type RunnerStatus = 'idle' | 'loading' | 'ready' | 'error'

type Pending = { resolve: (r: WorkerResponse) => void; timer: ReturnType<typeof setTimeout> | null }

class PythonRunner {
  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private pending = new Map<number, Pending>()
  private nextId = 1
  status: RunnerStatus = 'idle'
  private listeners = new Set<(s: RunnerStatus) => void>()

  subscribe(fn: (s: RunnerStatus) => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private set(status: RunnerStatus) {
    this.status = status
    for (const fn of this.listeners) fn(status)
  }

  private spawn(): Worker {
    const worker = new Worker(new URL('./py.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const entry = this.pending.get(event.data.id)
      if (!entry) return
      if (entry.timer) clearTimeout(entry.timer)
      this.pending.delete(event.data.id)
      entry.resolve(event.data)
    }
    return worker
  }

  private send(req: WorkerRequest extends infer R ? (R extends WorkerRequest ? Omit<R, 'id'> : never) : never, timeoutMs: number | null): Promise<WorkerResponse | 'timeout'> {
    this.worker ??= this.spawn()
    const id = this.nextId++
    return new Promise((resolve) => {
      const timer =
        timeoutMs === null
          ? null
          : setTimeout(() => {
              // An endless loop: the only way out is to kill the worker. Python loads again on the next run.
              this.pending.delete(id)
              this.kill()
              resolve('timeout')
            }, timeoutMs)
      this.pending.set(id, { resolve, timer })
      this.worker!.postMessage({ ...req, id } as WorkerRequest)
    })
  }

  private kill() {
    this.worker?.terminate()
    this.worker = null
    this.ready = null
    for (const [, entry] of this.pending) {
      if (entry.timer) clearTimeout(entry.timer)
      entry.resolve({ id: 0, ok: false, stdout: '', stderr: '', ms: 0, error: 'abgebrochen' })
    }
    this.pending.clear()
    this.set('idle')
  }

  /** Loads Python (about 10 MB the first time, then from the cache). */
  warmUp(): Promise<void> {
    this.ready ??= (async () => {
      this.set('loading')
      const r = await this.send({ kind: 'init' }, null)
      if (r === 'timeout' || r.error) {
        this.ready = null
        this.set('error')
        throw new Error(r === 'timeout' ? 'Zeitüberschreitung' : r.error)
      }
      this.set('ready')
    })()
    return this.ready
  }

  async run(code: string, stdin: string, func: string, args: string, limitMs: number): Promise<WorkerResponse | 'timeout'> {
    await this.warmUp()
    return this.send({ kind: 'run', code, stdin, func, args }, limitMs)
  }

  stop() {
    this.kill()
  }
}

export const python = new PythonRunner()

export type CaseStatus = 'ok' | 'falsch' | 'fehler' | 'zeit'
export type CaseResult = {
  index: number
  example: boolean
  status: CaseStatus
  ms: number
  /** Shown for examples only; hidden tests stay hidden. */
  input?: string
  call?: string
  expected?: string
  actual?: string
  mismatch?: Mismatch | null
  stderr?: string
}

const isCall = (t: IoTest | CallTest): t is CallTest => 'args' in t

function callText(func: string, args: string): string {
  return `${func}(${args.trim().slice(1, -1)})`
}

export function limitFor(exercise: QuantExercise): number {
  return Math.max(MIN_LIMIT_MS, (exercise.zeitlimitMs ?? 1000) * SLOWDOWN)
}

/** Runs the code against the examples (with details) and, if `hidden`, the hidden tests (pass/fail only). */
export async function runTests(
  exercise: QuantExercise,
  code: string,
  hidden: boolean,
  onCase: (r: CaseResult) => void,
  signal: { stop: boolean },
): Promise<CaseResult[]> {
  const examples = exercise.beispiele ?? []
  const cases = [...examples.map((t) => ({ t, example: true })), ...(hidden ? (exercise.tests ?? []).map((t) => ({ t, example: false })) : [])]
  const func = exercise.schnittstelle === 'funktion' ? (exercise.funktion ?? '') : ''
  const comparison = exercise.vergleich ?? 'exakt'
  const results: CaseResult[] = []
  for (const [index, { t, example }] of cases.entries()) {
    if (signal.stop) break
    const stdin = isCall(t) ? '' : t.ein
    const args = isCall(t) ? t.args : ''
    const expected = isCall(t) ? t.erwartet : t.aus
    const r = await python.run(code, stdin, func, args, limitFor(exercise))
    let result: CaseResult
    if (r === 'timeout') result = { index, example, status: 'zeit', ms: limitFor(exercise) }
    else if (r.error) result = { index, example, status: 'fehler', ms: 0, stderr: `Python konnte nicht laufen: ${r.error}` }
    else if (!r.ok) result = { index, example, status: 'fehler', ms: r.ms, stderr: r.stderr, actual: r.stdout }
    else {
      const mismatch = compareOutput(expected, r.stdout, comparison, exercise.toleranz ?? 1e-6)
      result = { index, example, status: mismatch ? 'falsch' : 'ok', ms: r.ms, mismatch, actual: r.stdout }
    }
    if (example) {
      result.input = isCall(t) ? undefined : t.ein
      result.call = isCall(t) ? callText(func, t.args) : undefined
      result.expected = expected
    } else {
      // Hidden tests never show their data, only that they failed and where.
      delete result.actual
      if (result.mismatch) result.mismatch = { zeile: result.mismatch.zeile, erwartet: null, erhalten: null }
      if (result.status === 'fehler' && result.stderr) result.stderr = result.stderr.trim().split('\n').pop()
    }
    results.push(result)
    onCase(result)
    // A crash or timeout in an example: the hidden tests would fail the same way.
    if (example && result.status !== 'ok' && hidden) break
  }
  return results
}

/** Runs once with own input (the "Ausführen" button). */
export async function runOnce(exercise: QuantExercise, code: string, stdin: string) {
  const func = exercise.schnittstelle === 'funktion' ? (exercise.funktion ?? '') : ''
  if (func) {
    // With a function interface there is no stdin: the input box holds the arguments as JSON.
    // Kept as text (big integers stay exact); a single value is wrapped into a list.
    let args = stdin.trim() || '[]'
    try {
      JSON.parse(args)
      if (!args.startsWith('[')) args = `[${args}]`
    } catch {
      return { status: 'fehler' as const, stdout: '', stderr: 'Die Argumente bitte als JSON-Liste eingeben, z. B. [1234] oder [[1, 2, 3], 5].', ms: 0 }
    }
    const r = await python.run(code, '', func, args, limitFor(exercise))
    if (r === 'timeout') return { status: 'zeit' as const, stdout: '', stderr: '', ms: limitFor(exercise) }
    return { status: r.ok ? ('ok' as const) : ('fehler' as const), stdout: r.stdout, stderr: r.error ?? r.stderr, ms: r.ms }
  }
  const r = await python.run(code, stdin, '', '', limitFor(exercise))
  if (r === 'timeout') return { status: 'zeit' as const, stdout: '', stderr: '', ms: limitFor(exercise) }
  return { status: r.ok ? ('ok' as const) : ('fehler' as const), stdout: r.stdout, stderr: r.error ?? r.stderr, ms: r.ms }
}
