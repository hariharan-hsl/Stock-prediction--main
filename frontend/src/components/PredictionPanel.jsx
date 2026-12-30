import { memo, useMemo } from 'react';
import {
  AreaChart, Area, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ComposedChart
} from 'recharts';
import { FiCpu, FiZap } from 'react-icons/fi';
import LoadingLogo from './LoadingLogo';
import './PredictionPanel.css';

function PredTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{d?.date}</div>
      <div className="chart-tooltip-grid">
        {d?.bilstm != null && (
          <>
            <span className="chart-tooltip-label">BiLSTM</span>
            <span className="chart-tooltip-value mono">${d.bilstm?.toFixed(2)}</span>
          </>
        )}
        {d?.bigru != null && (
          <>
            <span className="chart-tooltip-label">BiGRU</span>
            <span className="chart-tooltip-value mono">${d.bigru?.toFixed(2)}</span>
          </>
        )}
      </div>
    </div>
  );
}

function PredictionPanel({ predictions, loading }) {
  const chartData = useMemo(() => {
    if (!predictions) return [];
    return predictions.dates.map((date, i) => ({
      date,
      bilstm: predictions.bilstm.predicted[i],
      bilstmUpper: predictions.bilstm.upper[i],
      bilstmLower: predictions.bilstm.lower[i],
      bilstmBand: [predictions.bilstm.lower[i], predictions.bilstm.upper[i]],
      bigru: predictions.bigru.predicted[i],
      bigruUpper: predictions.bigru.upper[i],
      bigruLower: predictions.bigru.lower[i],
      bigruBand: [predictions.bigru.lower[i], predictions.bigru.upper[i]],
    }));
  }, [predictions]);

  const yDomain = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const d of chartData) {
      for (const k of ['bilstmLower', 'bilstmUpper', 'bigruLower', 'bigruUpper', 'bilstm', 'bigru']) {
        const v = d[k];
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return ['auto', 'auto'];
    const pad = Math.max((max - min) * 0.12, max * 0.015);
    return [Math.floor(min - pad), Math.ceil(max + pad)];
  }, [chartData]);

  if (loading) {
    return (
      <div className="prediction-panel glass-card">
        <div className="loading-container prediction-loading-box">
          <LoadingLogo
            label="Running prediction models…"
            sublabel="Computing 30-day BiLSTM & BiGRU forecasts with confidence bands"
          />
        </div>
      </div>
    );
  }

  if (!predictions) return null;

  const { bilstm, bigru } = predictions;

  return (
    <div className="prediction-panel glass-card fade-in-up">
      <div className="prediction-header">
        <h3><FiCpu size={16} /> Price Predictions</h3>
        <span className="prediction-horizon">{predictions.dates?.length}-day forecast</span>
      </div>

      {/* Model cards */}
      <div className="model-cards">
        <div className="model-card bilstm">
          <div className="model-badge">
            <FiCpu size={14} />
            <span>BiLSTM</span>
          </div>
          <div className="model-metrics">
            <div className="model-metric">
              <span className="model-metric-label">Confidence</span>
              <span className="model-metric-value mono">{(bilstm.confidence * 100).toFixed(0)}%</span>
            </div>
            <div className="model-metric">
              <span className="model-metric-label">RMSE</span>
              <span className="model-metric-value mono">${bilstm.rmse}</span>
            </div>
            <div className="model-metric">
              <span className="model-metric-label">Target</span>
              <span className="model-metric-value mono up">
                ${bilstm.predicted[bilstm.predicted.length - 1]}
              </span>
            </div>
          </div>
          <div className="confidence-bar">
            <div className="confidence-fill bilstm-fill" style={{ width: `${bilstm.confidence * 100}%` }} />
          </div>
        </div>

        <div className="model-card bigru">
          <div className="model-badge">
            <FiZap size={14} />
            <span>BiGRU</span>
          </div>
          <div className="model-metrics">
            <div className="model-metric">
              <span className="model-metric-label">Confidence</span>
              <span className="model-metric-value mono">{(bigru.confidence * 100).toFixed(0)}%</span>
            </div>
            <div className="model-metric">
              <span className="model-metric-label">RMSE</span>
              <span className="model-metric-value mono">${bigru.rmse}</span>
            </div>
            <div className="model-metric">
              <span className="model-metric-label">Target</span>
              <span className="model-metric-value mono up">
                ${bigru.predicted[bigru.predicted.length - 1]}
              </span>
            </div>
          </div>
          <div className="confidence-bar">
            <div className="confidence-fill bigru-fill" style={{ width: `${bigru.confidence * 100}%` }} />
          </div>
        </div>
      </div>

      {/* Prediction Chart */}
      <div className="prediction-chart">
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="bilstmGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.15} />
                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="bigruGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.15} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis
              dataKey="date"
              tick={{ fill: '#64748b', fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: 'rgba(255,255,255,0.06)' }}
              tickFormatter={(v) => new Date(v).toLocaleDateString('default', { month: 'short', day: 'numeric' })}
              minTickGap={40}
            />
            <YAxis
              domain={yDomain}
              allowDataOverflow
              tick={{ fill: '#64748b', fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => `$${v.toFixed(0)}`}
              width={55}
            />
            <Tooltip content={<PredTooltip />} />

            {/* BiLSTM confidence band */}
            <Area isAnimationActive={false} dataKey="bilstmBand" stroke="none" fill="url(#bilstmGrad)" />
            <Line isAnimationActive={false} dataKey="bilstmUpper" stroke="#6366f1" strokeWidth={1} dot={false} strokeDasharray="3 3" opacity={0.4} />
            <Line isAnimationActive={false} dataKey="bilstmLower" stroke="#6366f1" strokeWidth={1} dot={false} strokeDasharray="3 3" opacity={0.4} />

            {/* BiGRU confidence band */}
            <Area isAnimationActive={false} dataKey="bigruBand" stroke="none" fill="url(#bigruGrad)" />
            <Line isAnimationActive={false} dataKey="bigruUpper" stroke="#10b981" strokeWidth={1} dot={false} strokeDasharray="3 3" opacity={0.4} />
            <Line isAnimationActive={false} dataKey="bigruLower" stroke="#10b981" strokeWidth={1} dot={false} strokeDasharray="3 3" opacity={0.4} />

            {/* Prediction lines */}
            <Line isAnimationActive={false} dataKey="bilstm" stroke="#6366f1" strokeWidth={2} dot={false} name="BiLSTM" />
            <Line isAnimationActive={false} dataKey="bigru" stroke="#10b981" strokeWidth={2} dot={false} name="BiGRU" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="prediction-legend">
        <div className="legend-item">
          <span className="legend-line" style={{ background: '#6366f1' }} />
          <span>BiLSTM Prediction</span>
        </div>
        <div className="legend-item">
          <span className="legend-line" style={{ background: '#10b981' }} />
          <span>BiGRU Prediction</span>
        </div>
        <div className="legend-item">
          <span className="legend-dash" style={{ borderColor: '#6366f1' }} />
          <span>Confidence Interval</span>
        </div>
      </div>
    </div>
  );
}

export default memo(PredictionPanel);
