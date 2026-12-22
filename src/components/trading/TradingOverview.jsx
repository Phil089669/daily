import { useState } from 'react';
import { CalendarDays, Plus, TrendingDown } from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import TradeItem from './TradeItem.jsx';
import { formatWeekdayDate } from '../../lib/dates.js';
import {
  MARKET_LABELS,
  formatMoney,
  pnlTone,
  recentTradingDays,
  sortTradesByDate,
  tradePnl,
} from '../../lib/trading.js';

const CLOSED_PREVIEW_LIMIT = 8;

export default function TradingOverview({
  trades,
  filteredTrades,
  marketFilter,
  onEdit,
  onDelete,
  onNew,
  onOpenDay,
  onSetFilter,
}) {
  const [showAllClosed, setShowAllClosed] = useState(false);

  if (!trades.length) {
    return (
      <section className="glass trading-panel">
        <EmptyState
          icon={TrendingDown}
          tone="blue"
          title="Noch keine Trades"
          text="Trage deinen ersten Trade von Hand ein – als Futures oder Meme Coin, long oder short, offen oder bereits geschlossen. Der PnL-Kalender und die Statistik füllen sich dann automatisch."
        >
          <button type="button" className="btn btn--primary" onClick={onNew}>
            <Plus size={17} aria-hidden="true" />
            Ersten Trade eintragen
          </button>
        </EmptyState>
        <p className="learn-quiet trading-panel__center">
          Ein Kraken-Schlüssel ist optional. Ohne Schlüssel bleibt alles von Hand; mit Read-only-Schlüssel
          liest der Server Kontostand und Handelshistorie.
        </p>
      </section>
    );
  }

  if (!filteredTrades.length) {
    return (
      <section className="glass trading-panel">
        <EmptyState
          icon={TrendingDown}
          tone="blue"
          title={`Keine Trades für „${MARKET_LABELS[marketFilter]}“`}
          text="In diesem Bereich gibt es für die aktuelle Auswahl noch keine Trades."
        >
          <button type="button" className="btn btn--soft" onClick={() => onSetFilter('all')}>
            Alle Trades anzeigen
          </button>
        </EmptyState>
      </section>
    );
  }

  const openTrades = sortTradesByDate(
    filteredTrades.filter((trade) => tradePnl(trade) === null),
    { ascending: false },
  );
  const closedTrades = sortTradesByDate(
    filteredTrades.filter((trade) => tradePnl(trade) !== null),
    { ascending: false },
  );
  const visibleClosed = showAllClosed ? closedTrades : closedTrades.slice(0, CLOSED_PREVIEW_LIMIT);
  const days = recentTradingDays(filteredTrades, 7);

  return (
    <div className="trading-overview">
      <section className="glass trading-panel" aria-labelledby="trading-open-title">
        <header className="trading-section-head">
          <div>
            <h2 id="trading-open-title">Offene Trades</h2>
            <p className="learn-quiet">
              {openTrades.length === 0
                ? 'Keine offenen Positionen.'
                : `${openTrades.length} ${openTrades.length === 1 ? 'Trade' : 'Trades'} ohne Ausstieg.`}
            </p>
          </div>
          <button type="button" className="btn btn--soft btn--sm" onClick={onNew}>
            <Plus size={15} aria-hidden="true" />
            Trade eintragen
          </button>
        </header>
        {openTrades.length ? (
          <div className="trading-list">
            {openTrades.map((trade) => (
              <TradeItem key={trade.id} trade={trade} onEdit={onEdit} onDelete={onDelete} />
            ))}
          </div>
        ) : (
          <p className="trading-empty-line">Sobald du einen Trade ohne Ausstieg einträgst, erscheint er hier.</p>
        )}
      </section>

      <section className="glass trading-panel" aria-labelledby="trading-closed-title">
        <header className="trading-section-head">
          <div>
            <h2 id="trading-closed-title">Geschlossene Trades</h2>
            <p className="learn-quiet">
              {closedTrades.length === 0
                ? 'Noch keine abgeschlossenen Trades.'
                : `${closedTrades.length} ${closedTrades.length === 1 ? 'Trade' : 'Trades'} mit Ausstieg, neueste zuerst.`}
            </p>
          </div>
        </header>
        {closedTrades.length ? (
          <>
            <div className="trading-list">
              {visibleClosed.map((trade) => (
                <TradeItem key={trade.id} trade={trade} onEdit={onEdit} onDelete={onDelete} />
              ))}
            </div>
            {closedTrades.length > CLOSED_PREVIEW_LIMIT ? (
              <div className="trading-panel__more">
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setShowAllClosed((value) => !value)}
                >
                  {showAllClosed
                    ? 'Weniger anzeigen'
                    : `Alle ${closedTrades.length} geschlossenen Trades anzeigen`}
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="trading-empty-line">
            Offene Trades werden hier mit ihrem Ergebnis sichtbar, sobald du einen Ausstieg einträgst.
          </p>
        )}
      </section>

      <section className="glass trading-panel" aria-labelledby="trading-days-title">
        <header className="trading-section-head">
          <div>
            <h2 id="trading-days-title">Ergebnis je Tag</h2>
            <p className="learn-quiet">
              Die letzten Handelstage mit geschlossenen Trades. Tag antippen, um die Trades im Kalender zu
              öffnen.
            </p>
          </div>
          <CalendarDays size={18} className="trading-section-head__icon" aria-hidden="true" />
        </header>
        {days.length ? (
          <div className="trading-day-list">
            {days.map((day) => (
              <button
                key={day.date}
                type="button"
                className="trading-day-row"
                onClick={() => onOpenDay(day.date)}
                aria-label={`${formatWeekdayDate(day.date)}: ${formatMoney(day.pnl, { signed: true })}, im Kalender öffnen`}
              >
                <span className="trading-day-row__date">
                  {formatWeekdayDate(day.date)} {day.date.slice(0, 4)}
                </span>
                <span className="learn-pill">
                  {day.count} {day.count === 1 ? 'Trade' : 'Trades'}
                </span>
                <strong className={`trading-day-row__pnl ${pnlTone(day.pnl)}`}>
                  {formatMoney(day.pnl, { signed: true })}
                </strong>
              </button>
            ))}
          </div>
        ) : (
          <p className="trading-empty-line">Noch keine Tagesergebnisse. Sie entstehen aus geschlossenen Trades.</p>
        )}
      </section>
    </div>
  );
}
