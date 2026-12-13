import { ArrowUpRight } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router'

/** A thin ring with the share in the middle, like a dashboard gauge. */
export function ReadinessRing({ value, size = 76, light = false, label }: { value: number; size?: number; light?: boolean; label?: string }) {
  const stroke = Math.max(3, size / 22)
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const share = Math.max(0, Math.min(1, value))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(share * 100)} % bereit`}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90" width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} stroke={light ? 'rgb(255 255 255 / 0.2)' : 'var(--fill)'} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke={light ? '#fff' : 'var(--accent)'}
          strokeDasharray={`${share * circumference} ${circumference}`}
          className="transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span aria-hidden="true" className="absolute inset-0 grid place-content-center text-center leading-none">
        <span className="num-display" style={{ fontSize: size * 0.3 }}>
          {Math.round(share * 100)}
          <span className="text-[0.45em] tracking-normal opacity-70">%</span>
        </span>
      </span>
    </div>
  )
}

/** The small round arrow in the corner of a box. */
export function ArrowLink({ to, label, light = false }: { to: string; label: string; light?: boolean }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={`pressable grid size-9 shrink-0 place-items-center rounded-full ${light ? 'bg-white/18 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.3)]' : 'chip-ring bg-fill text-fg'}`}
    >
      <ArrowUpRight size={17} strokeWidth={2.2} />
    </Link>
  )
}

export function Bar({ value, light = false, className = '' }: { value: number; light?: boolean; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full ${light ? 'bg-white/20' : 'bg-fill'} ${className}`}>
      <div
        className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${light ? 'bg-white' : 'bg-accent'}`}
        style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }}
      />
    </div>
  )
}

/** **bold** inside a line. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={index} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  )
}

/** The little Markdown the AI writes: paragraphs, "- " lists and **bold**. */
export function RichText({ text, className = '' }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n{2,}/)
  return (
    <div className={`space-y-3 leading-relaxed ${className}`}>
      {blocks.map((block, index) => {
        const lines = block.split('\n').filter((line) => line.trim() !== '')
        if (lines.length && lines.every((line) => /^\s*([-*•]|\d+\.)\s+/.test(line))) {
          const ordered = /^\s*\d+\./.test(lines[0])
          const List = ordered ? 'ol' : 'ul'
          return (
            <List key={index} className={`space-y-1.5 pl-5 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-muted`}>
              {lines.map((line, item) => (
                <li key={item}>{inline(line.replace(/^\s*([-*•]|\d+\.)\s+/, ''))}</li>
              ))}
            </List>
          )
        }
        if (lines.length === 1 && /^#{1,4}\s/.test(lines[0])) {
          return (
            <h3 key={index} className="pt-1 font-semibold">
              {lines[0].replace(/^#+\s/, '')}
            </h3>
          )
        }
        return (
          <p key={index}>
            {lines.map((line, item) => (
              <Fragment key={item}>
                {item > 0 && <br />}
                {inline(line)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}
