import React, { useState, useEffect, useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { FiPlus, FiX, FiBarChart, FiPercent } from 'react-icons/fi';
import { compareStocks } from '../services/api';
import LoadingLogo from './LoadingLogo';
import './ComparisonView.css';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#06b6d4'];

const PERIODS = [
  { label: '1M', value: '1mo' },
  { label: '3M', value: '3mo' },
  { label: '6M', value: '6mo' },
  { label: '1Y', value: '1y' },
  { label: '2Y', value: '2y' },
];

function CompTooltip({ active, payload, label, mode }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{label}</div>
      <div className="chart-tooltip-grid">
        {payload.map((p, i) => (
          <React.Fragment key={i}>
            <span className="chart-tooltip-label" style={{ color: p.color }}>{p.name}</span>
            <span className="chart-tooltip-value mono">
              {typeof p.value === 'number'
                ? (mode === 'normalized' ? `${p.value >= 0 ? '+' : ''}${p.value.toFixed(2)}%` : `$${p.value.toFixed(2)}`)
                : '—'}
            </span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

export default function ComparisonView({ currentTicker }) {
  const [tickers, setTickers] = useState(() =>
    [...new Set([currentTicker, 'MSFT', 'NVDA'].filter(Boolean))].slice(0, 3)
  );
  const [tickerInput, setTickerInput] = useState('');
  const [period, setPeriod] = useState('1y');
  const [mode, setMode] = useState('normalized'); // normalized | absolute
  const [result, setResult] = useState({ key: '', data: null });

  const canCompare = tickers.length >= 2;
  const reqKey = `${tickers.join(',')}|${period}`;

  // Fetch comparison data asynchronously without synchronous setState cascades
  useEffect(() => {
    if (!canCompare) return undefined;
    let cancelled = false;
    compareStocks(tickers, period)
      .then((res) => {
        if (!cancelled) setResult({ key: reqKey, data: res });
      })
      .catch(() => {
        // Keep any previously loaded comparison visible on transient network errors
      });
    return () => {
      cancelled = true;
    };
  }, [canCompare, reqKey, tickers, period]);

  const loading = canCompare && result.key !== reqKey;
  const data = canCompare ? result.data : null;

  const chartData = useMemo(() => {
    if (!data?.stocks?.length) return [];
    // Merge all stocks' normalized prices by date
    const dateMap = {};
    data.stocks.forEach(stock => {
      const priceKey = mode === 'normalized' ? 'normalizedPrices' : 'prices';
      const valueKey = mode === 'normalized' ? 'value' : 'close';
      stock[priceKey]?.forEach(p => {
        if (!dateMap[p.date]) dateMap[p.date] = { date: p.date };
        dateMap[p.date][stock.ticker] = p[valueKey];
      });
    });
    return Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date));
  }, [data, mode]);

  const addTicker = () => {
    const t = tickerInput.trim().toUpperCase();
    if (t && !tickers.includes(t) && tickers.length < 5) {
      setTickers([...tickers, t]);
      setTickerInput('');
    }
  };

  const removeTicker = (t) => {
    setTickers(tickers.filter(x => x !== t));
  };

  return (
    <div className="comparison-view glass-card fade-in-up">
      <div className="comp-header">
        <h3><FiBarChart size={16} /> Multi-Stock Comparison</h3>
        <span className="comp-limit">Up to 5 tickers</span>
      </div>

      {/* Ticker Input */}
      <div className="comp-input-row">
        <div className="comp-ticker-input-wrapper">
          <input
            className="input comp-input"
            type="text"
            placeholder="Add ticker (e.g. GOOG)..."
            value={tickerInput}
            onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === 'Enter' && addTicker()}
            maxLength={10}
          />
          <button
            className="btn btn-primary btn-sm"
            onClick={addTicker}
            disabled={tickers.length >= 5 || !tickerInput.trim()}
          >
            <FiPlus size={14} /> Add
          </button>
        </div>
        <div className="comp-controls">
          <div className="comp-mode-toggle">
            <button
              className={`btn btn-sm ${mode === 'normalized' ? 'active' : ''}`}
              onClick={() => setMode('normalized')}
            >
              <FiPercent size={12} /> Normalized
            </button>
            <button
              className={`btn btn-sm ${mode === 'absolute' ? 'active' : ''}`}
              onClick={() => setMode('absolute')}
            >
              $ Absolute
            </button>
          </div>
          <div className="period-toggle">
            {PERIODS.map(p => (
              <button
                key={p.value}
                className={`btn btn-sm ${period === p.value ? 'active' : ''}`}
                onClick={() => setPeriod(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Ticker Tags */}
      <div className="comp-tickers">
        {tickers.map((t, i) => (
          <div
            key={t}
            className="comp-tag"
            style={{ borderColor: COLORS[i], color: COLORS[i] }}
          >
            <span className="comp-tag-dot" style={{ background: COLORS[i] }} />
            <span className="mono">{t}</span>
            <button className="comp-tag-remove" onClick={() => removeTicker(t)}>
              <FiX size={12} />
            </button>
          </div>
        ))}
        {tickers.length < 2 && (
          <span className="comp-hint">Add at least 2 tickers to compare</span>
        )}
      </div>

      {/* Chart — keep previous data visible during refreshes for a smooth experience */}
      {loading && chartData.length === 0 && (
        <div className="loading-container comp-loading-box">
          <LoadingLogo
            label="Loading comparison data…"
            sublabel={`Fetching live history for ${tickers.join(', ')}`}
          />
        </div>
      )}

      {loading && chartData.length > 0 && (
        <div className="comp-syncing-bar">
          <LoadingLogo size="sm" label="Updating comparison…" />
        </div>
      )}

      {chartData.length > 0 && (
        <>
          <div className="comp-chart" style={{ opacity: loading ? 0.55 : 1, transition: 'opacity 0.3s ease' }}>
            <ResponsiveContainer width="100%" height={350}>
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
                  tickFormatter={(v) => new Date(v).toLocaleDateString('default', { month: 'short', day: 'numeric' })}
                  minTickGap={50}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fill: '#64748b', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => mode === 'normalized' ? `${v.toFixed(0)}%` : `$${v.toFixed(0)}`}
                  width={58}
                />
                <Tooltip content={<CompTooltip mode={mode} />} />
                {tickers.map((t, i) => (
                  <Line isAnimationActive={false} key={t}
                    dataKey={t}
                    stroke={COLORS[i]}
                    strokeWidth={2}
                    dot={false}
                    name={t}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Stats Table */}
          {data?.stocks && (
            <div className="comp-table-wrapper">
              <table className="comp-table">
                <thead>
                  <tr>
                    <th>Ticker</th>
                    <th>Price</th>
                    <th>Change</th>
                    <th>High</th>
                    <th>Low</th>
                    <th>Volume</th>
                    <th>Sector</th>
                  </tr>
                </thead>
                <tbody>
                  {data.stocks.map((s, i) => (
                    <tr key={s.ticker}>
                      <td>
                        <span className="comp-table-ticker" style={{ color: COLORS[i] }}>
                          <span className="comp-tag-dot" style={{ background: COLORS[i] }} />
                          {s.ticker}
                        </span>
                      </td>
                      <td className="mono">${Number(s.currentPrice || 0).toFixed(2)}</td>
                      <td className={`mono ${s.change >= 0 ? 'up-text' : 'down-text'}`}>
                        {s.change >= 0 ? '+' : ''}{Number(s.change || 0).toFixed(2)}%
                      </td>
                      <td className="mono">${Number(s.high || 0).toFixed(2)}</td>
                      <td className="mono">${Number(s.low || 0).toFixed(2)}</td>
                      <td className="mono">{((s.volume || 0) / 1e6).toFixed(2)}M</td>
                      <td>{s.sector || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
