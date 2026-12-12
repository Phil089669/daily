import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { bouncy, project, rubberband, smooth, SpringAnimator, velocityOf } from '../lib/spring.ts'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

const wide = '(min-width: 48rem)'
const reducedMotion = '(prefers-reduced-motion: reduce)'

function matches(query: string): boolean {
  return typeof window !== 'undefined' && window.matchMedia(query).matches
}

/**
 * A bottom sheet on phones, a centred dialog on wide screens. On phones it rises on a spring, follows
 * the finger 1:1 from the grabber, can be caught mid-flight, and is flicked away by throwing it down:
 * the release velocity decides, projected forward like a scroll would come to rest.
 */
export function Sheet({ open, onClose, title, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const spring = useRef<SpringAnimator | null>(null)
  const drag = useRef<{ offset: number; samples: { t: number; y: number }[] } | null>(null)
  const releaseVelocity = useRef(0)

  function height(): number {
    return dialog.current?.offsetHeight ?? 0
  }

  function animator(): SpringAnimator {
    spring.current ??= new SpringAnimator(0, (value) => {
      const element = dialog.current
      if (!element) return
      element.style.transform = `translateY(${value}px)`
      const h = element.offsetHeight || 1
      element.style.setProperty('--sheet-progress', String(Math.min(1, Math.max(0, 1 - value / h))))
    })
    return spring.current
  }

  const animated = () => !matches(wide) && !matches(reducedMotion)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) {
      element.showModal()
      if (animated()) {
        // Starts below the screen and rises without overshoot: nothing was thrown.
        animator().set(height())
        animator().to(0, smooth)
      }
    }
    if (!open && element.open) {
      if (animated()) {
        const velocity = releaseVelocity.current
        releaseVelocity.current = 0
        // Leaves the way it came, carrying the finger's speed if it was flicked.
        animator().to(height(), smooth, { velocity, onRest: () => element.close() })
      } else {
        element.close()
      }
    }
  }, [open])

  useEffect(() => () => spring.current?.stop(), [])

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!animated() || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const current = animator().value
    animator().set(current)
    // Keep the point where the finger grabbed, so the sheet does not jump.
    drag.current = { offset: event.clientY - current, samples: [{ t: event.timeStamp, y: current }] }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    if (!state) return
    const raw = event.clientY - state.offset
    // Upwards there is nothing more to show: resist instead of stopping hard.
    const value = raw < 0 ? rubberband(raw, height()) : raw
    animator().set(value)
    state.samples.push({ t: event.timeStamp, y: raw })
    if (state.samples.length > 8) state.samples.shift()
  }

  function onPointerUp() {
    const state = drag.current
    if (!state) return
    drag.current = null
    const velocity = velocityOf(state.samples)
    const resting = animator().value + project(velocity)
    if (resting > height() * 0.5) {
      releaseVelocity.current = velocity
      onClose()
    } else {
      // Snaps back; a little bounce only because the finger carried momentum.
      animator().to(0, Math.abs(velocity) > 300 ? bouncy : smooth, { velocity })
    }
  }

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={title}
      onCancel={(event) => {
        // Escape: let the sheet leave with its animation instead of vanishing.
        event.preventDefault()
        onClose()
      }}
      onClose={() => {
        if (open) onClose()
      }}
      onClick={(event) => {
        const rect = dialog.current?.getBoundingClientRect()
        if (!rect) return
        const outside =
          event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right
        if (outside) onClose()
      }}
    >
      <div
        className="cursor-grab touch-none select-none px-5 pt-2 pb-3 active:cursor-grabbing md:cursor-auto md:pt-5"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div aria-hidden="true" className="mx-auto mb-3 h-1.25 w-9 rounded-full bg-muted/50 md:hidden" />
        <h2 className="truncate text-title font-semibold">{title}</h2>
      </div>
      <div className="max-h-[calc(90dvh-4.5rem)] overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        {children}
      </div>
    </dialog>
  )
}

/** One action in a sheet, laid out as a grouped list row. */
export function SheetButton({ onClick, children, destructive = false }: { onClick: () => void; children: ReactNode; destructive?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`row-press flex h-12.5 w-full items-center gap-3 border-b-[0.5px] border-rule bg-raised px-4 text-left text-body first:rounded-t-xl last:rounded-b-xl last:border-b-0 ${destructive ? 'text-redpen' : 'text-accent'}`}
    >
      {children}
    </button>
  )
}
