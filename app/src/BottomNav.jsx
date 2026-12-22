import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NAV_ITEMS } from './navigation.js';

/**
 * Floating glass dock: six equal 44 px touch targets. A silver lens slides
 * behind the active icon, the active label fades in above the dock and the
 * dock shrinks while scrolling down. The icon positions only change through
 * transforms, so switching stays smooth on small screens.
 */
export default function BottomNav({ view, onNavigate, items = NAV_ITEMS }) {
  const [compact, setCompact] = useState(false);
  const [lens, setLens] = useState({ left: 0, width: 44 });
  const navRef = useRef(null);
  const buttonRefs = useRef([]);
  // The weekly review belongs to Settings, so Settings stays highlighted there.
  const activeId = view === 'weekly' ? 'settings' : view;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );
  const activeItem = items[activeIndex] || items[0];

  useEffect(() => {
    let lastY = window.scrollY || 0;
    let scheduled = false;
    const update = () => {
      scheduled = false;
      const y = window.scrollY || 0;
      const delta = y - lastY;
      if (y <= 24) {
        setCompact(false);
      } else if (delta > 6) {
        setCompact(true);
      } else if (delta < -6) {
        setCompact(false);
      }
      lastY = y;
    };
    const onScroll = () => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    const button = buttonRefs.current[activeIndex];
    const nav = navRef.current;
    if (!button || !nav) return undefined;
    const measure = () => {
      const navRect = nav.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      setLens({
        left: buttonRect.left - navRect.left + buttonRect.width / 2,
        width: buttonRect.width,
      });
    };
    measure();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure);
      observer.observe(nav);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeIndex, compact, items.length]);

  return (
    <div
      className={`dc-dock-wrap${compact ? ' is-compact' : ''}`}
      data-compact={compact ? 'true' : 'false'}
    >
      <span
        key={activeItem?.id}
        className="dc-dock__label"
        aria-hidden="true"
      >
        {activeItem?.label}
      </span>
      <nav
        ref={navRef}
        className="dc-dock"
        aria-label="Hauptnavigation"
        style={{ '--dc-lens-left': `${lens.left}px`, '--dc-lens-width': `${lens.width}px` }}
      >
        <span className="dc-dock__lens" aria-hidden="true" />
        {items.map((item, index) => {
          const Icon = item.icon;
          const active = activeId === item.id;
          return (
            <button
              key={item.id}
              ref={(node) => {
                buttonRefs.current[index] = node;
              }}
              type="button"
              className={`dc-dock__item${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              onClick={() => onNavigate(item.id)}
            >
              <span className="dc-dock__icon" aria-hidden="true">
                <Icon size={20} strokeWidth={1.8} />
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
