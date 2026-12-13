import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type Props = {
  title: string
  icon: LucideIcon
  /** Colour of the icon, e.g. "var(--sys-blue)". */
  color: string
  /** A link or button on the right of the title, e.g. "Bearbeiten" or an ArrowLink. */
  action?: ReactNode
  /** Lists bring their own row padding; everything else gets the box's padding. */
  flush?: boolean
  className?: string
  children: ReactNode
  /** Used for aria-labelledby; must be unique on the page. */
  id: string
}

/** A dashboard box: icon in a thin ring and a title on top, content below. */
export function Widget({ title, icon: Icon, color, action, flush = false, className = '', children, id }: Props) {
  return (
    <section aria-labelledby={id} className={`card overflow-hidden rounded-[1.375rem] ${className}`}>
      <div className="flex min-h-13 items-center gap-2.5 px-4 pt-3.5 pb-2">
        <span aria-hidden="true" className="chip-ring grid size-8 shrink-0 place-items-center rounded-full bg-fill" style={{ color }}>
          <Icon size={15} strokeWidth={2.2} />
        </span>
        <h2 id={id} className="min-w-0 flex-1 truncate text-body font-semibold">
          {title}
        </h2>
        {action}
      </div>
      <div className={flush ? 'pb-1' : 'px-4 pb-4'}>{children}</div>
    </section>
  )
}
