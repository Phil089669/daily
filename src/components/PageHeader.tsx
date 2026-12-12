import { ChevronLeft, Settings } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useGoBack } from '../hooks/useGoBack.ts'

type Props = {
  title: string
  subtitle?: ReactNode
  /** Shows a back button; the path is used when there is no history to go back to. */
  back?: string
  /** For pages the side bar links to: the back button only shows on phones. */
  backOnPhoneOnly?: boolean
  showSettingsLink?: boolean
  /** Extra control on the right of the navigation bar, e.g. "Bearbeiten". */
  action?: ReactNode
  /** Small line above the large title, e.g. the date. */
  eyebrow?: string
  /** Controls next to the large title, e.g. a day switcher. */
  accessory?: ReactNode
  /** Tabs follow and stick under the bar on narrow screens; they draw the bottom edge there. */
  tabsBelow?: boolean
}

/**
 * iOS navigation: a large title that scrolls away, and a slim bar that stays. The bar turns into a
 * translucent material with the small title only once the large title is gone, so the page starts calm.
 */
export function PageHeader({ title, subtitle, back, backOnPhoneOnly = false, showSettingsLink = !back, action, eyebrow, accessory, tabsBelow = false }: Props) {
  const bar = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    const element = heading.current
    const barElement = bar.current
    if (!element || !barElement) return
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting), {
      rootMargin: `-${barElement.offsetHeight}px 0px 0px 0px`,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      {/* The bar reaches from the side bar to the window edge, while its content lines up with the page column. */}
      <div
        ref={bar}
        className="sticky top-0 z-10 -mx-4 pt-[env(safe-area-inset-top)] md:mx-[calc((100%-100vw+var(--sidebar-w))/2)] md:px-[calc((100vw-var(--sidebar-w)-100%)/2)]"
      >
        <div
          aria-hidden="true"
          className={`material absolute inset-0 border-b-[0.5px] border-rule transition-opacity duration-200 ${tabsBelow ? 'max-lg:border-b-0' : ''} ${compact ? 'opacity-100' : 'opacity-0'}`}
        />
        <div className="relative flex h-11 items-center justify-between px-2 md:-mx-2 md:h-13 md:px-0">
          <div className={`min-w-0 flex-1 ${backOnPhoneOnly ? 'md:invisible' : ''}`}>{back && <BackButton fallback={back} />}</div>
          <p
            aria-hidden="true"
            className={`truncate px-2 text-body font-semibold transition-opacity duration-200 ${compact ? 'opacity-100' : 'opacity-0'}`}
          >
            {title}
          </p>
          <div className="flex min-w-0 flex-1 justify-end">
            {action}
            {showSettingsLink && (
              <Link to="/einstellungen" aria-label="Einstellungen" className="pressable grid size-11 place-items-center rounded-full text-accent md:hidden">
                <Settings size={22} />
              </Link>
            )}
          </div>
        </div>
      </div>
      <header className="mb-5 px-1 pt-1 md:mb-7">
        {eyebrow && <p className="text-small font-semibold tracking-wide text-muted uppercase">{eyebrow}</p>}
        <div className="flex items-end justify-between gap-3">
          <h1 ref={heading} className="min-w-0 text-display font-bold md:text-[2.4rem] md:leading-[2.8rem]">
            {title}
          </h1>
          {accessory}
        </div>
        {typeof subtitle === 'string' ? <p className="mt-0.5 text-body text-muted">{subtitle}</p> : subtitle}
      </header>
    </>
  )
}

function BackButton({ fallback }: { fallback: string }) {
  const goBack = useGoBack(fallback)
  return (
    <button type="button" onClick={goBack} className="pressable inline-flex h-11 items-center gap-0.5 rounded-lg pr-2 text-body text-accent">
      <ChevronLeft size={26} strokeWidth={2.4} className="-ml-1" />
      Zurück
    </button>
  )
}
