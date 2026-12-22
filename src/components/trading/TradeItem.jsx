import { ArrowDownRight, ArrowUpRight, ChartCandlestick, Coins, Pencil, Trash2 } from 'lucide-react';
import { formatWeekdayDate } from '../../lib/dates.js';
import {
  MARKET_LABELS,
  SOURCE_LABELS,
  formatMoney,
  formatPrice,
  formatQuantity,
  pnlTone,
  tradePnl,
} from '../../lib/trading.js';

const IMPORT_HINTS = {
  'kraken-spot':
    'Aus Kraken Spot importiert – ohne Gebühren. Eigene Notiz und Grund kannst du ergänzen.',
  'kraken-futures':
    'Aus Kraken Futures importiert – ohne Gebühren und Finanzierung. Eigene Notiz und Grund kannst du ergänzen.',
};

export default function TradeItem({ trade, onEdit, onDelete, detailed = false }) {
  const pnl = tradePnl(trade);
  const open = pnl === null;
  const MarketIcon = trade.market === 'future' ? ChartCandlestick : Coins;
  const DirectionIcon = trade.direction === 'short' ? ArrowDownRight : ArrowUpRight;
  const dateLabel = `${formatWeekdayDate(trade.date)} ${trade.date.slice(0, 4)}`;
  const importHint = trade.source !== 'manual' ? IMPORT_HINTS[trade.source] : '';

  return (
    <article className={`trading-trade trading-trade--${trade.market}${open ? ' is-open' : ''}`}>
      <div className="trading-trade__main">
        <div className="trading-trade__top">
          <span className={`trading-badge trading-badge--${trade.market}`}>
            <MarketIcon size={13} aria-hidden="true" />
            {MARKET_LABELS[trade.market]}
          </span>
          <strong className="trading-trade__symbol">{trade.symbol}</strong>
          <span className={`trading-side trading-side--${trade.direction}`}>
            <DirectionIcon size={13} aria-hidden="true" />
            {trade.direction === 'short' ? 'Short' : 'Long'}
          </span>
          {open ? <span className="learn-pill trading-pill--open">Offen</span> : null}
          {trade.source !== 'manual' ? (
            <span className="learn-pill trading-source-pill" title={importHint || undefined}>
              {SOURCE_LABELS[trade.source] || 'Import'}
            </span>
          ) : null}
          <span className="trading-trade__date">{dateLabel}</span>
        </div>

        <dl className="trading-trade__facts">
          <div>
            <dt>Einstieg</dt>
            <dd>{formatPrice(trade.entry)}</dd>
          </div>
          <div>
            <dt>Ausstieg</dt>
            <dd>{open ? 'offen' : formatPrice(trade.exit)}</dd>
          </div>
          <div>
            <dt>Größe</dt>
            <dd>{formatQuantity(trade.size)}</dd>
          </div>
          <div>
            <dt>Strategie</dt>
            <dd>{trade.strategy || 'Ohne Strategie'}</dd>
          </div>
        </dl>

        {detailed ? (
          <div className="trading-trade__journal">
            <div className="trading-journal-block">
              <span className="trading-journal-block__label">Grund / These</span>
              {trade.reason ? (
                <p>{trade.reason}</p>
              ) : (
                <p className="trading-journal-block__empty">Kein Grund notiert.</p>
              )}
            </div>
            <div className="trading-journal-block">
              <span className="trading-journal-block__label">Notiz</span>
              {trade.note ? (
                <p>{trade.note}</p>
              ) : (
                <p className="trading-journal-block__empty">Keine Notiz notiert.</p>
              )}
            </div>
          </div>
        ) : null}
        {detailed && importHint ? <p className="trading-trade__import-hint">{importHint}</p> : null}
      </div>

      <div className="trading-trade__side">
        <span className={`trading-trade__pnl ${open ? 'is-open' : pnlTone(pnl)}`}>
          {open ? 'Offen' : formatMoney(pnl, { signed: true })}
        </span>
        <div className="trading-trade__actions">
          <button
            type="button"
            className="icon-btn icon-btn--quiet"
            onClick={() => onEdit(trade)}
            aria-label={`Trade ${trade.symbol} vom ${dateLabel} bearbeiten`}
            title="Bearbeiten"
          >
            <Pencil size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--quiet"
            onClick={() => onDelete(trade)}
            aria-label={`Trade ${trade.symbol} vom ${dateLabel} löschen`}
            title="Löschen"
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
