import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type Props = {
  title: string
  icon: LucideIcon
  /** Colour of the icon tile, e.g. "var(--sys-blue)". */
  color: string
  /** A link or button on the right of the title, e.g. "Bearbeiten". */
  action?: ReactNode
  /** Lists bring their own row padding; everything else gets the card's padding. */
  flush?: boolean
  className?: string
  children: ReactNode
  /** Used for aria-labelledby; must be unique on the page. */
  id: string
}

/** A dashboard card like an iOS widget: coloured icon tile and title on top, content below. */
export function Widget({ title, icon: Icon, color, action, flush = false, className = '', children, id }: Props) {
  return (
    <section aria-labelledby={id} className={`card overflow-hidden rounded-2xl ${className}`}>
      <div className="flex min-h-12 items-center gap-2.5 px-4 pt-3.5 pb-2">
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-lg text-white" style={{ backgroundColor: color }}>
          <Icon size={16} strokeWidth={2.3} />
        </span>
        <h2 id={id} className="min-w-0 flex-1 truncate text-title font-semibold">
          {title}
        </h2>
        {action}
      </div>
      <div className={flush ? 'pb-1' : 'px-4 pb-4'}>{children}</div>
    </section>
  )
}
