import { Check } from 'lucide-react'
import { fieldLabel, textInput } from '../../components/styles.ts'
import { blockKinds, colorNames, kindLabels, type BlockKind, type ColorName, type Project } from '../../domain/plan.ts'
import { colorLabels, kindColor, tint, weekdayShort } from './format.ts'


export function KindPicker({ value, onChange }: { value: BlockKind; onChange: (kind: BlockKind) => void }) {
  return (
    <fieldset>
      <legend className={fieldLabel}>Art</legend>
      <div className="flex flex-wrap gap-2">
        {blockKinds.map((kind) => {
          const selected = kind === value
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(kind)}
              className={`pressable inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-small font-medium ${selected ? 'bg-fg text-paper' : 'bg-fill'}`}
            >
              <span aria-hidden="true" className="size-2.5 rounded-full" style={tint(kindColor(kind))} />
              {kindLabels[kind]}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  return (
    <fieldset>
      <legend className={fieldLabel}>Wochentage</legend>
      <div className="grid grid-cols-7 gap-1">
        {weekdayShort.map((label, index) => {
          const selected = value.includes(index)
          return (
            <button
              key={label}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? value.filter((day) => day !== index) : [...value, index].sort((a, b) => a - b))}
              className={`pressable h-11 rounded-full text-small font-semibold ${selected ? 'bg-accent text-white' : 'bg-fill text-fg'}`}
            >
              {label}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex gap-2 text-small">
        <button type="button" className="pressable rounded-md px-1 text-accent" onClick={() => onChange([0, 1, 2, 3, 4])}>
          Mo–Fr
        </button>
        <button type="button" className="pressable rounded-md px-1 text-accent" onClick={() => onChange([5, 6])}>
          Wochenende
        </button>
        <button type="button" className="pressable rounded-md px-1 text-accent" onClick={() => onChange([0, 1, 2, 3, 4, 5, 6])}>
          Täglich
        </button>
      </div>
    </fieldset>
  )
}

export function ProjectSelect({ id, projects, value, onChange }: { id: string; projects: Project[]; value: string | null; onChange: (id: string | null) => void }) {
  return (
    <div>
      <label htmlFor={id} className={fieldLabel}>
        Projekt
      </label>
      <select id={id} className={`${textInput} w-full`} value={value ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">Kein Projekt</option>
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>
    </div>
  )
}

export function ColorPicker({ value, onChange }: { value: ColorName; onChange: (color: ColorName) => void }) {
  return (
    <fieldset>
      <legend className={fieldLabel}>Farbe</legend>
      <div className="flex flex-wrap gap-2.5">
        {colorNames.map((color) => {
          const selected = color === value
          return (
            <button
              key={color}
              type="button"
              aria-pressed={selected}
              aria-label={colorLabels[color]}
              onClick={() => onChange(color)}
              className={`pressable grid size-9 place-items-center rounded-full text-white ${selected ? 'ring-2 ring-fg ring-offset-2 ring-offset-paper' : ''}`}
              style={tint(color)}
            >
              {selected && <Check size={18} strokeWidth={3} />}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function TimeFields({
  start,
  end,
  onStart,
  onEnd,
  required = true,
}: {
  start: string
  end: string
  onStart: (value: string) => void
  onEnd: (value: string) => void
  required?: boolean
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor="start" className={fieldLabel}>
          Beginn
        </label>
        <input id="start" type="time" className={`${textInput} w-full`} value={start} onChange={(event) => onStart(event.target.value)} required={required} />
      </div>
      <div>
        <label htmlFor="end" className={fieldLabel}>
          Ende
        </label>
        <input id="end" type="time" className={`${textInput} w-full`} value={end} onChange={(event) => onEnd(event.target.value)} required={required} />
      </div>
    </div>
  )
}
