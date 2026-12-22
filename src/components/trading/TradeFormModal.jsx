import { useId, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ChartCandlestick, Coins } from 'lucide-react';
import Modal from '../Modal.jsx';
import {
  DIRECTIONS,
  MARKET_LABELS,
  SOURCE_LABELS,
  STRATEGY_SUGGESTIONS,
  SYMBOL_SUGGESTIONS,
  formatMoney,
  parseNumeric,
  pnlTone,
  tradePnl,
  validateTradeInput,
} from '../../lib/trading.js';

export default function TradeFormModal({ trade, today, onSave, onClose }) {
  const idPrefix = useId();
  const editing = Boolean(trade);
  const [draft, setDraft] = useState(() => ({
    market: trade?.market || 'future',
    direction: trade?.direction || 'long',
    symbol: trade?.symbol || '',
    entry: trade ? String(trade.entry) : '',
    exit: trade && trade.exit !== null ? String(trade.exit) : '',
    size: trade ? String(trade.size) : '',
    date: trade?.date || today,
    strategy: trade?.strategy || '',
    reason: trade?.reason || '',
    note: trade?.note || '',
  }));
  const [error, setError] = useState('');

  const setField = (field, value) => {
    setDraft((previous) => ({ ...previous, [field]: value }));
    if (error) setError('');
  };

  const preview = useMemo(() => {
    const entry = parseNumeric(draft.entry);
    const size = parseNumeric(draft.size);
    if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(size) || size <= 0) return null;
    if (String(draft.exit ?? '').trim() === '') return { open: true, pnl: null };
    const exit = parseNumeric(draft.exit);
    if (!Number.isFinite(exit) || exit <= 0) return null;
    const pnl = tradePnl({ direction: draft.direction, entry, exit, size });
    return pnl === null ? null : { open: false, pnl };
  }, [draft.entry, draft.exit, draft.size, draft.direction]);

  const handleSubmit = (event) => {
    event.preventDefault();
    const result = validateTradeInput(draft);
    if (result.error) {
      setError(result.error);
      return;
    }
    onSave(result.value);
  };

  const symbolListId = `${idPrefix}-symbols`;
  const strategyListId = `${idPrefix}-strategies`;

  return (
    <Modal
      title={editing ? 'Trade bearbeiten' : 'Trade eintragen'}
      subtitle={
        editing
          ? `${trade.symbol} · ${MARKET_LABELS[trade.market]} · ${SOURCE_LABELS[trade.source] || 'Von Hand'}`
          : 'Von Hand erfassen – offen oder bereits geschlossen.'
      }
      size="lg"
      onClose={onClose}
    >
      <form className="form-stack trading-form" onSubmit={handleSubmit} noValidate>
        {editing && trade.source !== 'manual' ? (
          <p className="learn-hint">
            <span>
              Dieser Trade kommt aus dem Kraken-Import. Kurse und Menge werden beim nächsten Abgleich
              aktualisiert; deine Notiz, dein Grund und deine Strategie bleiben erhalten.
            </span>
          </p>
        ) : null}

        <div className="field">
          <span className="field__label" id={`${idPrefix}-market-label`}>
            Markt
          </span>
          <div
            className="trading-choice-row"
            role="group"
            aria-labelledby={`${idPrefix}-market-label`}
          >
            <button
              type="button"
              className={`trading-choice trading-choice--future${draft.market === 'future' ? ' is-active' : ''}`}
              aria-pressed={draft.market === 'future'}
              onClick={() => setField('market', 'future')}
            >
              <ChartCandlestick size={16} aria-hidden="true" />
              Futures
            </button>
            <button
              type="button"
              className={`trading-choice trading-choice--coin${draft.market === 'coin' ? ' is-active' : ''}`}
              aria-pressed={draft.market === 'coin'}
              onClick={() => setField('market', 'coin')}
            >
              <Coins size={16} aria-hidden="true" />
              Meme Coins
            </button>
          </div>
        </div>

        <div className="form-row trading-form__symbol-row">
          <div className="field">
            <label htmlFor={`${idPrefix}-symbol`}>Symbol</label>
            <input
              id={`${idPrefix}-symbol`}
              type="text"
              list={symbolListId}
              value={draft.symbol}
              onChange={(event) => setField('symbol', event.target.value)}
              placeholder={draft.market === 'future' ? 'z. B. BTC/USD' : 'z. B. PEPE/USD'}
              maxLength={24}
              autoComplete="off"
              spellCheck={false}
              required
            />
            <datalist id={symbolListId}>
              {SYMBOL_SUGGESTIONS.map((symbol) => (
                <option key={symbol} value={symbol} />
              ))}
            </datalist>
          </div>

          <div className="field">
            <span className="field__label" id={`${idPrefix}-direction-label`}>
              Richtung
            </span>
            <div
              className="trading-choice-row trading-choice-row--compact"
              role="group"
              aria-labelledby={`${idPrefix}-direction-label`}
            >
              {DIRECTIONS.map((direction) => {
                const Icon = direction.id === 'short' ? ArrowDownRight : ArrowUpRight;
                return (
                  <button
                    key={direction.id}
                    type="button"
                    className={`trading-choice trading-choice--direction trading-choice--${direction.id}${
                      draft.direction === direction.id ? ' is-active' : ''
                    }`}
                    aria-pressed={draft.direction === direction.id}
                    onClick={() => setField('direction', direction.id)}
                  >
                    <Icon size={15} aria-hidden="true" />
                    {direction.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor={`${idPrefix}-entry`}>Einstieg (Preis)</label>
            <input
              id={`${idPrefix}-entry`}
              type="text"
              inputMode="decimal"
              value={draft.entry}
              onChange={(event) => setField('entry', event.target.value)}
              placeholder="z. B. 61200 oder 0,000012"
              autoComplete="off"
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-exit`}>Ausstieg (Preis)</label>
            <input
              id={`${idPrefix}-exit`}
              type="text"
              inputMode="decimal"
              value={draft.exit}
              onChange={(event) => setField('exit', event.target.value)}
              placeholder="Leer lassen für offenen Trade"
              autoComplete="off"
            />
            <span className="field__hint">Leer lassen, solange der Trade offen ist.</span>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor={`${idPrefix}-size`}>Größe (Menge oder Kontrakte)</label>
            <input
              id={`${idPrefix}-size`}
              type="text"
              inputMode="decimal"
              value={draft.size}
              onChange={(event) => setField('size', event.target.value)}
              placeholder="z. B. 0,05 oder 500"
              autoComplete="off"
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-date`}>Datum</label>
            <input
              id={`${idPrefix}-date`}
              type="date"
              value={draft.date}
              onChange={(event) => setField('date', event.target.value)}
              required
            />
            <span className="field__hint">
              Bei geschlossenen Trades der Ausstiegstag – danach richtet sich der PnL-Kalender.
            </span>
          </div>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-strategy`}>Strategie</label>
          <input
            id={`${idPrefix}-strategy`}
            type="text"
            list={strategyListId}
            value={draft.strategy}
            onChange={(event) => setField('strategy', event.target.value)}
            placeholder="z. B. Breakout, Pullback, Trendfolge"
            maxLength={60}
            autoComplete="off"
          />
          <datalist id={strategyListId}>
            {STRATEGY_SUGGESTIONS.map((strategy) => (
              <option key={strategy} value={strategy} />
            ))}
          </datalist>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-reason`}>Grund / These (fürs Journal)</label>
          <textarea
            id={`${idPrefix}-reason`}
            rows={2}
            value={draft.reason}
            onChange={(event) => setField('reason', event.target.value)}
            placeholder="Warum hast du den Trade genommen? Was war dein Plan?"
            maxLength={800}
          />
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-note`}>Notiz</label>
          <textarea
            id={`${idPrefix}-note`}
            rows={3}
            value={draft.note}
            onChange={(event) => setField('note', event.target.value)}
            placeholder="Was lief gut, was nicht? Was nimmst du mit?"
            maxLength={1000}
          />
        </div>

        <div
          className={`trading-form-preview${
            !preview ? '' : preview.open ? ' is-open' : ` ${pnlTone(preview.pnl)}`
          }`}
          aria-live="polite"
        >
          <span className="trading-form-preview__label">Ergebnis</span>
          <strong className="trading-form-preview__value">
            {!preview
              ? '–'
              : preview.open
                ? 'Offen (kein Ausstieg)'
                : formatMoney(preview.pnl, { signed: true })}
          </strong>
          <small>
            Ohne Gebühren. Long: (Ausstieg − Einstieg) × Größe, Short: (Einstieg − Ausstieg) × Größe.
          </small>
        </div>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn btn--primary">
            {editing ? 'Änderungen speichern' : 'Trade speichern'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
