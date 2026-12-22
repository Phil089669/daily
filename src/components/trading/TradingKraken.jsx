import { useEffect, useState } from 'react';
import {
  ChartCandlestick,
  Coins,
  Info,
  Link2,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  Unlink,
} from 'lucide-react';
import { pickText } from '../../lib/runtime.js';
import { formatDateTime, formatMoney } from '../../lib/trading.js';

function SourceCard({ source, entry, busy, feedback, offline, onConnect, onSync, onDisconnect }) {
  const spot = source === 'spot';
  const label = spot ? 'Kraken Spot' : 'Kraken Futures';
  const [apiKey, setApiKey] = useState('');
  const [secret, setSecret] = useState('');
  const [showForm, setShowForm] = useState(!entry?.connected);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    setShowForm(!entry?.connected);
  }, [entry?.connected, entry?.connectedAt]);

  const isBusy = busy === source || busy === `${source}-sync` || busy === `${source}-disconnect`;
  const isSyncing = busy === `${source}-sync`;
  const isConnecting = busy === source;
  const isDisconnecting = busy === `${source}-disconnect`;
  const formVisible = !entry?.connected || showForm;
  const connected = Boolean(entry?.connected);
  const counts = entry?.counts || null;

  let countText = '';
  if (connected && counts) {
    const trades = Number(counts.trades) || 0;
    const open = Number(counts.openTrades) || 0;
    const parts = [
      `${trades} ${trades === 1 ? 'Trade' : 'Trades'}`,
      `${open} offen`,
    ];
    if (spot) {
      const balances = Number(counts.balances) || 0;
      parts.push(`${balances} ${balances === 1 ? 'Guthaben' : 'Guthaben'}`);
    } else if (counts.portfolioValue !== null && counts.portfolioValue !== undefined) {
      parts.push(`Portfolio ${formatMoney(counts.portfolioValue)}`);
    }
    countText = parts.join(' · ');
  }

  const submit = async (event) => {
    event.preventDefault();
    setLocalError('');
    const cleanKey = apiKey.trim();
    const cleanSecret = secret.trim();
    if (!cleanKey) {
      setLocalError(`Bitte gib den API-Key für ${label} ein.`);
      return;
    }
    if (!cleanSecret) {
      setLocalError(
        spot ? 'Bitte gib den Private Key von Kraken ein.' : 'Bitte gib das Secret des Futures-Schlüssels ein.',
      );
      return;
    }
    const ok = await onConnect(
      source,
      spot ? { apiKey: cleanKey, privateKey: cleanSecret } : { apiKey: cleanKey, apiSecret: cleanSecret },
    );
    if (ok) {
      setApiKey('');
      setSecret('');
    }
  };

  return (
    <article className={`glass trading-kraken-card trading-kraken-card--${source}`}>
      <header className="trading-kraken-card__head">
        <span className={`trading-kraken-icon trading-kraken-icon--${source}`} aria-hidden="true">
          {spot ? <Coins size={20} /> : <ChartCandlestick size={20} />}
        </span>
        <div className="trading-kraken-card__title">
          <h3>{label}</h3>
          <p>{spot ? 'Spot-Guthaben und Meme-Coin-Trades · nur Lesen' : 'Futures-Konto und Fills · nur Lesen'}</p>
        </div>
        <span className={`learn-pill${connected ? ' trading-pill--ok' : ''}`}>
          {connected ? 'Verbunden' : 'Nicht verbunden'}
        </span>
      </header>

      {connected ? (
        <div className="trading-kraken-card__body">
          <dl className="trading-kraken-meta">
            <div>
              <dt>API-Key</dt>
              <dd>{entry.apiKeyHint || '••••'}</dd>
            </div>
            <div>
              <dt>Zuletzt abgeglichen</dt>
              <dd>{formatDateTime(entry.lastSyncAt || entry.connectedAt)}</dd>
            </div>
            {countText ? (
              <div>
                <dt>Letzter Stand</dt>
                <dd>{countText}</dd>
              </div>
            ) : null}
          </dl>
          {entry.lastStatus === 'error' && entry.lastError && feedback?.type !== 'error' ? (
            <p className="trading-kraken-error" role="alert">
              <TriangleAlert size={14} aria-hidden="true" />
              <span>{entry.lastError}</span>
            </p>
          ) : null}
          <div className="trading-kraken-actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => onSync(source)}
              disabled={offline || isBusy}
            >
              <RefreshCw size={15} className={isSyncing ? 'learn-spin' : undefined} aria-hidden="true" />
              {isSyncing ? 'Gleiche ab …' : 'Jetzt abgleichen'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onDisconnect(source, label)}
              disabled={isBusy}
            >
              <Unlink size={15} aria-hidden="true" />
              {isDisconnecting ? 'Trenne …' : 'Trennen'}
            </button>
            <button
              type="button"
              className="btn btn--soft btn--sm"
              onClick={() => {
                setLocalError('');
                setShowForm((value) => !value);
              }}
              aria-expanded={formVisible}
              disabled={isBusy}
            >
              {formVisible ? 'Schlüssel nicht ändern' : 'Anderen Schlüssel eintragen'}
            </button>
          </div>
        </div>
      ) : null}

      {formVisible ? (
        <form className="trading-kraken-form" onSubmit={submit} autoComplete="off">
          {!connected ? (
            <p className="learn-quiet">
              Trage einen Kraken-Schlüssel mit reinen Leserechten ein. Die Verbindung wird sofort geprüft und
              einmal abgeglichen. Ohne Schlüssel trägst du alles von Hand ein.
            </p>
          ) : null}
          <div className="form-row">
            <div className="field">
              <label htmlFor={`kraken-${source}-key`}>API-Key</label>
              <input
                id={`kraken-${source}-key`}
                type="password"
                value={apiKey}
                onChange={(event) => {
                  setApiKey(event.target.value);
                  if (localError) setLocalError('');
                }}
                placeholder={spot ? 'API-Key von Kraken' : 'API-Key des Futures-Kontos'}
                autoComplete="off"
                spellCheck={false}
                disabled={isBusy || offline}
              />
            </div>
            <div className="field">
              <label htmlFor={`kraken-${source}-secret`}>{spot ? 'Private Key' : 'Secret'}</label>
              <input
                id={`kraken-${source}-secret`}
                type="password"
                value={secret}
                onChange={(event) => {
                  setSecret(event.target.value);
                  if (localError) setLocalError('');
                }}
                placeholder={spot ? 'Private Key (Base64)' : 'Secret (Base64)'}
                autoComplete="off"
                spellCheck={false}
                disabled={isBusy || offline}
              />
            </div>
          </div>

          {localError ? (
            <p className="form-error" role="alert">
              {localError}
            </p>
          ) : null}
          {feedback ? (
            <p
              className={feedback.type === 'error' ? 'form-error' : 'learn-feedback'}
              role={feedback.type === 'error' ? 'alert' : 'status'}
            >
              {feedback.text}
            </p>
          ) : null}

          <div className="trading-kraken-form__actions">
            <button type="submit" className="btn btn--primary btn--sm" disabled={isBusy || offline}>
              <Link2 size={15} aria-hidden="true" />
              {isConnecting ? 'Prüfe Verbindung …' : 'Verbinden & abgleichen'}
            </button>
            {connected ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setLocalError('');
                  setShowForm(false);
                }}
                disabled={isBusy}
              >
                Abbrechen
              </button>
            ) : null}
          </div>

          <p className="learn-quiet">
            {spot ? (
              <>
                Nötige Rechte bei Kraken: <strong>Query Funds</strong> und{' '}
                <strong>Query Closed Orders &amp; Trades</strong>. Keine Handels- oder Auszahlungsrechte.
              </>
            ) : (
              <>
                Nötige Rechte bei Kraken Futures: <strong>Read Only</strong>. Keine Handels- oder
                Auszahlungsrechte.
              </>
            )}{' '}
            Der Schlüssel wird nur lokal in <code>server/.data/kraken.json</code> gespeichert und nie an den
            Browser zurückgegeben.
          </p>
        </form>
      ) : null}

      {connected && !formVisible && feedback ? (
        <p
          className={feedback.type === 'error' ? 'form-error' : 'learn-feedback'}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          {feedback.text}
        </p>
      ) : null}
    </article>
  );
}

export default function TradingKraken({ kraken, busy, feedback, onConnect, onSync, onDisconnect }) {
  const offline = Boolean(kraken.offline);
  return (
    <div className="trading-kraken-view">
      <section className="glass trading-panel trading-kraken-intro">
        <div className="trading-kraken-intro__top">
          <span className="trading-kraken-shield" aria-hidden="true">
            <ShieldCheck size={22} />
          </span>
          <div>
            <h2>Kraken – optional und nur lesend</h2>
            <p>
              Ohne Schlüssel bleibt alles von Hand. Mit einem Read-only-Schlüssel liest Tagesklar
              Kontostand und Handelshistorie und legt die Trades als Import an. Du kannst Trades weiterhin
              von Hand ergänzen und bearbeiten.
            </p>
          </div>
        </div>
        <ul className="trading-kraken-points">
          <li>
            <LockKeyhole size={15} aria-hidden="true" />
            <span>
              <strong>Kein Handel über die App.</strong> Tagesklar kann keine Orders aufgeben, nichts kaufen
              oder verkaufen und kein Geld bewegen.
            </span>
          </li>
          <li>
            <ShieldCheck size={15} aria-hidden="true" />
            <span>
              <strong>Nur lokal gespeichert.</strong> Der Schlüssel liegt ausschließlich auf diesem PC in{' '}
              <code>server/.data/kraken.json</code> und wird nie an den Browser zurückgegeben.
            </span>
          </li>
          <li>
            <Info size={15} aria-hidden="true" />
            <span>
              <strong>Nur Lesedaten.</strong> Abgefragt werden Spot-Balance und TradesHistory sowie
              Futures-Konten und Fills. Importierte Trades enthalten keine Gebühren und keine Finanzierung.
            </span>
          </li>
        </ul>
        {offline ? (
          <p className="trading-kraken-error" role="alert">
            <TriangleAlert size={14} aria-hidden="true" />
            <span>
              {pickText(
                'Online ohne Server nicht verfügbar. Handeinträge funktionieren weiter; der Kraken-Abgleich braucht den lokalen Tagesklar-Server am PC (start.cmd).',
                'Der lokale Server ist nicht erreichbar. Handeinträge funktionieren weiter; der Kraken-Abgleich ist gerade nicht möglich.',
              )}
            </span>
          </p>
        ) : null}
      </section>

      <div className="learn-hint">
        <Info size={16} aria-hidden="true" />
        <p>
          <strong>Hinweis:</strong> Ohne hinterlegten Kraken-Schlüssel werden keine echten Kraken-Daten
          geladen; alle Trades kommen dann von Hand. Für Tests mit einer Attrappe sind importierte Trades als
          „Kraken Spot“ oder „Kraken Futures“ gekennzeichnet. Echte Kraken-Daten erscheinen erst nach
          Hinterlegen eines Read-only-Schlüssels.
        </p>
      </div>

      {kraken.loading ? (
        <p className="learn-quiet">Kraken-Status wird geladen …</p>
      ) : (
        <div className="trading-kraken-grid">
          <SourceCard
            source="spot"
            entry={kraken.spot}
            busy={busy}
            feedback={feedback.spot}
            offline={offline}
            onConnect={onConnect}
            onSync={onSync}
            onDisconnect={onDisconnect}
          />
          <SourceCard
            source="futures"
            entry={kraken.futures}
            busy={busy}
            feedback={feedback.futures}
            offline={offline}
            onConnect={onConnect}
            onSync={onSync}
            onDisconnect={onDisconnect}
          />
        </div>
      )}
    </div>
  );
}
