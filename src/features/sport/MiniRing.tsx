import { Check, type LucideIcon } from 'lucide-react'

type Props = { done: number; total: number; checked: boolean; icon: LucideIcon }

const radius = 15.5
const circumference = 2 * Math.PI * radius

/** A small progress ring with an icon; full and ticked once the workout is done. */
export function MiniRing({ done, total, checked, icon: Icon }: Props) {
  const share = total > 0 ? Math.min(1, done / total) : 0
  return (
    <span className="relative grid size-10 shrink-0 place-items-center" aria-hidden="true">
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90">
        <circle cx="18" cy="18" r={radius} fill="none" strokeWidth="3.5" className="stroke-sport" strokeOpacity={0.2} />
        {share > 0 && (
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="stroke-sport transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
            strokeDasharray={`${share * circumference} ${circumference}`}
          />
        )}
      </svg>
      {checked ? (
        <span className="grid size-6 place-items-center rounded-full bg-sport text-white">
          <Check size={15} strokeWidth={3.2} />
        </span>
      ) : (
        <Icon size={17} className="text-sport" />
      )}
    </span>
  )
}
