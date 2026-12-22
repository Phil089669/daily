import { Sparkles, ShieldCheck, Download } from 'lucide-react';
import { NAV_ITEMS } from '../navigation.js';

export default function Rail({ view, onNavigate, canInstall, onInstall, items = NAV_ITEMS }) {
  return (
    <aside className="rail" aria-label="Seitenleiste">
      <button
        type="button"
        className="rail__brand"
        onClick={() => onNavigate('today')}
        aria-label="Tagesklar – zur Übersicht"
      >
        <span className="brand__mark" aria-hidden="true">
          <Sparkles size={23} strokeWidth={2.1} />
        </span>
        <span className="brand__name">Tagesklar</span>
      </button>

      <nav className="rail__nav" aria-label="Hauptnavigation">
        {items.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`rail__item${active ? ' is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <span className="rail__icon" aria-hidden="true">
                <Icon size={21} strokeWidth={2} />
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="rail__foot">
        {canInstall ? (
          <button
            type="button"
            className="rail__install"
            onClick={onInstall}
            aria-label="App installieren"
            title="App installieren"
          >
            <Download size={18} />
          </button>
        ) : null}
        <span className="rail__local" title="Alle Daten bleiben in diesem Browser.">
          <ShieldCheck size={14} aria-hidden="true" />
          Lokal
        </span>
      </div>
    </aside>
  );
}
