import { BarChart3, ChartCandlestick, Coins, Plus } from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import { formatWeekdayDate } from '../../lib/dates.js';
import {
  MARKET_LABELS,
  formatMoney,
  formatPercent,
  formatRatio,
  pnlTone,
} from '../../lib/trading.js';

function ratioText(ratio) {
  return ratio === null || ratio === undefined ? '–' : `${formatRatio(ratio)} : 1`;
}

export default function TradingStats({ stats, marketStats, marketFilter, onNew }) {
  if (stats.totalCount === 0) {
    return (
      <section className="glass trading-panel">
        <EmptyState
          icon={BarChart3}
          tone="blue"
          title="Noch keine Statistik"
          text="Sobald du Trades einträgst, siehst du hier Trefferquote, durchschnittlichen Gewinn und Verlust, Serien sowie das Ergebnis je Markt und Strategie."
        >
          <button type="button" className="btn btn--primary" onClick={onNew}>
            <Plus size={17} aria-hidden="true" />
            Trade eintragen
          </button>
        </EmptyState>
      </section>
    );
  }

  const hasClosed = stats.closedCount > 0;
  const ratioPrimary = stats.avgWinLossRatio !== null ? ratioText(stats.avgWinLossRatio) : '–';
  const ratioMeta =
    stats.profitFactor !== null
      ? `Profitfaktor ${ratioText(stats.profitFactor)} (Summe Gewinne ÷ Summe Verluste)`
      : stats.grossProfit > 0
        ? 'Noch keine Verlust-Trades – Verhältnis noch offen'
        : 'Ø Gewinn ÷ Ø Verlust · noch keine Verlust-Trades';
  const filterLabel = marketFilter === 'all' ? 'Alle Trades' : MARKET_LABELS[marketFilter];

  return (
    <div className="trading-stats-view">
      {!hasClosed ? (
        <div className="learn-hint">
          <BarChart3 size={16} aria-hidden="true" />
          <p>
            Noch keine geschlossenen Trades in dieser Auswahl. Offene Trades erscheinen in der Übersicht;
            die Kennzahlen brauchen einen Ausstieg.
          </p>
        </div>
      ) : null}

      <section className="trading-stat-grid" aria-label="Kennzahlen">
        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Trefferquote</span>
          <strong className="trading-stat-card__value">{formatPercent(stats.winRate)}</strong>
          <span className="trading-stat-card__meta">
            {hasClosed
              ? `${stats.wins} gewonnen · ${stats.losses} verloren${
                  stats.breakeven ? ` · ${stats.breakeven} neutral` : ''
                }`
              : 'Noch keine geschlossenen Trades'}
          </span>
        </article>

        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Ø Gewinn</span>
          <strong className={`trading-stat-card__value ${stats.avgWin !== null ? 'is-win' : 'is-flat'}`}>
            {formatMoney(stats.avgWin, { signed: true })}
          </strong>
          <span className="trading-stat-card__meta">
            {stats.wins
              ? `${stats.wins} ${stats.wins === 1 ? 'Gewinn-Trade' : 'Gewinn-Trades'} · Summe ${formatMoney(
                  stats.grossProfit,
                  { signed: true },
                )}`
              : 'Noch keine Gewinn-Trades'}
          </span>
        </article>

        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Ø Verlust</span>
          <strong className={`trading-stat-card__value ${stats.avgLoss !== null ? 'is-loss' : 'is-flat'}`}>
            {formatMoney(stats.avgLoss, { signed: true })}
          </strong>
          <span className="trading-stat-card__meta">
            {stats.losses
              ? `${stats.losses} ${stats.losses === 1 ? 'Verlust-Trade' : 'Verlust-Trades'} · Summe ${formatMoney(
                  -stats.grossLoss,
                  { signed: true },
                )}`
              : 'Noch keine Verlust-Trades'}
          </span>
        </article>

        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Gewinn / Verlust</span>
          <strong className="trading-stat-card__value">{ratioPrimary}</strong>
          <span className="trading-stat-card__meta">{ratioMeta}</span>
        </article>
      </section>

      <section className="trading-stat-grid" aria-label="Tage und Serien">
        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Bester Tag</span>
          <strong
            className={`trading-stat-card__value ${
              stats.bestDay ? pnlTone(stats.bestDay.pnl) : 'is-flat'
            }`}
          >
            {stats.bestDay ? formatMoney(stats.bestDay.pnl, { signed: true }) : '–'}
          </strong>
          <span className="trading-stat-card__meta">
            {stats.bestDay
              ? `${formatWeekdayDate(stats.bestDay.date)} ${stats.bestDay.date.slice(0, 4)} · ${
                  stats.bestDay.count
                } ${stats.bestDay.count === 1 ? 'Trade' : 'Trades'}`
              : 'Noch keine geschlossenen Trades'}
          </span>
        </article>

        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Schlechtester Tag</span>
          <strong
            className={`trading-stat-card__value ${
              stats.worstDay ? pnlTone(stats.worstDay.pnl) : 'is-flat'
            }`}
          >
            {stats.worstDay ? formatMoney(stats.worstDay.pnl, { signed: true }) : '–'}
          </strong>
          <span className="trading-stat-card__meta">
            {stats.worstDay
              ? `${formatWeekdayDate(stats.worstDay.date)} ${stats.worstDay.date.slice(0, 4)} · ${
                  stats.worstDay.count
                } ${stats.worstDay.count === 1 ? 'Trade' : 'Trades'}`
              : 'Noch keine geschlossenen Trades'}
          </span>
        </article>

        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Längste Gewinnserie</span>
          <strong className="trading-stat-card__value">
            {hasClosed ? stats.longestWinStreak : '–'}
            {hasClosed ? <span className="trading-stat-card__unit">×</span> : null}
          </strong>
          <span className="trading-stat-card__meta">Gewinn-Trades in Folge</span>
        </article>

        <article className="glass trading-stat-card">
          <span className="trading-stat-card__label">Längste Verlustserie</span>
          <strong className="trading-stat-card__value">
            {hasClosed ? stats.longestLossStreak : '–'}
            {hasClosed ? <span className="trading-stat-card__unit">×</span> : null}
          </strong>
          <span className="trading-stat-card__meta">Verlust-Trades in Folge</span>
        </article>
      </section>

      <section className="glass trading-panel" aria-labelledby="trading-stats-market-title">
        <header className="trading-section-head">
          <div>
            <h2 id="trading-stats-market-title">Ergebnis je Markt</h2>
            <p className="learn-quiet">
              Future und Meme Coins im Vergleich – immer über alle Trades, unabhängig vom Filter.
            </p>
          </div>
        </header>
        <div className="trading-table-scroll">
          <div className="trading-table trading-table--markets">
            <div className="trading-table-head" aria-hidden="true">
              <span>Markt</span>
              <span>Trades</span>
              <span>Trefferquote</span>
              <span className="trading-table-num">Ergebnis</span>
            </div>
            {marketStats.map((market) => {
              const Icon = market.id === 'future' ? ChartCandlestick : Coins;
              return (
                <div
                  key={market.id}
                  className={`trading-table-row${marketFilter === market.id ? ' is-active' : ''}`}
                >
                  <span className="trading-table-strategy">
                    <span className={`trading-badge trading-badge--${market.id}`}>
                      <Icon size={13} aria-hidden="true" />
                      {market.label}
                    </span>
                  </span>
                  <span className="trading-table-cell">
                    {market.closedCount} geschlossen
                    {market.openCount ? ` · ${market.openCount} offen` : ''}
                  </span>
                  <span className="trading-table-cell">{formatPercent(market.winRate)}</span>
                  <strong
                    className={`trading-table-num ${
                      market.closedCount ? pnlTone(market.pnl) : 'is-flat'
                    }`}
                  >
                    {market.closedCount ? formatMoney(market.pnl, { signed: true }) : '–'}
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="glass trading-panel" aria-labelledby="trading-stats-strategy-title">
        <header className="trading-section-head">
          <div>
            <h2 id="trading-stats-strategy-title">Ergebnis je Strategie</h2>
            <p className="learn-quiet">
              Geschlossene Trades der Auswahl „{filterLabel}“, sortiert nach Ergebnis. Trades ohne
              Strategie stehen unter „Ohne Strategie“.
            </p>
          </div>
        </header>
        {stats.byStrategy.length ? (
          <div className="trading-table-scroll">
            <div className="trading-table trading-table--strategy">
              <div className="trading-table-head" aria-hidden="true">
                <span>Strategie</span>
                <span className="trading-table-num">Trades</span>
                <span className="trading-table-num">Trefferquote</span>
                <span className="trading-table-num">Ø pro Trade</span>
                <span className="trading-table-num">Ergebnis</span>
              </div>
              {stats.byStrategy.map((entry) => (
                <div key={entry.strategy} className="trading-table-row">
                  <span className="trading-table-strategy">{entry.strategy}</span>
                  <span className="trading-table-num">{entry.count}</span>
                  <span className="trading-table-num">{formatPercent(entry.winRate)}</span>
                  <span className={`trading-table-num ${pnlTone(entry.avgPnl)}`}>
                    {formatMoney(entry.avgPnl, { signed: true })}
                  </span>
                  <strong className={`trading-table-num ${pnlTone(entry.pnl)}`}>
                    {formatMoney(entry.pnl, { signed: true })}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="trading-empty-line">Noch keine geschlossenen Trades in dieser Auswahl.</p>
        )}
      </section>

      <p className="learn-quiet">
        Alle Beträge in USD, ohne Gebühren. Gewinn / Verlust ist hier das Verhältnis von durchschnittlichem
        Gewinn zu durchschnittlichem Verlust; der Profitfaktor setzt die Summe aller Gewinne ins Verhältnis
        zur Summe aller Verluste. Serien zählen geschlossene Trades in zeitlicher Reihenfolge, ein Trade bei
        null unterbricht beide Serien.
      </p>
    </div>
  );
}
