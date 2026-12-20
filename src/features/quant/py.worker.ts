/// <reference lib="webworker" />
// Runs Python (Pyodide, CPython in WebAssembly) off the main thread. The page kills this worker when a test
// runs past its time limit, so an endless loop can never freeze the app.

const PYODIDE_VERSION = '314.0.8'
const INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`

type Pyodide = { runPython: (code: string) => unknown; globals: { get: (name: string) => (...args: unknown[]) => string } }

const HARNESS = String.raw`
import sys, io, json, traceback

def __quant_run(code, stdin, func, args_json):
    out, err = io.StringIO(), io.StringIO()
    old = sys.stdin, sys.stdout, sys.stderr
    sys.stdin, sys.stdout, sys.stderr = io.StringIO(stdin), out, err
    ok = True
    try:
        g = {"__name__": "loesung" if func else "__main__", "__builtins__": __builtins__}
        exec(compile(code, "main.py", "exec"), g)
        if func:
            fn = g.get(func)
            if fn is None:
                raise NameError("Funktion " + func + " nicht gefunden – heißt sie genau so?")
            res = fn(*json.loads(args_json))
            out.write(json.dumps(res, ensure_ascii=False, sort_keys=True) + "\n")
    except SystemExit as e:
        if e.code not in (None, 0):
            ok = False
    except BaseException as e:
        ok = False
        te = traceback.TracebackException.from_exception(e)
        te.stack = traceback.StackSummary.from_list([f for f in te.stack if f.filename == "main.py"])
        err.write("".join(te.format()))
    finally:
        sys.stdin, sys.stdout, sys.stderr = old
    return json.dumps({"ok": ok, "stdout": out.getvalue(), "stderr": err.getvalue()})
`

let ready: Promise<Pyodide> | null = null

async function boot(): Promise<Pyodide> {
  const mod = (await import(/* @vite-ignore */ `${INDEX_URL}pyodide.mjs`)) as { loadPyodide: (o: { indexURL: string }) => Promise<Pyodide> }
  const py = await mod.loadPyodide({ indexURL: INDEX_URL })
  py.runPython(HARNESS)
  return py
}

export type WorkerRequest = { id: number; kind: 'init' } | { id: number; kind: 'run'; code: string; stdin: string; func: string; args: string }
export type WorkerResponse = { id: number; ok: boolean; stdout: string; stderr: string; ms: number; error?: string }

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    ready ??= boot()
    const py = await ready
    if (msg.kind === 'init') {
      self.postMessage({ id: msg.id, ok: true, stdout: '', stderr: '', ms: 0 } satisfies WorkerResponse)
      return
    }
    const start = performance.now()
    const raw = py.globals.get('__quant_run')(msg.code, msg.stdin, msg.func, msg.args)
    const result = JSON.parse(raw) as { ok: boolean; stdout: string; stderr: string }
    self.postMessage({ id: msg.id, ...result, ms: Math.round(performance.now() - start) } satisfies WorkerResponse)
  } catch (error) {
    ready = null
    self.postMessage({ id: msg.id, ok: false, stdout: '', stderr: '', ms: 0, error: String(error) } satisfies WorkerResponse)
  }
}
