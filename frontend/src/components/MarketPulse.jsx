import { useEffect, useState } from 'react';
import { FiTrendingUp, FiTrendingDown, FiRadio } from 'react-icons/fi';
import { getMarketPulse } from '../services/api';
import './MarketPulse.css';

const FALLBACK_ITEMS = [
  { symbol: 'SPY', label: 'S&P 500 ETF', price: null, changePercent: null },
  { symbol: 'QQQ', label: 'Nasdaq 100 ETF', price: null, changePercent: null },
  { symbol: 'DIA', label: 'Dow Jones ETF', price: null, changePercent: null },
  { symbol: 'NVDA', label: 'NVIDIA', price: null, changePercent: null },
  { symbol: 'AAPL', label: 'Apple', price: null, changePercent: null },
  { symbol: 'MSFT', label: 'Microsoft', price: null, changePercent: null },
  { symbol: 'TSLA', label: 'Tesla', price: null, changePercent: null },
  { symbol: 'AMZN', label: 'Amazon', price: null, changePercent: null },
];

export default function MarketPulse({ onSelect }) {
  const [quotes, setQuotes] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [isDemo, setIsDemo] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer = null;

    const tick = async () => {
      let ok = false;
      try {
        const res = await getMarketPulse();
        if (!cancelled && res?.quotes?.length) {
          setQuotes(res.quotes);
          setUpdatedAt(res.updatedAt);
          setIsDemo(Boolean(res.demo));
          ok = true;
        }
      } catch {
        ok = false;
      }
      if (!cancelled && document.visibilityState === 'visible') {
        timer = setTimeout(tick, ok ? 45000 : 6000);
      }
    };

    const kickoff = setTimeout(tick, 0);
    const onVisibility = () => {
      if (timer) clearTimeout(timer);
      if (document.visibilityState === 'visible') {
        timer = setTimeout(tick, 0);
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

  const items = quotes.length ? quotes : FALLBACK_ITEMS;
  const topCards = items.slice(0, 4);

  return (
    <section className="market-pulse fade-in-up" aria-label="Live market pulse">
      <div className="pulse-tape" aria-hidden="true">
        <div className="pulse-tape-track">
          {[...items, ...items].map((q, idx) => {
            const up = (q.changePercent ?? 0) >= 0;
            return (
              <span key={`${q.symbol}-${idx}`} className="tape-item">
                <strong className="mono">{q.symbol}</strong>
                <span className="mono">{q.price != null ? `$${Number(q.price).toFixed(2)}` : '—'}</span>
                {q.changePercent != null && (
                  <span className={`tape-change mono ${up ? 'up' : 'down'}`}>
                    {up ? '+' : ''}{Number(q.changePercent).toFixed(2)}%
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>

      <div className="pulse-header">
        <div className="pulse-live-badge">
          <span className="live-dot" />
          <FiRadio size={13} />
          <span>{isDemo ? 'Market Snapshot (Demo Feed)' : 'Live Market Pulse'}</span>
        </div>
        {updatedAt && (
          <span className="pulse-updated">
            Updated {new Date(updatedAt).toLocaleTimeString()} · Auto-refreshes every 45s
          </span>
        )}
      </div>

      <div className="pulse-grid">
        {topCards.map((q, i) => {
          const up = (q.changePercent ?? 0) >= 0;
          return (
            <button
              key={q.symbol}
              className="pulse-card"
              style={{ animationDelay: `${i * 70}ms` }}
              onClick={() => onSelect(q.symbol)}
              type="button"
            >
              <div className="pulse-card-top">
                <span className="pulse-symbol mono">{q.symbol}</span>
                {q.changePercent != null && (
                  <span className={`pulse-pill ${up ? 'up' : 'down'}`}>
                    {up ? <FiTrendingUp size={12} /> : <FiTrendingDown size={12} />}
                    {up ? '+' : ''}{Number(q.changePercent).toFixed(2)}%
                  </span>
                )}
              </div>
              <div className="pulse-name">{q.label}</div>
              <div className="pulse-price mono">
                {q.price != null ? `$${Number(q.price).toFixed(2)}` : 'Loading…'}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
