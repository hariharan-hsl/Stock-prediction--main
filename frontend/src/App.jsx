import { useState, useCallback, useEffect, useMemo, lazy, Suspense } from 'react';
import SearchBar from './components/SearchBar';
import StockChart from './components/StockChart';
import IndicatorSelector from './components/IndicatorSelector';
import RecommendationBadge from './components/RecommendationBadge';
import RefreshControl from './components/RefreshControl';
import LoadingLogo from './components/LoadingLogo';
import ErrorBoundary from './components/ErrorBoundary';
import StockLogo from './components/StockLogo';
import {
  getStockData, getIndicators, getPredictions,
  getSentiment, getRecommendation, healthCheck,
  invalidateApiCache,
} from './services/api';
import { FiActivity, FiBarChart2, FiCpu, FiMessageCircle, FiLayers, FiAlertCircle } from 'react-icons/fi';
import './App.css';

// Code-split heavy chart/marketing panels so initial bundle stays lean
const IndicatorCharts = lazy(() => import('./components/IndicatorCharts'));
const PredictionPanel = lazy(() => import('./components/PredictionPanel'));
const SentimentPanel = lazy(() => import('./components/SentimentPanel'));
const ComparisonView = lazy(() => import('./components/ComparisonView'));
const WelcomeHero = lazy(() => import('./components/WelcomeHero'));
const MethodologySection = lazy(() => import('./components/MethodologySection'));

const TABS = [
  { id: 'overview', label: 'Overview', icon: FiBarChart2 },
  { id: 'predictions', label: 'Predictions', icon: FiCpu },
  { id: 'sentiment', label: 'Sentiment', icon: FiMessageCircle },
  { id: 'compare', label: 'Compare', icon: FiLayers },
];

function getInitialTicker() {
  try {
    return decodeURIComponent(window.location.hash.replace(/^#/, '')).toUpperCase().slice(0, 12);
  } catch {
    return '';
  }
}

/**
 * Declarative async resource hook:
 * - Zero synchronous setState inside effects (avoids cascading renders)
 * - Automatic cancellation on key/enabled change prevents race conditions
 * - Retains previous data while loading the next key for smooth UI transitions
 */
function useAsyncResource(key, fetchFn, enabled = true, scope = key) {
  const [state, setState] = useState({ key: '', scope: '', status: 'idle', data: null, error: null });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;

    Promise.resolve(fetchFn())
      .then((data) => {
        if (!cancelled) setState({ key, scope, status: 'done', data, error: null });
      })
      .catch((error) => {
        if (!cancelled) setState((prev) => ({
          key,
          scope,
          status: 'error',
          data: prev.scope === scope ? prev.data : null,
          error,
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [key, enabled, scope, fetchFn]);

  if (!enabled) return { data: null, loading: false, error: null };
  const inScopeData = state.scope === scope ? state.data : null;
  if (state.key !== key) return { data: inScopeData, loading: true, error: null };
  return { data: state.data, loading: false, error: state.status === 'error' ? state.error : null };
}

function SectionFallback({ label = 'Loading module…', sublabel = '', height = 260 }) {
  return (
    <div className="glass-card section-fallback" style={{ minHeight: height }}>
      <LoadingLogo label={label} sublabel={sublabel} size="md" />
    </div>
  );
}

const preloadMap = {
  predictions: () => import('./components/PredictionPanel'),
  sentiment: () => import('./components/SentimentPanel'),
  compare: () => import('./components/ComparisonView'),
};

function BackendStatus() {
  const [status, setStatus] = useState('checking'); // checking | online | offline

  useEffect(() => {
    let cancelled = false;
    let timer = null;

    const poll = async () => {
      let next = 'offline';
      try {
        await healthCheck();
        next = 'online';
      } catch {
        next = 'offline';
      }
      if (cancelled) return;
      setStatus(next);
      if (document.visibilityState === 'visible') {
        timer = setTimeout(poll, next === 'online' ? 30000 : 4000);
      }
    };

    const kickoff = setTimeout(poll, 0);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (timer) clearTimeout(timer);
        timer = setTimeout(poll, 0);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearTimeout(kickoff);
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const label = status === 'online' ? 'API Live' : status === 'offline' ? 'API Offline' : 'Connecting…';
  return (
    <span className={`backend-status ${status}`} title="Backend API connection status">
      <span className="status-dot" />
      {label}
    </span>
  );
}

export default function App() {
  const [ticker, setTicker] = useState(getInitialTicker);
  const [period, setPeriod] = useState('1y');
  const [activeTab, setActiveTab] = useState('overview');
  const [activeIndicators, setActiveIndicators] = useState(['sma', 'bollinger']);
  const [refreshTick, setRefreshTick] = useState(0);

  const activeIndicatorsKey = useMemo(() => activeIndicators.join(','), [activeIndicators]);
  const hasTicker = Boolean(ticker);

  // Each resource fetches independently and lazily by tab
  const fetchStock = useCallback(() => getStockData(ticker, period), [ticker, period]);
  const fetchInd = useCallback(
    () => getIndicators(ticker, period, activeIndicatorsKey),
    [ticker, period, activeIndicatorsKey]
  );
  const fetchRec = useCallback(() => getRecommendation(ticker), [ticker]);
  const fetchPred = useCallback(() => getPredictions(ticker), [ticker]);
  const fetchSent = useCallback(() => getSentiment(ticker), [ticker]);

  const stockRes = useAsyncResource(
    `${ticker}|${period}|${refreshTick}`,
    fetchStock,
    hasTicker,
    ticker
  );

  const indRes = useAsyncResource(
    `${ticker}|${period}|${activeIndicatorsKey}|${refreshTick}`,
    fetchInd,
    hasTicker && activeIndicators.length > 0,
    ticker
  );

  const recRes = useAsyncResource(
    `${ticker}|${refreshTick}`,
    fetchRec,
    hasTicker && activeTab === 'overview',
    ticker
  );

  const predRes = useAsyncResource(
    `${ticker}|${refreshTick}`,
    fetchPred,
    hasTicker && activeTab === 'predictions',
    ticker
  );

  const sentRes = useAsyncResource(
    `${ticker}|${refreshTick}`,
    fetchSent,
    hasTicker && activeTab === 'sentiment',
    ticker
  );

  const currentStockData = stockRes.data;
  const currentIndicators = activeIndicators.length ? indRes.data : null;

  const handleSelectTicker = useCallback((t) => {
    const sym = t.trim().toUpperCase();
    setTicker(sym);
    setActiveTab('overview');
    try { window.history.replaceState(null, '', `#${encodeURIComponent(sym)}`); } catch { /* ignore */ }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handlePeriodChange = useCallback((p) => {
    setPeriod(p);
  }, []);

  const handleToggleIndicator = useCallback((id) => {
    setActiveIndicators((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const handleRefresh = useCallback(() => {
    invalidateApiCache();
    setRefreshTick((n) => n + 1);
  }, []);

  // Sync ticker when the URL hash changes via browser navigation or shared links
  useEffect(() => {
    const onHashChange = () => {
      const next = getInitialTicker();
      setTicker((prev) => (prev === next ? prev : next));
      if (next) setActiveTab('overview');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleGoHome = useCallback(() => {
    setTicker('');
    setActiveTab('overview');
    try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
  }, []);

  return (
    <div className="app">
      {/* Header */}
      <header className="app-header">
        <div className="header-left">
          <button
            type="button"
            className="logo logo-button"
            onClick={handleGoHome}
            title="Back to home"
          >
            <span className={`logo-mark ${stockRes.loading && ticker ? 'is-syncing' : ''}`}>
              <FiActivity size={20} className="logo-icon" />
            </span>
            <span className="logo-text">StockPulse</span>
            <span className="logo-tag">AI</span>
          </button>
        </div>
        <SearchBar onSelect={handleSelectTicker} currentTicker={ticker} />
        <div className="header-right">
          <BackendStatus />
          <RefreshControl onRefresh={handleRefresh} loading={stockRes.loading} />
        </div>
      </header>

      {/* Main Content */}
      <ErrorBoundary label="Workspace" minHeight={420}>
      <main className="app-main">
        {!ticker ? (
          <Suspense fallback={<SectionFallback label="Preparing your workspace…" sublabel="Loading live market intelligence" height={520} />}>
            <WelcomeHero onSelectTicker={handleSelectTicker} />
          </Suspense>
        ) : (
          <>
            {stockRes.error && (
              <div className="error-banner fade-in-up" role="alert">
                <FiAlertCircle size={18} />
                <span>
                  {`Failed to load data for ${ticker}. Check the ticker symbol or verify the backend is running on port 5000.`}
                </span>
              </div>
            )}

            {/* Active stock context strip */}
            <div className="context-bar fade-in-up">
              <div className="context-left">
                <div
                  className="company-logo-container context-logo-container"
                  title={`${currentStockData?.meta?.name || ticker} company logo`}
                >
                  <StockLogo
                    symbol={ticker}
                    name={currentStockData?.meta?.name || ticker}
                    size={34}
                  />
                </div>
                <span className="context-symbol mono">{ticker}</span>
                {currentStockData?.meta?.name && (
                  <span className="context-name">{currentStockData.meta.name}</span>
                )}
                {currentStockData?.meta?.sector && (
                  <span className="context-sector">{currentStockData.meta.sector}</span>
                )}
              </div>
              <div className="context-right">
                <span className={`context-live ${stockRes.loading || indRes.loading ? 'is-syncing' : ''}`}>
                  <span className="status-dot" />
                  {stockRes.loading ? 'Updating prices…' : indRes.loading ? 'Updating indicators…' : 'Data synced'}
                </span>
              </div>
            </div>

            {/* Tabs */}
            <nav className="tab-nav" role="tablist" aria-label="Dashboard sections">
              {TABS.map(({ id, label, icon }) => {
                const TabIcon = icon;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === id}
                    className={`tab-btn ${activeTab === id ? 'active' : ''}`}
                    onClick={() => setActiveTab(id)}
                    onMouseEnter={() => preloadMap[id]?.()}
                    onFocus={() => preloadMap[id]?.()}
                  >
                    <TabIcon size={16} className="tab-icon-svg" />
                    {label}
                  </button>
                );
              })}
            </nav>

            {/* Tab Content */}
            <div className="tab-content">
              {activeTab === 'overview' && (
                <div className="overview-layout fade-in-up">
                  <div className="overview-main">
                    {stockRes.loading && !currentStockData ? (
                      <SectionFallback label="Loading market chart…" sublabel={`Fetching live OHLCV history for ${ticker}`} height={420} />
                    ) : currentStockData ? (
                      <StockChart
                        data={currentStockData.data}
                        meta={currentStockData.meta}
                        period={period}
                        onPeriodChange={handlePeriodChange}
                        indicators={currentIndicators}
                        demo={Boolean(currentStockData.demo)}
                      />
                    ) : (
                      <div className="glass-card loading-container">
                        <span>No chart data available for {ticker}.</span>
                      </div>
                    )}
                    <IndicatorSelector active={activeIndicators} onToggle={handleToggleIndicator} />
                    <Suspense fallback={null}>
                      <IndicatorCharts indicators={currentIndicators} activeIndicators={activeIndicators} />
                    </Suspense>
                  </div>
                  <div className="overview-sidebar">
                    <RecommendationBadge recommendation={recRes.data} loading={recRes.loading} />
                    <div className="sidebar-note glass-card">
                      <h4>Quick Tip</h4>
                      <p>
                        Combine the recommendation score with RSI, MACD, and sentiment
                        before drawing conclusions. Open the <strong>Predictions</strong> and{' '}
                        <strong>Sentiment</strong> tabs to load deeper analysis only when you need it.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'predictions' && (
                <div className="predictions-layout fade-in-up">
                  <Suspense fallback={<SectionFallback label="Loading forecast module…" sublabel="Preparing BiLSTM & BiGRU engine" />}>
                    <PredictionPanel predictions={predRes.data} loading={predRes.loading} />
                  </Suspense>
                </div>
              )}

              {activeTab === 'sentiment' && (
                <div className="sentiment-layout fade-in-up">
                  <Suspense fallback={<SectionFallback label="Loading news & sentiment…" sublabel="Preparing sentiment analyzer" />}>
                    <SentimentPanel sentiment={sentRes.data} loading={sentRes.loading} />
                  </Suspense>
                </div>
              )}

              {activeTab === 'compare' && (
                <div className="compare-layout fade-in-up">
                  <Suspense fallback={<SectionFallback label="Loading comparison engine…" sublabel="Preparing multi-stock performance" />}>
                    <ComparisonView key={ticker} currentTicker={ticker} />
                  </Suspense>
                </div>
              )}

              <Suspense fallback={null}>
                <MethodologySection meta={currentStockData?.meta} ticker={ticker} />
              </Suspense>
            </div>
          </>
        )}
      </main>
      </ErrorBoundary>

      {/* Footer */}
      <footer className="app-footer">
        <span>StockPulse AI Dashboard &copy; 2026</span>
        <span className="footer-sep">&bull;</span>
        <span>Market Data: Yahoo Finance</span>
        <span className="footer-sep">&bull;</span>
        <span>Lazy-loaded modules &amp; smart caching enabled</span>
        <span className="footer-sep">&bull;</span>
        <span>Predictions are for educational purposes only</span>
      </footer>
    </div>
  );
}
