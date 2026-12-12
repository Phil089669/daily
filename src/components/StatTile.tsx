import type { LucideIcon } from 'lucide-react'

type Props = {
  label: string
  value: string
  /** A comparison or context line, e.g. "+40 Min. zur Vorwoche". */
  detail?: string
  /** Whether the change in `detail` is good news, bad news or neither. */
  tone?: 'good' | 'bad' | 'neutral'
  icon: LucideIcon
  color: string
  /** Three in a row on a phone: tighter padding and type below the `sm` breakpoint. */
  compact?: boolean
}

/** "1:05 Std." → number "1:05" and unit "Std.", so the unit can sit smaller next to the number. */
const withUnit = /^(.*\d)\s?(Min\.|Std\.|%)$/

/** One headline number with its label, like a tile in Apple Health. */
export function StatTile({ label, value, detail, tone = 'neutral', icon: Icon, color, compact = false }: Props) {
  const parts = withUnit.exec(value)
  return (
    <div className={`card flex flex-col rounded-2xl ${compact ? 'p-3 sm:p-4' : 'p-4'}`}>
      <p className={`flex items-center gap-1.5 font-semibold ${compact ? 'text-caption sm:text-small' : 'text-small'}`} style={{ color }}>
        <Icon size={15} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
        <span className="text-fg">{label}</span>
      </p>
      <p
        className={`mt-2 leading-tight font-bold whitespace-nowrap [font-variant-numeric:normal] ${compact ? 'text-[1.45rem] sm:text-heading' : 'text-heading'}`}
      >
        {parts ? (
          <>
            {parts[1]}
            <span className="ml-1 text-small font-semibold text-muted">{parts[2]}</span>
          </>
        ) : (
          value
        )}
      </p>
      {detail && (
        <p className={`mt-0.5 text-caption ${tone === 'good' ? 'text-ink' : tone === 'bad' ? 'text-redpen' : 'text-muted'}`}>{detail}</p>
      )}
    </div>
  )
}
