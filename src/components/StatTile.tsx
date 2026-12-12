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
}

/** One headline number with its label, like a tile in Apple Health. */
export function StatTile({ label, value, detail, tone = 'neutral', icon: Icon, color }: Props) {
  return (
    <div className="card flex flex-col rounded-2xl p-4">
      <p className="flex items-center gap-1.5 text-small font-semibold" style={{ color }}>
        <Icon size={15} strokeWidth={2.4} aria-hidden="true" />
        <span className="text-fg">{label}</span>
      </p>
      <p className="mt-2 text-heading leading-tight font-bold [font-variant-numeric:normal]">{value}</p>
      {detail && (
        <p className={`mt-0.5 text-caption ${tone === 'good' ? 'text-ink' : tone === 'bad' ? 'text-redpen' : 'text-muted'}`}>{detail}</p>
      )}
    </div>
  )
}
