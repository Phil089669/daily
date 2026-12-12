type Option<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  name: string
  legend: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
}

/**
 * iOS segmented control: a raised thumb slides to the chosen option. Built on radio buttons so
 * keyboard and screen readers work as usual.
 */
export function Segmented<T extends string>({ name, legend, options, value, onChange }: Props<T>) {
  const index = Math.max(0, options.findIndex((option) => option.value === value))
  return (
    <fieldset className="relative grid rounded-[0.5625rem] bg-fill p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <legend className="sr-only">{legend}</legend>
      <span
        aria-hidden="true"
        className="absolute top-0.5 bottom-0.5 left-0.5 rounded-[0.4375rem] bg-thumb shadow-[0_3px_8px_rgb(0_0_0/0.12),0_3px_1px_rgb(0_0_0/0.04)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.25,1)] motion-reduce:transition-none"
        style={{ width: `calc((100% - 0.25rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((option) => (
        <label key={option.value} className="relative">
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="peer sr-only"
          />
          <span className="grid h-8 cursor-pointer place-items-center rounded-[0.4375rem] px-2 text-center text-small font-medium peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
