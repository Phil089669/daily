type Props = {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  /** Hides the label visually when the row shows it already. */
  hideLabel?: boolean
}

/** iOS switch. Fixed in pixels like on iOS, where switches do not grow with the text size. */
export function Toggle({ label, checked, onChange, hideLabel = false }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={hideLabel ? label : undefined}
      onClick={() => onChange(!checked)}
      className="group inline-flex shrink-0 items-center gap-3 focus-visible:outline-none"
    >
      {!hideLabel && <span>{label}</span>}
      <span
        aria-hidden="true"
        className={`relative h-[31px] w-[51px] rounded-full transition-colors duration-200 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-accent ${checked ? 'bg-ink' : 'bg-fill'}`}
      >
        <span
          className={`absolute top-[2px] left-[2px] size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgb(0_0_0/0.15),0_3px_1px_rgb(0_0_0/0.06)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.25,1.15)] motion-reduce:transition-none ${checked ? 'translate-x-[20px]' : ''}`}
        />
      </span>
    </button>
  )
}
