import { memo, useState, useMemo } from 'react';
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Area, ReferenceLine
} from 'recharts';
import { FiBarChart2, FiTrendingUp } from 'react-icons/fi';
import StockLogo from './StockLogo';
import './StockChart.css';

const PERIODS = [
  { label: '1M', value: '1mo' },
  { label: '3M', value: '3mo' },
  { label: '6M', value: '6mo' },
  { label: '1Y', value: '1y' },
  { label: '2Y', value: '2y' },
  { label: '5Y', value: '5y' },
];

const CHART_TYPES = [
  { label: 'Candlestick', value: 'candle', icon: <FiBarChart2 /> },
  { label: 'Line', value: 'line', icon: <FiTrendingUp /> },
];

function CustomCandlestick({ x, y, width, height, payload }) {
  if (!payload) return null;
  const { open, close, high, low } = payload;
  const isUp = close >= open;
  const color = isUp ? '#10b981' : '#f43f5e';
  const bodyTop = isUp ? close : open;

  const yScale = (val) => {
    const chartHeight = 300;
    const priceRange = high - low || 1;
    return ((high - val) / priceRange) * chartHeight;
  };

  const bw = Math.max(width * 0.6, 4);
  const bx = x + (width - bw) / 2;

  return (
    <g>
      <line
        x1={x + width / 2} y1={y + yScale(high) - yScale(bodyTop)}
        x2={x + width / 2} y2={y + height}
        stroke={color} strokeWidth={1}
      />
      <rect
        x={bx} y={y}
        width={bw} height={Math.max(height, 1)}
        fill={isUp ? 'transparent' : color}
        stroke={color} strokeWidth={1.5}
        rx={1}
      />
    </g>
  );
}

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  const isUp = d.close >= d.open;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{d.date}</div>
      <div className="chart-tooltip-grid">
        <span className="chart-tooltip-label">Open</span>
        <span className="chart-tooltip-value mono">${d.open?.toFixed(2)}</span>
        <span className="chart-tooltip-label">High</span>
        <span className="chart-tooltip-value mono">${d.high?.toFixed(2)}</span>
        <span className="chart-tooltip-label">Low</span>
        <span className="chart-tooltip-value mono">${d.low?.toFixed(2)}</span>
        <span className="chart-tooltip-label">Close</span>
        <span className={`chart-tooltip-value mono ${isUp ? 'up' : 'down'}`}>
          ${d.close?.toFixed(2)}
        </span>
        <span className="chart-tooltip-label">Volume</span>
        <span className="chart-tooltip-value mono">{(d.volume / 1e6).toFixed(2)}M</span>
      </div>
    </div>
  );
}

function StockChart({ data, meta, period, onPeriodChange, indicators, demo = false }) {
  const [chartType, setChartType] = useState('candle');

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.map((d, i) => ({
      ...d,
      candleHigh: Math.max(d.open, d.close),
      candleLow: Math.min(d.open, d.close),
      color: d.close >= d.open ? '#10b981' : '#f43f5e',
      sma20: indicators?.sma20?.[i],
      sma50: indicators?.sma50?.[i],
      ema12: indicators?.ema12?.[i],
      ema26: indicators?.ema26?.[i],
      bollingerUpper: indicators?.bollingerUpper?.[i],
      bollingerMiddle: indicators?.bollingerMiddle?.[i],
      bollingerLower: indicators?.bollingerLower?.[i],
    }));
  }, [data, indicators]);

  const priceChange = meta ? (meta.currentPrice - meta.previousClose) : null;
  const pctChange = meta?.previousClose ? ((priceChange / meta.previousClose) * 100) : null;
  const isUp = priceChange >= 0;

  return (
    <div className="stock-chart glass-card">
      {/* Header */}
      <div className="chart-header">
        <div className="chart-title-section">
          <div className="chart-title-brand">
            <StockLogo symbol={meta?.symbol || ''} name={meta?.name} size={44} />
            <div>
              <h2 className="chart-title">
                {meta?.name || meta?.symbol || '—'}
              </h2>
              <div className="chart-symbol-row">
                <span className="chart-symbol-tag mono">{meta?.symbol}</span>
                {demo && <span className="demo-pill">Demo Data</span>}
              </div>
            </div>
          </div>
          {meta?.currentPrice && (
            <div className="chart-price-row">
              <span className="chart-price mono">${meta.currentPrice?.toFixed(2)}</span>
              {priceChange !== null && (
                <span className={`chart-change ${isUp ? 'up' : 'down'}`}>
                  {isUp ? '+' : ''}{priceChange?.toFixed(2)} ({isUp ? '+' : ''}{pctChange?.toFixed(2)}%)
                </span>
              )}
            </div>
          )}
        </div>
        <div className="chart-controls">
          <div className="chart-type-toggle">
            {CHART_TYPES.map(ct => (
              <button
                key={ct.value}
                className={`btn btn-sm ${chartType === ct.value ? 'active' : ''}`}
                onClick={() => setChartType(ct.value)}
              >
                {ct.icon} {ct.label}
              </button>
            ))}
          </div>
          <div className="period-toggle">
            {PERIODS.map(p => (
              <button
                key={p.value}
                className={`btn btn-sm ${period === p.value ? 'active' : ''}`}
                onClick={() => onPeriodChange(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="chart-body">
        <ResponsiveContainer width="100%" height={420}>
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="volumeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="bollingerFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.08} />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis
              dataKey="date"
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
              tickFormatter={(v) => {
                const d = new Date(v);
                return `${d.toLocaleString('default', { month: 'short' })} ${d.getDate()}`;
              }}
              minTickGap={50}
            />
            <YAxis
              yAxisId="price"
              domain={['auto', 'auto']}
              tick={{ fill: '#64748b', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `$${v.toFixed(0)}`}
              width={65}
            />
            <YAxis
              yAxisId="volume"
              orientation="right"
              domain={['auto', 'auto']}
              tick={false}
              axisLine={false}
              width={0}
            />
            <Tooltip content={<CustomTooltip />} />

            {/* Volume bars */}
            <Bar isAnimationActive={false}  yAxisId="volume"
              dataKey="volume"
              fill="url(#volumeGrad)"
              barSize={3}
              opacity={0.5}
            />

            {/* Bollinger Bands */}
            {indicators?.bollingerUpper && (
              <>
                <Area isAnimationActive={false} yAxisId="price"
                  dataKey="bollingerUpper"
                  stroke="none"
                  fill="url(#bollingerFill)"
                  fillOpacity={1}
                  dot={false}
                  activeDot={false}
                />
                <Line yAxisId="price" dataKey="bollingerUpper" stroke="#8b5cf6" strokeWidth={1} dot={false} strokeDasharray="4 2" opacity={0.5} />
                <Line yAxisId="price" dataKey="bollingerMiddle" stroke="#8b5cf6" strokeWidth={1} dot={false} opacity={0.3} />
                <Line yAxisId="price" dataKey="bollingerLower" stroke="#8b5cf6" strokeWidth={1} dot={false} strokeDasharray="4 2" opacity={0.5} />
              </>
            )}

            {/* SMA lines */}
            {indicators?.sma20 && (
              <Line yAxisId="price" dataKey="sma20" stroke="#f59e0b" strokeWidth={1.5} dot={false} name="SMA 20" />
            )}
            {indicators?.sma50 && (
              <Line yAxisId="price" dataKey="sma50" stroke="#06b6d4" strokeWidth={1.5} dot={false} name="SMA 50" />
            )}

            {/* EMA lines */}
            {indicators?.ema12 && (
              <Line isAnimationActive={false} yAxisId="price" dataKey="ema12" stroke="#ec4899" strokeWidth={1.5} dot={false} name="EMA 12" strokeDasharray="6 3" />
            )}
            {indicators?.ema26 && (
              <Line isAnimationActive={false} yAxisId="price" dataKey="ema26" stroke="#14b8a6" strokeWidth={1.5} dot={false} name="EMA 26" strokeDasharray="6 3" />
            )}

            {/* Price line / candle rendering */}
            {chartType === 'line' ? (
              <Line isAnimationActive={false} yAxisId="price"
                dataKey="close"
                stroke="#6366f1"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: '#6366f1', stroke: '#fff', strokeWidth: 2 }}
              />
            ) : (
              <>
                <Bar isAnimationActive={false} yAxisId="price"
                  dataKey={(entry) => Math.abs(entry.close - entry.open) || 0.01}
                  barSize={6}
                  shape={({ x, y, width, height, payload }) => {
                    const isUp = payload.close >= payload.open;
                    const color = isUp ? '#10b981' : '#f43f5e';
                    return (
                      <rect
                        x={x} y={y} width={Math.max(width, 3)} height={Math.max(height, 1)}
                        fill={isUp ? color : color}
                        fillOpacity={isUp ? 0.3 : 0.8}
                        stroke={color}
                        strokeWidth={1}
                        rx={1}
                      />
                    );
                  }}
                />
                <Line isAnimationActive={false} yAxisId="price" dataKey="close" stroke="transparent" dot={false} activeDot={{ r: 4, fill: '#6366f1', stroke: '#fff', strokeWidth: 2 }} />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Meta Info */}
      {meta && (
        <div className="chart-meta-row">
          <div className="meta-item">
            <span className="meta-label">{meta.marketCap ? 'Market Cap' : 'Day High'}</span>
            <span className="meta-value mono">
              {meta.marketCap
                ? `$${(meta.marketCap / 1e9).toFixed(2)}B`
                : meta.dayHigh ? `$${meta.dayHigh.toFixed(2)}` : '—'}
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Volume</span>
            <span className="meta-value mono">
              {meta.volume ? `${(meta.volume / 1e6).toFixed(2)}M` : '—'}
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">{meta.pe ? 'P/E' : 'Day Low'}</span>
            <span className="meta-value mono">
              {meta.pe
                ? meta.pe.toFixed(2)
                : meta.dayLow ? `$${meta.dayLow.toFixed(2)}` : '—'}
            </span>
          </div>
          <div className="meta-item">
            <span className="meta-label">52W High</span>
            <span className="meta-value mono">${meta.fiftyTwoWeekHigh?.toFixed(2) || '—'}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">52W Low</span>
            <span className="meta-value mono">${meta.fiftyTwoWeekLow?.toFixed(2) || '—'}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Sector</span>
            <span className="meta-value">{meta.sector || '—'}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(StockChart);
