import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChartCandlestick,
  Coins,
  KeyRound,
  ListFilter,
  NotebookPen,
  Plus,
} from 'lucide-react';
import TradeFormModal from '../components/trading/TradeFormModal.jsx';
import TradingCalendar from '../components/trading/TradingCalendar.jsx';
import TradingJournal from '../components/trading/TradingJournal.jsx';
import TradingKraken from '../components/trading/TradingKraken.jsx';
import TradingOverview from '../components/trading/TradingOverview.jsx';
import TradingStats from '../components/trading/TradingStats.jsx';
import { formatWeekdayDate } from '../lib/dates.js';
import { pickText } from '../lib/runtime.js';
import {
  MARKET_FILTERS,
  MARKET_LABELS,
  applyKrakenSync,
  clearKrakenAccount,
  computeTradingStats,
  countKrakenImport,
  createTradeId,
  filterTradesByMarket,
  formatDateTime,
  formatMoney,
  formatPercent,
  marketBreakdown,
  monthKeyOf,
  normalizeTrading,
  shiftMonthKey,
  summarizeTrades,
  tradePnl,
} from '../lib/trading.js';
import { TradingApiError, tradingApi } from '../lib/tradingApi.js';
import '../trading.css';

const TABS = [
  { id: 'overview', label: 'Übersicht', icon: ChartCandlestick },
  { id: 'calendar', label: 'PnL-Kalender', icon: CalendarDays },
  { id: 'stats', label: 'Statistik', icon: BarChart3 },
  { id: 'journal', label: 'Journal', icon: NotebookPen },
  { id: 'kraken', label: 'Kraken', icon: KeyRound },
];

const EMPTY_KRAKEN = {
  loading: true,
  offline: false,
  spot: null,
  futures: null,
};

function pnlTone(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'is-flat';
  const number = Number(value);
  if (number > 0.004) return 'is-win';
  if (number < -0.004) return 'is-loss';
  return 'is-flat';
}

function krakenStateFromPayload(state) {
  return {
    loading: false,
    offline: false,
    spot: state?.spot || null,
    futures: state?.futures || null,
  };
}

export default function TradingView({ state, today, mutate, requestConfirm }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [marketFilter, setMarketFilter] = useState('all');
  const [calendarMonth, setCalendarMonth] = useState(() => monthKeyOf(today));
  const [selectedDate, setSelectedDate] = useState(today);
  const [form, setForm] = useState(null);
  const [tradeFeedback, setTradeFeedback] = useState('');
  const [kraken, setKraken] = useState(EMPTY_KRAKEN);
  const [krakenBusy, setKrakenBusy] = useState('');
  const [krakenFeedback, setKrakenFeedback] = useState({ spot: null, futures: null });

  const trading = useMemo(() => normalizeTrading(state.trading), [state.trading]);
  const filteredTrades = useMemo(
    () => filterTradesByMarket(trading.trades, marketFilter),
    [trading.trades, marketFilter],
  );
  const stats = useMemo(() => computeTradingStats(filteredTrades), [filteredTrades]);
  const marketStats = useMemo(() => marketBreakdown(trading.trades), [trading.trades]);
  const allSummary = useMemo(() => summarizeTrades(trading.trades, 'all'), [trading.trades]);
  const filterSummary =
    marketFilter === 'all'
      ? allSummary
      : marketStats.find((market) => market.id === marketFilter) || allSummary;
  const filterLabel = marketFilter === 'all' ? 'Alle Trades' : MARKET_LABELS[marketFilter];
  const filterCounts = {
    all: allSummary.count,
    future: marketStats.find((market) => market.id === 'future')?.count || 0,
    coin: marketStats.find((market) => market.id === 'coin')?.count || 0,
  };

  useEffect(() => {
    let active = true;
    tradingApi
      .getKraken()
      .then((data) => {
        if (active) setKraken(krakenStateFromPayload(data.state));
      })
      .catch((error) => {
        if (!active) return;
        const offline = error instanceof TradingApiError && error.code === 'offline';
        setKraken({ loading: false, offline, spot: null, futures: null });
        if (!offline) {
          const text = error?.message || 'Der Kraken-Status konnte nicht geladen werden.';
          setKrakenFeedback({ spot: { type: 'error', text }, futures: { type: 'error', text } });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const setMarket = (market) => {
    setMarketFilter((previous) => (previous === market ? 'all' : market));
    setTradeFeedback('');
  };

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    setTradeFeedback('');
  };

  const openNewTrade = () => {
    setForm({ trade: null });
    setTradeFeedback('');
  };

  const openEditTrade = (trade) => {
    setForm({ trade });
    setTradeFeedback('');
  };

  const deleteTrade = (trade) => {
    requestConfirm({
      title: 'Trade löschen?',
      message: `${trade.symbol} (${MARKET_LABELS[trade.market]}, ${formatWeekdayDate(trade.date)}) wird nur lokal gelöscht.${
        trade.source !== 'manual'
          ? ' Bei einem Kraken-Import kann der Trade beim nächsten Abgleich wieder erscheinen.'
          : ''
      }`,
      confirmLabel: 'Trade löschen',
      onConfirm: () => {
        mutate((previous) => {
          const current = normalizeTrading(previous.trading);
          return {
            trading: normalizeTrading({
              ...current,
              trades: current.trades.filter((item) => item.id !== trade.id),
            }),
          };
        });
        setTradeFeedback('Trade gelöscht.');
      },
    });
  };

  const saveTrade = (values) => {
    const editing = form?.trade || null;
    const stamp = new Date().toISOString();
    mutate((previous) => {
      const current = normalizeTrading(previous.trading);
      const trades = editing
        ? current.trades.map((trade) =>
            trade.id === editing.id ? { ...trade, ...values, updatedAt: stamp } : trade,
          )
        : [
            {
              ...values,
              id: createTradeId(),
              source: 'manual',
              externalId: '',
              createdAt: stamp,
              updatedAt: stamp,
            },
            ...current.trades,
          ];
      return { trading: normalizeTrading({ ...current, trades }) };
    });
    setTradeFeedback(editing ? 'Trade aktualisiert.' : 'Trade gespeichert.');
    setForm(null);
  };

  const openDay = (date) => {
    setCalendarMonth(monthKeyOf(date));
    setSelectedDate(date);
    setTradeFeedback('');
    setActiveTab('calendar');
  };

  const changeMonth = (monthKey, delta) => {
    setCalendarMonth(shiftMonthKey(monthKey, delta));
    setSelectedDate(null);
  };

  const goToday = () => {
    setCalendarMonth(monthKeyOf(today));
    setSelectedDate(today);
  };

  const applyImport = (source, data, mode) => {
    if (data?.state) setKraken(krakenStateFromPayload(data.state));
    const payload = source === 'spot' ? { spot: data.spot } : { futures: data.futures };
    mutate((previous) => {
      const current = normalizeTrading(previous.trading);
      return { trading: applyKrakenSync(current, payload, new Date().toISOString()).trading };
    });

    const counts = countKrakenImport(source, source === 'spot' ? data.spot : data.futures);
    const label = source === 'spot' ? 'Kraken Spot' : 'Kraken Futures';
    const tradeText =
      counts.count === 0 ? 'keine Trades' : `${counts.count} ${counts.count === 1 ? 'Trade' : 'Trades'}`;
    const openText = counts.openCount ? `, davon ${counts.openCount} offen` : '';
    let extra = '';
    if (source === 'spot' && data.spot?.balances?.length) {
      extra = ` · ${data.spot.balances.length} ${data.spot.balances.length === 1 ? 'Guthaben' : 'Guthaben'}`;
    }
    if (source === 'futures' && data.futures?.account?.portfolioValue !== null && data.futures?.account?.portfolioValue !== undefined) {
      extra = ` · Portfolio-Wert ${formatMoney(data.futures.account.portfolioValue)}`;
    }
    const truncated = Boolean(
      source === 'spot' ? data.spot?.truncated : data.futures?.truncated,
    );
    const limitNote = truncated ? ' · Seitenlimit erreicht, ältere Fills wurden nicht geladen' : '';
    const text =
      mode === 'connect'
        ? `${label} verbunden (nur Lesen). ${tradeText} abgeglichen${openText}${extra}${limitNote}.`
        : `Abgleich fertig: ${tradeText} abgeglichen${openText}${extra}${limitNote}.`;
    setKrakenFeedback((previous) => ({ ...previous, [source]: { type: 'ok', text } }));
  };

  const handleConnect = async (source, payload) => {
    setKrakenBusy(source);
    setKrakenFeedback((previous) => ({ ...previous, [source]: null }));
    try {
      const data =
        source === 'spot' ? await tradingApi.connectSpot(payload) : await tradingApi.connectFutures(payload);
      applyImport(source, data, 'connect');
      return true;
    } catch (error) {
      if (error?.data?.state) setKraken(krakenStateFromPayload(error.data.state));
      if (error instanceof TradingApiError && error.code === 'offline') {
        setKraken((previous) => ({ ...previous, offline: true }));
      }
      setKrakenFeedback((previous) => ({
        ...previous,
        [source]: {
          type: 'error',
          text: error?.message || 'Die Verbindung zu Kraken ist fehlgeschlagen.',
        },
      }));
      return false;
    } finally {
      setKrakenBusy('');
    }
  };

  const handleSync = async (source) => {
    setKrakenBusy(`${source}-sync`);
    setKrakenFeedback((previous) => ({ ...previous, [source]: null }));
    try {
      const data = await tradingApi.syncKraken(source);
      applyImport(source, data, 'sync');
    } catch (error) {
      if (error?.data?.state) setKraken(krakenStateFromPayload(error.data.state));
      if (error instanceof TradingApiError && error.code === 'offline') {
        setKraken((previous) => ({ ...previous, offline: true }));
      }
      setKrakenFeedback((previous) => ({
        ...previous,
        [source]: { type: 'error', text: error?.message || 'Der Abgleich mit Kraken ist fehlgeschlagen.' },
      }));
    } finally {
      setKrakenBusy('');
    }
  };

  const handleDisconnect = (source, label) => {
    requestConfirm({
      title: `${label} trennen?`,
      message:
        'Der Read-only-Schlüssel wird vom lokalen Server gelöscht (server/.data/kraken.json). Bereits importierte Trades und deine Notizen bleiben erhalten.',
      confirmLabel: 'Verbindung trennen',
      onConfirm: async () => {
        setKrakenBusy(`${source}-disconnect`);
        setKrakenFeedback((previous) => ({ ...previous, [source]: null }));
        try {
          const data = await tradingApi.disconnectKraken(source);
          setKraken(krakenStateFromPayload(data.state));
          mutate((previous) => ({
            trading: clearKrakenAccount(previous.trading, source),
          }));
          setKrakenFeedback((previous) => ({
            ...previous,
            [source]: { type: 'ok', text: `${label} getrennt. Der Schlüssel wurde lokal gelöscht.` },
          }));
        } catch (error) {
          if (error?.data?.state) setKraken(krakenStateFromPayload(error.data.state));
          if (error instanceof TradingApiError && error.code === 'offline') {
            setKraken((previous) => ({ ...previous, offline: true }));
          }
          setKrakenFeedback((previous) => ({
            ...previous,
            [source]: { type: 'error', text: error?.message || 'Trennen ist fehlgeschlagen.' },
          }));
        } finally {
          setKrakenBusy('');
        }
      },
    });
  };

  const account = trading.krakenAccount;
  const stableBalance = account.spotBalances.find((balance) =>
    ['USD', 'USDT', 'USDC'].includes(balance.asset),
  );
  let krakenValue = '–';
  let krakenMeta = 'Kein Kraken-Schlüssel verbunden';
  if (kraken.loading) {
    krakenMeta = 'Kraken-Status wird geladen …';
  } else if (account.futuresPortfolioValue !== null) {
    krakenValue = formatMoney(account.futuresPortfolioValue);
    krakenMeta = `Kraken Futures · Portfolio${
      account.futuresUnrealizedPnl !== null
        ? ` · unrealisiert ${formatMoney(account.futuresUnrealizedPnl, { signed: true })}`
        : ''
    }`;
  } else if (stableBalance) {
    krakenValue = formatMoney(stableBalance.amount);
    krakenMeta = `Kraken Spot · ${stableBalance.asset}-Guthaben`;
  } else if (account.spotBalances.length) {
    krakenValue = `${account.spotBalances.length} Spot-Guthaben`;
    krakenMeta = 'Kraken Spot · kein USD-Guthaben';
  } else if (kraken.offline) {
    krakenMeta = pickText('Online nicht verfügbar', 'Lokaler Server nicht erreichbar');
  }

  const openFuture = filteredTrades.filter(
    (trade) => trade.market === 'future' && tradePnl(trade) === null,
  ).length;
  const openCoin = filteredTrades.filter(
    (trade) => trade.market === 'coin' && tradePnl(trade) === null,
  ).length;

  const showTradingChrome = activeTab !== 'kraken';

  return (
    <div className="view learn-view trading-view">
      <div className="view-toolbar trading-toolbar">
        <div className="learn-tabs trading-tabs" role="tablist" aria-label="Trading-Bereiche">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`trading-tab-${tab.id}`}
                aria-selected={active}
                aria-controls={`trading-panel-${tab.id}`}
                className={`learn-tab${active ? ' is-active' : ''}`}
                onClick={() => selectTab(tab.id)}
              >
                <Icon size={16} aria-hidden="true" />
                {tab.label}
                {tab.id === 'overview' ? (
                  <span className="learn-tab__count">{trading.trades.length}</span>
                ) : null}
              </button>
            );
          })}
        </div>
        <button type="button" className="btn btn--primary trading-add-btn" onClick={openNewTrade}>
          <Plus size={17} aria-hidden="true" />
          Trade eintragen
        </button>
      </div>

      {showTradingChrome ? (
        <>
          <div className="trading-filter-bar">
            <span className="trading-filter-bar__label">
              <ListFilter size={15} aria-hidden="true" />
              Filter
            </span>
            <div className="segmented trading-filter" role="group" aria-label="Nach Markt filtern">
              {MARKET_FILTERS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`segmented__btn${marketFilter === option.id ? ' is-active' : ''}`}
                  aria-pressed={marketFilter === option.id}
                  onClick={() => {
                    setMarketFilter(option.id);
                    setTradeFeedback('');
                  }}
                >
                  {option.label}
                  <span className="segmented__count">{filterCounts[option.id]}</span>
                </button>
              ))}
            </div>
            <p className="trading-filter-bar__summary">
              {marketFilter === 'all' ? 'Alle Bereiche' : `Nur ${filterLabel}`}
              {filterSummary.closedCount ? (
                <>
                  {' · '}
                  <strong className={pnlTone(filterSummary.pnl)}>
                    {formatMoney(filterSummary.pnl, { signed: true })}
                  </strong>
                </>
              ) : (
                ' · noch kein Ergebnis'
              )}
            </p>
          </div>

          <div className="trading-market-strip" aria-label="Summen je Bereich">
            {marketStats.map((market) => {
              const Icon = market.id === 'future' ? ChartCandlestick : Coins;
              const active = marketFilter === market.id;
              return (
                <button
                  key={market.id}
                  type="button"
                  className={`glass trading-market-card trading-market-card--${market.id}${
                    active ? ' is-active' : ''
                  }`}
                  aria-pressed={active}
                  onClick={() => setMarket(market.id)}
                  title={active ? 'Filter aufheben' : `Nur ${market.label} anzeigen`}
                >
                  <span className="trading-market-card__head">
                    <span className={`trading-badge trading-badge--${market.id}`}>
                      <Icon size={13} aria-hidden="true" />
                      {market.label}
                    </span>
                    <span className="trading-market-card__filter">
                      {active ? 'Filter aktiv' : 'Filtern'}
                    </span>
                  </span>
                  <strong
                    className={`trading-market-card__pnl ${
                      market.closedCount ? pnlTone(market.pnl) : 'is-flat'
                    }`}
                  >
                    {market.closedCount ? formatMoney(market.pnl, { signed: true }) : '–'}
                  </strong>
                  <span className="trading-market-card__meta">
                    {market.openCount} offen · {market.closedCount} geschlossen
                    {market.closedCount ? ` · ${formatPercent(market.winRate)} Trefferquote` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      ) : null}

      {tradeFeedback ? (
        <p className="learn-feedback trading-feedback" role="status">
          {tradeFeedback}
        </p>
      ) : null}

      <div
        role="tabpanel"
        id={`trading-panel-${activeTab}`}
        aria-labelledby={`trading-tab-${activeTab}`}
        className="trading-tabpanel"
      >
        {activeTab === 'overview' ? (
          <>
            <section className="trading-metric-grid" aria-label="Konto-Kennzahlen">
              <article className="glass trading-metric">
                <span className="trading-metric__label">Ergebnis</span>
                <strong
                  className={`trading-metric__value ${
                    stats.closedCount ? pnlTone(stats.netPnl) : 'is-flat'
                  }`}
                >
                  {stats.closedCount ? formatMoney(stats.netPnl, { signed: true }) : '–'}
                </strong>
                <span className="trading-metric__meta">
                  {stats.closedCount
                    ? `${stats.closedCount} geschlossene ${stats.closedCount === 1 ? 'Position' : 'Positionen'}${
                        marketFilter === 'all' ? '' : ` · ${filterLabel}`
                      }`
                    : 'Noch keine geschlossenen Trades'}
                </span>
              </article>
              <article className="glass trading-metric">
                <span className="trading-metric__label">Offene Trades</span>
                <strong className="trading-metric__value">{stats.openCount}</strong>
                <span className="trading-metric__meta">
                  {openFuture} {openFuture === 1 ? 'Future' : 'Futures'} · {openCoin}{' '}
                  {openCoin === 1 ? 'Meme Coin' : 'Meme Coins'}
                </span>
              </article>
              <article className="glass trading-metric">
                <span className="trading-metric__label">Geschlossene Trades</span>
                <strong className="trading-metric__value">{stats.closedCount}</strong>
                <span className="trading-metric__meta">
                  {stats.closedCount
                    ? `${stats.wins} im Plus · ${stats.losses} im Minus`
                    : 'Noch keine abgeschlossen'}
                </span>
              </article>
              <article className="glass trading-metric">
                <span className="trading-metric__label">Trefferquote</span>
                <strong className="trading-metric__value">
                  {stats.closedCount ? formatPercent(stats.winRate) : '–'}
                </strong>
                <span className="trading-metric__meta">
                  {stats.closedCount
                    ? `${stats.wins} von ${stats.closedCount} gewonnen`
                    : 'Braucht geschlossene Trades'}
                </span>
              </article>
              <article
                className="glass trading-metric"
                title={account.updatedAt ? `Kraken-Stand: ${formatDateTime(account.updatedAt)}` : undefined}
              >
                <span className="trading-metric__label">Kraken-Konto</span>
                <strong className="trading-metric__value trading-metric__value--kraken">{krakenValue}</strong>
                <span className="trading-metric__meta">{krakenMeta}</span>
              </article>
            </section>

            <TradingOverview
              trades={trading.trades}
              filteredTrades={filteredTrades}
              marketFilter={marketFilter}
              onEdit={openEditTrade}
              onDelete={deleteTrade}
              onNew={openNewTrade}
              onOpenDay={openDay}
              onSetFilter={(value) => {
                setMarketFilter(value);
                setTradeFeedback('');
              }}
            />
          </>
        ) : null}

        {activeTab === 'calendar' ? (
          <TradingCalendar
            trades={filteredTrades}
            monthKey={calendarMonth}
            selectedDate={selectedDate}
            today={today}
            onMonthChange={changeMonth}
            onSelectDate={setSelectedDate}
            onToday={goToday}
            onEdit={openEditTrade}
            onDelete={deleteTrade}
          />
        ) : null}

        {activeTab === 'stats' ? (
          <TradingStats
            stats={stats}
            marketStats={marketStats}
            marketFilter={marketFilter}
            onNew={openNewTrade}
          />
        ) : null}

        {activeTab === 'journal' ? (
          <TradingJournal
            trades={filteredTrades}
            marketFilter={marketFilter}
            onEdit={openEditTrade}
            onDelete={deleteTrade}
            onNew={openNewTrade}
            onSetFilter={(value) => {
              setMarketFilter(value);
              setTradeFeedback('');
            }}
          />
        ) : null}

        {activeTab === 'kraken' ? (
          <TradingKraken
            kraken={kraken}
            busy={krakenBusy}
            feedback={krakenFeedback}
            onConnect={handleConnect}
            onSync={handleSync}
            onDisconnect={handleDisconnect}
          />
        ) : null}
      </div>

      {form ? (
        <TradeFormModal
          trade={form.trade}
          today={today}
          onSave={saveTrade}
          onClose={() => setForm(null)}
        />
      ) : null}
    </div>
  );
}
