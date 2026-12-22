import { ChevronLeft, ChevronRight } from 'lucide-react';
import TradeItem from './TradeItem.jsx';
import { formatLongDate } from '../../lib/dates.js';
import {
  WEEKDAYS,
  buildPnlCalendar,
  daySummary,
  formatMoney,
  formatMoneyShort,
  formatMonthLabel,
  monthKeyOf,
  pnlTone,
} from '../../lib/trading.js';

function dayAriaLabel(cell) {
  const date = formatLongDate(cell.date);
  const result = cell.hasResult ? formatMoney(cell.pnl, { signed: true }) : 'kein Ergebnis';
  const open = cell.openCount
    ? `, ${cell.openCount} ${cell.openCount === 1 ? 'offener Trade' : 'offene Trades'}`
    : '';
  return `${date}: ${result}${open}`;
}

export default function TradingCalendar({
  trades,
  monthKey,
  selectedDate,
  today,
  onMonthChange,
  onSelectDate,
  onToday,
  onEdit,
  onDelete,
}) {
  const calendar = buildPnlCalendar(trades, monthKey, 'all', today);
  if (!calendar) return null;
  const selected = selectedDate ? daySummary(trades, selectedDate, 'all') : null;
  const isCurrentMonth = monthKey === monthKeyOf(today);

  return (
    <div className="trading-calendar-view">
      <section className="glass trading-panel trading-cal-panel" aria-labelledby="trading-cal-title">
        <header className="trading-cal-toolbar">
          <div className="trading-cal-nav">
            <button
              type="button"
              className="icon-btn icon-btn--soft"
              onClick={() => onMonthChange(monthKey, -1)}
              aria-label="Vorheriger Monat"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <h2 id="trading-cal-title">{formatMonthLabel(monthKey)}</h2>
            <button
              type="button"
              className="icon-btn icon-btn--soft"
              onClick={() => onMonthChange(monthKey, 1)}
              aria-label="Nächster Monat"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={onToday}
            disabled={isCurrentMonth && selectedDate === today}
          >
            Heute
          </button>
        </header>

        <div className="trading-cal-summary">
          <div className="trading-cal-summary__total">
            <span className="trading-cal-summary__label">Monatssumme</span>
            <strong
              className={`trading-cal-summary__value ${
                calendar.closedCount === 0 ? 'is-flat' : pnlTone(calendar.monthPnl)
              }`}
            >
              {calendar.closedCount ? formatMoney(calendar.monthPnl, { signed: true }) : '–'}
            </strong>
          </div>
          <p className="learn-quiet trading-cal-summary__meta">
            {calendar.closedCount} geschlossen · {calendar.openCount} offen · {calendar.winDays}{' '}
            {calendar.winDays === 1 ? 'Plus-Tag' : 'Plus-Tage'}, {calendar.lossDays}{' '}
            {calendar.lossDays === 1 ? 'Minus-Tag' : 'Minus-Tage'}
          </p>
        </div>

        <div className="trading-cal-scroll">
          <div className="trading-cal" role="group" aria-label={`PnL-Kalender ${formatMonthLabel(monthKey)}`}>
            <div className="trading-cal-week trading-cal-week--head">
              {WEEKDAYS.map((day) => (
                <span key={day} className="trading-cal-weekday">
                  {day}
                </span>
              ))}
              <span className="trading-cal-weekday trading-cal-weekday--sum">Woche</span>
            </div>

            {calendar.weeks.map((week, weekIndex) => (
              <div className="trading-cal-week" key={`week-${weekIndex}`}>
                {week.days.map((cell, dayIndex) => {
                  if (!cell) {
                    return (
                      <span
                        key={`empty-${weekIndex}-${dayIndex}`}
                        className="trading-cal-day is-empty"
                        aria-hidden="true"
                      />
                    );
                  }
                  const selectedCell = cell.date === selectedDate;
                  const tone = cell.tone === 'none' ? '' : ` is-${cell.tone}`;
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      className={`trading-cal-day${tone}${cell.isToday ? ' is-today' : ''}${
                        selectedCell ? ' is-selected' : ''
                      }${cell.openCount ? ' has-open' : ''}`}
                      onClick={() => onSelectDate(cell.date)}
                      aria-label={dayAriaLabel(cell)}
                      aria-pressed={selectedCell}
                      title={dayAriaLabel(cell)}
                    >
                      <span className="trading-cal-day__num">{cell.day}</span>
                      {cell.hasResult ? (
                        <span className="trading-cal-day__pnl">
                          {formatMoneyShort(cell.pnl, { showCurrency: false })}
                        </span>
                      ) : null}
                      {cell.openCount ? (
                        <span className="trading-cal-day__open">
                          {cell.openCount} offen
                        </span>
                      ) : null}
                    </button>
                  );
                })}
                <div
                  className={`trading-cal-week-sum${week.tone === 'none' ? '' : ` is-${week.tone}`}`}
                  title={
                    week.hasResult
                      ? `Wochensumme ${formatMoney(week.pnl, { signed: true })}`
                      : 'Kein Ergebnis in dieser Woche'
                  }
                >
                  <span className="trading-cal-week-sum__label">Woche</span>
                  <strong className="trading-cal-week-sum__value">
                    {week.hasResult ? formatMoneyShort(week.pnl, { showCurrency: false }) : '–'}
                  </strong>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="learn-quiet trading-cal-legend">
          Grün = Gewinn über null, Rot = Verlust unter null, neutral = genau null. Beträge in USD ($),
          ohne Gebühren. Jede Zeile zeigt die Wochensumme der sichtbaren Tage im Monat, oben steht die
          Monatssumme.
        </p>
      </section>

      <section className="glass trading-panel" aria-labelledby="trading-day-title">
        {selected ? (
          <>
            <header className="trading-section-head">
              <div>
                <h2 id="trading-day-title">{formatLongDate(selected.date)}</h2>
                <p className="learn-quiet">
                  {selected.trades.length === 0
                    ? 'Keine Trades an diesem Tag.'
                    : `${selected.trades.length} ${selected.trades.length === 1 ? 'Trade' : 'Trades'}${
                        selected.openCount
                          ? `, davon ${selected.openCount} offen`
                          : ''
                      }.`}
                </p>
              </div>
              {selected.closedCount ? (
                <strong className={`trading-day-total ${pnlTone(selected.pnl)}`}>
                  {formatMoney(selected.pnl, { signed: true })}
                </strong>
              ) : null}
            </header>
            {selected.trades.length ? (
              <div className="trading-list">
                {selected.trades.map((trade) => (
                  <TradeItem key={trade.id} trade={trade} onEdit={onEdit} onDelete={onDelete} />
                ))}
              </div>
            ) : (
              <p className="trading-empty-line">
                Tippe auf einen anderen Tag mit Ergebnis oder trage einen Trade für diesen Tag ein.
              </p>
            )}
          </>
        ) : (
          <>
            <h2 id="trading-day-title">Tag auswählen</h2>
            <p className="learn-quiet">
              Tippe auf einen Tag im Kalender, um die Trades und das Ergebnis dieses Tages zu sehen.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
