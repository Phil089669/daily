import { ChevronLeft } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'

const base = import.meta.env.BASE_URL
const images = {
  '--q-img-tall': `url('${base}quant/bg-portrait.webp')`,
  '--q-img-wide': `url('${base}quant/bg.webp')`,
} as CSSProperties

/** The Quant Lab look: painting behind glass, always dark. */
export function QuantFrame({ children }: { children: ReactNode }) {
  return (
    <div className="quant">
      <div aria-hidden="true" className="quant-bg" style={images} />
      {children}
    </div>
  )
}

/** Top bar: back link, mono path label and an optional action on the right. */
export function QuantBar({ back, path, title, action }: { back?: string; path: string; title?: string; action?: ReactNode }) {
  return (
    <header className="flex items-center gap-3 pt-[calc(env(safe-area-inset-top)+0.9rem)] pb-3">
      {back && (
        <Link to={back} aria-label="Zurück" className="q-glass grid size-10 shrink-0 place-items-center rounded-full! text-[var(--q-amber-2)]">
          <ChevronLeft size={20} />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <p className="q-label truncate">{path}</p>
        {title && <h1 className="truncate text-[1.35rem] leading-tight font-semibold tracking-tight">{title}</h1>}
      </div>
      {action}
    </header>
  )
}

/** Small mono figure with a label, like a ticker cell. */
export function Figure({ label, value, unit, tone }: { label: string; value: string | number; unit?: string; tone?: 'amber' | 'ok' | 'bad' }) {
  const color = tone === 'ok' ? 'var(--q-ok)' : tone === 'bad' ? 'var(--q-bad)' : tone === 'amber' ? 'var(--q-amber)' : 'var(--q-fg)'
  return (
    <div className="min-w-0">
      <p className="q-label truncate">{label}</p>
      <p className="q-mono mt-0.5 truncate text-[1.45rem] leading-none font-light" style={{ color }}>
        {value}
        {unit && <span className="ml-1 text-[0.7rem] text-[var(--q-muted)]">{unit}</span>}
      </p>
    </div>
  )
}
