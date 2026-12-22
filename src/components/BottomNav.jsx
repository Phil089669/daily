import { NAV_ITEMS } from '../navigation.js';

export default function BottomNav({ view, onNavigate, items = NAV_ITEMS }) {
  return (
    <nav className="bottom-nav" aria-label="Hauptnavigation">
      {items.map((item) => {
        const Icon = item.icon;
        const active = view === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`bottom-nav__item${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            aria-label={item.label}
            onClick={() => onNavigate(item.id)}
          >
            <span className="bottom-nav__icon" aria-hidden="true">
              <Icon size={21} strokeWidth={2} />
            </span>
            <span className="bottom-nav__label">{item.mobileLabel || item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
