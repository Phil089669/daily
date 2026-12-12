import { useEffect, useRef, useState, type RefObject } from 'react'
import { Segmented } from './Segmented.tsx'

type Pane<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  name: string
  legend: string
  panes: Pane<T>[]
  value: T
  onChange: (value: T) => void
  /** The element holding the panes; it slides in from the side of the chosen tab. */
  content: RefObject<HTMLElement | null>
}

const easing = 'cubic-bezier(0.2, 0.9, 0.25, 1)'

/**
 * Tabs for phones and narrow windows, so a page is a few short views instead of one long scroll. The control sticks
 * under the navigation bar and turns into the same material once it gets there. Wide screens show every pane side
 * by side and hide the tabs.
 */
export function PaneTabs<T extends string>({ name, legend, panes, value, onChange, content }: Props<T>) {
  const sentinel = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    const marker = sentinel.current
    const bar = strip.current
    if (!marker || !bar) return
    const top = parseFloat(getComputedStyle(bar).top) || 0
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.top < top), {
      rootMargin: `-${Math.round(top)}px 0px 0px 0px`,
    })
    observer.observe(marker)
    return () => observer.disconnect()
  }, [])

  function choose(next: T) {
    if (next === value) return
    const from = panes.findIndex((pane) => pane.value === value)
    const to = panes.findIndex((pane) => pane.value === next)
    // Once the tabs are stuck, the new pane starts right under them instead of somewhere in its middle.
    const marker = sentinel.current
    const bar = strip.current
    const scrollTarget = stuck && marker && bar ? marker.getBoundingClientRect().bottom + window.scrollY - (parseFloat(getComputedStyle(bar).top) || 0) : null
    onChange(next)
    requestAnimationFrame(() => {
      if (scrollTarget !== null) window.scrollTo({ top: scrollTarget, behavior: 'instant' })
      const element = content.current
      if (!element) return
      for (const animation of element.getAnimations()) animation.cancel()
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      const offset = to > from ? 14 : -14
      element.animate(
        still
          ? [{ opacity: 0.4 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: `translateX(${offset}px)` },
              { opacity: 1, transform: 'none' },
            ],
        { duration: still ? 160 : 300, easing },
      )
    })
  }

  return (
    <>
      <div ref={sentinel} aria-hidden="true" className="h-px lg:hidden" />
      <div
        ref={strip}
        className="sticky top-[calc(env(safe-area-inset-top)+2.75rem)] z-[9] -mx-4 -mt-2 mb-2 px-4 py-2 md:top-[calc(env(safe-area-inset-top)+3.25rem)] md:mx-[calc((100%-100vw+var(--sidebar-w))/2)] md:px-[calc((100vw-var(--sidebar-w)-100%)/2)] lg:hidden"
      >
        <div
          aria-hidden="true"
          className={`material absolute inset-0 border-b-[0.5px] border-rule transition-opacity duration-200 ${stuck ? 'opacity-100' : 'opacity-0'}`}
        />
        <div className="relative">
          <Segmented name={name} legend={legend} options={panes} value={value} onChange={choose} />
        </div>
      </div>
    </>
  )
}
