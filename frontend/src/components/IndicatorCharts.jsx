import { memo, useMemo } from 'react';
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine
} from 'recharts';
import './IndicatorCharts.css';

function RSIMACDTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{d?.date}</div>
      <div className="chart-tooltip-grid">
        {d?.rsi != null && (
          <>
            <span className="chart-tooltip-label">RSI</span>
            <span className="chart-tooltip-value mono">{d.rsi?.toFixed(2)}</span>
          </>
        )}
        {d?.macd != null && (
          <>
            <span className="chart-tooltip-label">MACD</span>
            <span className="chart-tooltip-value mono">{d.macd?.toFixed(2)}</span>
          </>
        )}
        {d?.macdSignal != null && (
          <>
            <span className="chart-tooltip-label">Signal</span>
            <span className="chart-tooltip-value mono">{d.macdSignal?.toFixed(2)}</span>
          </>
        )}
        {d?.histogram != null && (
          <>
            <span className="chart-tooltip-label">Histogram</span>
            <span className={`chart-tooltip-value mono ${d.histogram >= 0 ? 'up' : 'down'}`}>
              {d.histogram?.toFixed(2)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function IndicatorCharts({ indicators, activeIndicators }) {
  const showRSI = activeIndicators.includes('rsi') && indicators?.rsi;
  const showMACD = activeIndicators.includes('macd') && indicators?.macd;

  const rsiData = useMemo(() => {
    if (!showRSI) return [];
    return indicators.dates.map((date, i) => ({
      date,
      rsi: indicators.rsi[i],
    }));
  }, [indicators, showRSI]);

  const macdData = useMemo(() => {
    if (!showMACD) return [];
    return indicators.dates.map((date, i) => ({
      date,
      macd: indicators.macd[i],
      macdSignal: indicators.macdSignal[i],
      histogram: indicators.macdHistogram[i],
    }));
  }, [indicators, showMACD]);

  if (!showRSI && !showMACD) return null;

  return (
    <div className="indicator-charts">
      {showRSI && (
        <div className="indicator-chart-card glass-card">
          <div className="indicator-chart-header">
            <h3>RSI (14)</h3>
            <div className="rsi-zones">
              <span className="rsi-zone overbought">Overbought &gt;70</span>
              <span className="rsi-zone oversold">Oversold &lt;30</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <ComposedChart data={rsiData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis
                dataKey="date"
                tick={{ fill: '#64748b', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
                tickFormatter={(v) => new Date(v).toLocaleDateString('default', { month: 'short', day: 'numeric' })}
                minTickGap={60}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: '#64748b', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                ticks={[0, 30, 50, 70, 100]}
                width={35}
              />
              <Tooltip content={<RSIMACDTooltip />} />
              <ReferenceLine y={70} stroke="#f43f5e" strokeDasharray="4 4" strokeOpacity={0.5} />
              <ReferenceLine y={30} stroke="#10b981" strokeDasharray="4 4" strokeOpacity={0.5} />
              <ReferenceLine y={50} stroke="#64748b" strokeDasharray="2 4" strokeOpacity={0.3} />
              <Line isAnimationActive={false} dataKey="rsi" stroke="#f59e0b" strokeWidth={1.5} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {showMACD && (
        <div className="indicator-chart-card glass-card">
          <div className="indicator-chart-header">
            <h3>MACD (12, 26, 9)</h3>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <ComposedChart data={macdData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis
                dataKey="date"
                tick={{ fill: '#64748b', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
                tickFormatter={(v) => new Date(v).toLocaleDateString('default', { month: 'short', day: 'numeric' })}
                minTickGap={60}
              />
              <YAxis
                tick={{ fill: '#64748b', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={45}
              />
              <Tooltip content={<RSIMACDTooltip />} />
              <ReferenceLine y={0} stroke="#64748b" strokeDasharray="2 4" strokeOpacity={0.4} />
              <Bar isAnimationActive={false} dataKey="histogram"
                barSize={3}
                fill="#6366f1"
                shape={({ x, y, width, height, payload }) => {
                  const isPos = payload.histogram >= 0;
                  return (
                    <rect
                      x={x} y={y}
                      width={Math.max(width, 2)} height={Math.abs(height)}
                      fill={isPos ? '#10b981' : '#f43f5e'}
                      fillOpacity={0.4}
                      rx={1}
                    />
                  );
                }}
              />
              <Line isAnimationActive={false} dataKey="macd" stroke="#6366f1" strokeWidth={1.5} dot={false} />
              <Line isAnimationActive={false} dataKey="macdSignal" stroke="#f59e0b" strokeWidth={1.5} dot={false} strokeDasharray="4 3" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export default memo(IndicatorCharts);
