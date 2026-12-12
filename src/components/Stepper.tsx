import { Minus, Plus } from 'lucide-react'

type Props = {
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  /** Names the value for screen readers, e.g. "Tagesziel". */
  label: string
}

export function Stepper({ value, min, max, onChange, label }: Props) {
  return (
    <div className="inline-flex items-center gap-3" role="group" aria-label={label}>
      <output className="min-w-8 text-center text-title font-semibold" aria-live="polite">
        {value}
      </output>
      <div className="inline-flex h-8 items-center rounded-lg bg-fill">
        <button
          type="button"
          className="grid h-8 w-11 place-items-center text-fg active:bg-fill disabled:opacity-30"
          onClick={() => onChange(value - 1)}
          disabled={value <= min}
          aria-label={`${label} verringern`}
        >
          <Minus size={18} />
        </button>
        <span aria-hidden="true" className="h-4.5 w-px bg-rule" />
        <button
          type="button"
          className="grid h-8 w-11 place-items-center text-fg active:bg-fill disabled:opacity-30"
          onClick={() => onChange(value + 1)}
          disabled={value >= max}
          aria-label={`${label} erhöhen`}
        >
          <Plus size={18} />
        </button>
      </div>
    </div>
  )
}
