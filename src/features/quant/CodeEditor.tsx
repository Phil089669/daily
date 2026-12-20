import { useRef, type KeyboardEvent } from 'react'

const SYMBOLS = ['⇥', '(', ')', ':', '[', ']', '"', '=', '+', '-', '*', '/', '%', '<', '>', '{', '}', ',', '.', '_', "'", '#']
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" }

type Props = { value: string; onChange: (code: string) => void; label: string; minRows?: number }

/** Plain textarea made for code on a phone: line numbers, 4-space tabs, auto-indent, a symbol row. */
export function CodeEditor({ value, onChange, label, minRows = 12 }: Props) {
  const area = useRef<HTMLTextAreaElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const lines = Math.max(minRows, value.split('\n').length)

  function replace(start: number, end: number, text: string, caret = start + text.length) {
    const next = value.slice(0, start) + text + value.slice(end)
    onChange(next)
    requestAnimationFrame(() => {
      const el = area.current
      if (!el) return
      el.focus()
      el.setSelectionRange(caret, caret)
    })
  }

  function insert(symbol: string) {
    const el = area.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    if (symbol === '⇥') return replace(s, e, '    ')
    const close = PAIRS[symbol]
    if (close && s !== e) return replace(s, e, symbol + value.slice(s, e) + close)
    replace(s, e, symbol)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const el = event.currentTarget
    const { selectionStart: s, selectionEnd: e } = el
    if (event.key === 'Tab') {
      event.preventDefault()
      if (event.shiftKey) {
        const lineStart = value.lastIndexOf('\n', s - 1) + 1
        const spaces = /^ {1,4}/.exec(value.slice(lineStart))?.[0].length ?? 0
        if (spaces) replace(lineStart, lineStart + spaces, '', Math.max(lineStart, s - spaces))
      } else replace(s, e, '    ')
      return
    }
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      const lineStart = value.lastIndexOf('\n', s - 1) + 1
      const line = value.slice(lineStart, s)
      const indent = /^\s*/.exec(line)?.[0] ?? ''
      const extra = /:\s*(#.*)?$/.test(line) ? '    ' : ''
      replace(s, e, `\n${indent}${extra}`)
      return
    }
    if (event.key === 'Backspace' && s === e && s > 0) {
      // Delete a whole indent step at once.
      const lineStart = value.lastIndexOf('\n', s - 1) + 1
      const before = value.slice(lineStart, s)
      if (before.length > 0 && /^ +$/.test(before) && before.length % 4 === 0) {
        event.preventDefault()
        replace(s - 4, s, '')
      }
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--q-edge)] bg-[rgb(8_6_5/0.78)]">
      <div className="flex max-h-[60dvh] min-h-[14rem] overflow-auto">
        <div ref={gutter} aria-hidden="true" className="q-editor sticky left-0 shrink-0 bg-[rgb(8_6_5/0.95)] py-3 pr-2 pl-3 text-right text-[var(--q-dim)] select-none">
          {Array.from({ length: lines }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={area}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          rows={lines}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          className="q-editor min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-3 pr-3 pl-1 whitespace-pre outline-none"
          style={{ minWidth: '100%' }}
        />
      </div>
      <div className="no-scrollbar flex gap-1 overflow-x-auto border-t border-[var(--q-edge)] bg-black/40 px-1.5 py-1.5" aria-label="Zeichen einfügen">
        {SYMBOLS.map((s) => (
          <button
            key={s}
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => insert(s)}
            aria-label={s === '⇥' ? 'Einrücken' : `${s} einfügen`}
            className="q-mono grid h-9 min-w-9 shrink-0 place-items-center rounded-md border border-[var(--q-edge)] bg-white/[0.04] px-2 text-[0.9375rem] text-[var(--q-amber-2)] active:bg-[rgb(255_159_74/0.2)]"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  )
}
