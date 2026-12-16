import { useState, useCallback, useEffect } from 'react';
import SearchBar from './components/SearchBar';
import StockChart from './components/StockChart';
import IndicatorSelector from './components/IndicatorSelector';
import IndicatorCharts from './components/IndicatorCharts';
import PredictionPanel from './components/PredictionPanel';
import SentimentPanel from './components/SentimentPanel';
import RecommendationBadge from './components/RecommendationBadge';
import ComparisonView from './components/ComparisonView';
import RefreshControl from './components/RefreshControl';
import {
  getStockData, getIndicators, getPredictions,
  getSentiment, getRecommendation
} from './services/api';
import { FiActivity, FiGlobe } from 'react-icons/fi';
import './App.css';

const TABS = [
  { id: 'overview', label: 'Overview', icon: '📊' },
  { id: 'predictions', label: 'Predictions', icon: '🤖' },
  { id: 'sentiment', label: 'Sentiment', icon: '📰' },
  { id: 'compare', label: 'Compare', icon: '📈' },
];

export default function App() {
  const [ticker, setTicker] = useState('');
  const [period, setPeriod] = useState('1y');
  const [activeTab, setActiveTab] = useState('overview');
  const [activeIndicators, setActiveIndicators] = useState(['sma', 'bollinger']);

  // Data states
  const [stockData, setStockData] = useState(null);
  const [indicators, setIndicators] = useState(null);
  const [predictions, setPredictions] = useState(null);
  const [sentiment, setSentiment] = useState(null);
  const [recommendation, setRecommendation] = useState(null);

  // Loading states
  const [loadingStock, setLoadingStock] = useState(false);
  const [loadingIndicators, setLoadingIndicators] = useState(false);
  const [loadingPredictions, setLoadingPredictions] = useState(false);
  const [loadingSentiment, setLoadingSentiment] = useState(false);
  const [loadingRec, setLoadingRec] = useState(false);
  const [error, setError] = useState(null);

  const fetchAllData = useCallback(async (t, p) => {
    if (!t) return;
    setError(null);

    // Fetch stock data + indicators
    setLoadingStock(true);
    setLoadingIndicators(true);
    try {
      const [stockRes, indRes] = await Promise.all([
        getStockData(t, p),
        getIndicators(t, p, activeIndicators.join(',')),
      ]);
      setStockData(stockRes);
      setIndicators(indRes);
    } catch (e) {
      setError(`Failed to load data for ${t}. Please check the ticker and try again.`);
      console.error(e);
    }
    setLoadingStock(false);
    setLoadingIndicators(false);

    // Fetch supplementary data in parallel
    setLoadingPredictions(true);
    setLoadingSentiment(true);
    setLoadingRec(true);

    Promise.all([
      getPredictions(t).then(r => { setPredictions(r); setLoadingPredictions(false); }).catch(() => setLoadingPredictions(false)),
      getSentiment(t).then(r => { setSentiment(r); setLoadingSentiment(false); }).catch(() => setLoadingSentiment(false)),
      getRecommendation(t).then(r => { setRecommendation(r); setLoadingRec(false); }).catch(() => setLoadingRec(false)),
    ]);
  }, [activeIndicators]);

  const handleSelectTicker = useCallback((t) => {
    setTicker(t);
    setStockData(null);
    setIndicators(null);
    setPredictions(null);
    setSentiment(null);
    setRecommendation(null);
    fetchAllData(t, period);
  }, [period, fetchAllData]);

  const handlePeriodChange = useCallback((p) => {
    setPeriod(p);
    if (ticker) {
      setLoadingStock(true);
      setLoadingIndicators(true);
      Promise.all([
        getStockData(ticker, p),
        getIndicators(ticker, p, activeIndicators.join(',')),
      ]).then(([stockRes, indRes]) => {
        setStockData(stockRes);
        setIndicators(indRes);
        setLoadingStock(false);
        setLoadingIndicators(false);
      }).catch(() => {
        setLoadingStock(false);
        setLoadingIndicators(false);
      });
    }
  }, [ticker, activeIndicators]);

  const handleToggleIndicator = useCallback((id) => {
    setActiveIndicators(prev => {
      const next = prev.includes(id)
        ? prev.filter(x => x !== id)
        : [...prev, id];
      // Re-fetch indicators
      if (ticker) {
        setLoadingIndicators(true);
        getIndicators(ticker, period, next.join(',')).then(r => {
          setIndicators(r);
          setLoadingIndicators(false);
        }).catch(() => setLoadingIndicators(false));
      }
      return next;
    });
  }, [ticker, period]);

  const handleRefresh = useCallback(() => {
    if (ticker) fetchAllData(ticker, period);
  }, [ticker, period, fetchAllData]);

  return (
    <div className="app">
      {/* ─── Header ─── */}
      <header className="app-header">
        <div className="header-left">
          <div className="logo">
            <FiActivity size={24} className="logo-icon" />
            <span className="logo-text">StockPulse</span>
            <span className="logo-tag">Dashboard</span>
          </div>
        </div>
        <SearchBar onSelect={handleSelectTicker} currentTicker={ticker} />
        <div className="header-right">
          <RefreshControl onRefresh={handleRefresh} loading={loadingStock} />
        </div>
      </header>

      {/* ─── Main Content ─── */}
      <main className="app-main">
        {!ticker ? (
          <div className="welcome-screen">
            <div className="welcome-content">
              <div className="welcome-icon-wrapper">
                <FiGlobe size={64} className="welcome-icon" />
              </div>
              <h1 className="welcome-title">Welcome to StockPulse</h1>
              <p className="welcome-subtitle">
                AI-powered stock market intelligence dashboard with BiLSTM/BiGRU predictions,
                technical analysis, sentiment tracking, and smart recommendations.
              </p>
              <div className="welcome-suggestions">
                <span className="suggestion-label">Try searching for:</span>
                <div className="suggestion-tags">
                  {['AAPL', 'MSFT', 'GOOGL', 'TSLA', 'AMZN', 'NVDA'].map(t => (
                    <button
                      key={t}
                      className="suggestion-tag"
                      onClick={() => handleSelectTicker(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="welcome-features">
                <div className="feature-card">
                  <span className="feature-icon">📊</span>
                  <span>Interactive Charts</span>
                </div>
                <div className="feature-card">
                  <span className="feature-icon">🤖</span>
                  <span>AI Predictions</span>
                </div>
                <div className="feature-card">
                  <span className="feature-icon">📰</span>
                  <span>Sentiment Analysis</span>
                </div>
                <div className="feature-card">
                  <span className="feature-icon">📈</span>
                  <span>Multi-Stock Compare</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Error */}
            {error && (
              <div className="error-banner fade-in-up">
                <span>⚠️ {error}</span>
              </div>
            )}

            {/* Tabs */}
            <nav className="tab-nav">
              {TABS.map(tab => (
                <button
                  key={tab.id}
                  className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span className="tab-icon">{tab.icon}</span>
                  {tab.label}
                </button>
              ))}
            </nav>

            {/* Tab Content */}
            <div className="tab-content">
              {activeTab === 'overview' && (
                <div className="overview-layout fade-in-up">
                  <div className="overview-main">
                    {loadingStock ? (
                      <div className="glass-card"><div className="loading-container"><div className="spinner" /><span>Loading chart data...</span></div></div>
                    ) : (
                      <StockChart
                        data={stockData?.data}
                        meta={stockData?.meta}
                        period={period}
                        onPeriodChange={handlePeriodChange}
                        indicators={indicators}
                      />
                    )}
                    <IndicatorSelector active={activeIndicators} onToggle={handleToggleIndicator} />
                    <IndicatorCharts indicators={indicators} activeIndicators={activeIndicators} />
                  </div>
                  <div className="overview-sidebar">
                    <RecommendationBadge recommendation={recommendation} loading={loadingRec} />
                  </div>
                </div>
              )}

              {activeTab === 'predictions' && (
                <div className="predictions-layout fade-in-up">
                  <PredictionPanel predictions={predictions} loading={loadingPredictions} />
                </div>
              )}

              {activeTab === 'sentiment' && (
                <div className="sentiment-layout fade-in-up">
                  <SentimentPanel sentiment={sentiment} loading={loadingSentiment} />
                </div>
              )}

              {activeTab === 'compare' && (
                <div className="compare-layout fade-in-up">
                  <ComparisonView currentTicker={ticker} />
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {/* ─── Footer ─── */}
      <footer className="app-footer">
        <span>StockPulse AI Dashboard © 2026</span>
        <span className="footer-sep">•</span>
        <span>Data from Yahoo Finance</span>
        <span className="footer-sep">•</span>
        <span>Predictions are for educational purposes only</span>
      </footer>
    </div>
  );
}
