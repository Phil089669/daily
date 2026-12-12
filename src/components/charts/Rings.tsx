export type RingValue = {
  label: string
  /** 0…1; more than 1 is shown as a full ring. */
  progress: number
  /** A CSS colour, e.g. "var(--chart-focus)". */
  color: string
}

type Props = {
  rings: RingValue[]
  /** Outer size in rem. */
  size: number
  /** Stroke width relative to the size; thinner for small rings. */
  thickness?: number
  /** Accessible summary; when missing the rings are decorative. */
  label?: string
  /** Tracks only, for days that have not come yet. */
  empty?: boolean
}

const viewBox = 100

/** Concentric progress rings, as in Apple's activity rings: outermost first. */
export function Rings({ rings, size, thickness = 0.12, label, empty = false }: Props) {
  const stroke = viewBox * thickness
  const gap = stroke * 0.18
  return (
    <svg
      viewBox={`0 0 ${viewBox} ${viewBox}`}
      style={{ width: `${size}rem`, height: `${size}rem` }}
      className="shrink-0 -rotate-90"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {rings.map((ring, index) => {
        const radius = viewBox / 2 - stroke / 2 - index * (stroke + gap)
        if (radius <= stroke / 2) return null
        const circumference = 2 * Math.PI * radius
        const share = empty ? 0 : Math.min(1, Math.max(0, ring.progress))
        return (
          <g key={ring.label}>
            <circle
              cx={viewBox / 2}
              cy={viewBox / 2}
              r={radius}
              fill="none"
              strokeWidth={stroke}
              stroke={ring.color}
              strokeOpacity={0.2}
            />
            {share > 0 && (
              <circle
                cx={viewBox / 2}
                cy={viewBox / 2}
                r={radius}
                fill="none"
                strokeWidth={stroke}
                strokeLinecap="round"
                stroke={ring.color}
                strokeDasharray={`${share * circumference} ${circumference}`}
                className="transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none"
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}
