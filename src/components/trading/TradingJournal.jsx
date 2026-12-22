import { NotebookPen, Plus } from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import TradeItem from './TradeItem.jsx';
import { sortTradesByDate } from '../../lib/trading.js';

export default function TradingJournal({ trades, marketFilter, onEdit, onDelete, onNew, onSetFilter }) {
  if (!trades.length) {
    const filtered = marketFilter !== 'all';
    return (
      <section className="glass trading-panel">
        <EmptyState
          icon={NotebookPen}
          tone="blue"
          title={filtered ? 'Keine Trades in dieser Auswahl' : 'Noch keine Journal-Einträge'}
          text={
            filtered
              ? 'Für diesen Marktfilter gibt es noch keine Trades mit Notiz oder Grund.'
              : 'Je Trade kannst du Grund und Notiz festhalten. So siehst du später, welche Strategie funktioniert hat und was du wiederholen willst.'
          }
        >
          {filtered ? (
            <button type="button" className="btn btn--soft" onClick={() => onSetFilter('all')}>
              Alle Trades anzeigen
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={onNew}>
              <Plus size={17} aria-hidden="true" />
              Trade eintragen
            </button>
          )}
        </EmptyState>
      </section>
    );
  }

  const sorted = sortTradesByDate(trades, { ascending: false });
  const documented = sorted.filter((trade) => trade.note || trade.reason).length;

  return (
    <section className="glass trading-panel trading-journal" aria-labelledby="trading-journal-title">
      <header className="trading-section-head">
        <div>
          <h2 id="trading-journal-title">Trade-Journal</h2>
          <p className="learn-quiet">
            {documented} von {sorted.length} {sorted.length === 1 ? 'Trade' : 'Trades'} mit eigener Notiz oder
            eigenem Grund. Eigene Einträge bleiben beim Kraken-Abgleich erhalten.
          </p>
        </div>
        <button type="button" className="btn btn--soft btn--sm" onClick={onNew}>
          <Plus size={15} aria-hidden="true" />
          Trade eintragen
        </button>
      </header>
      <div className="trading-list">
        {sorted.map((trade) => (
          <TradeItem key={trade.id} trade={trade} onEdit={onEdit} onDelete={onDelete} detailed />
        ))}
      </div>
    </section>
  );
}
