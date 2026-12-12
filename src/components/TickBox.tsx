type Props = {
  done: boolean
  skipped: boolean
  /** Taps so far, for counters; null for a plain habit. */
  count: number | null
  /** Daily goal of a counter; the ring fills towards it. */
  target?: number
  /** Plays the fill and the stroke; only right after the user ticked. */
  animate: boolean
}

const radius = 12
const circumference = 2 * Math.PI * radius

/** A check circle as in Reminders. Counters show their progress as a ring around the count. */
export function TickBox({ done, skipped, count, target = 1, animate }: Props) {
  const progress = count !== null && target > 1 ? Math.min(1, count / target) : 0
  return (
    <span className="relative size-7 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 28 28" className="absolute inset-0 size-7">
        {done ? (
          <>
            <circle cx="14" cy="14" r="13" className={`fill-ink ${animate ? 'tick-fill' : ''}`} />
            <path
              d="M8.5 14.5l3.6 3.6 7.4-7.6"
              fill="none"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              className={`stroke-white ${animate ? 'tick-draw' : ''}`}
            />
          </>
        ) : (
          <>
            <circle
              cx="14"
              cy="14"
              r={radius}
              fill="none"
              strokeWidth="1.75"
              strokeDasharray={skipped ? '2.5 3' : undefined}
              className="stroke-muted/70"
            />
            {progress > 0 && (
              <circle
                cx="14"
                cy="14"
                r={radius}
                fill="none"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={`${progress * circumference} ${circumference}`}
                transform="rotate(-90 14 14)"
                className="stroke-ink transition-[stroke-dasharray] duration-300 ease-out"
              />
            )}
          </>
        )}
      </svg>
      {(skipped || (!done && count !== null && count > 0)) && (
        <span className="absolute inset-0 grid place-items-center text-caption font-semibold">
          {skipped ? <span className="text-muted">–</span> : count}
        </span>
      )}
    </span>
  )
}
