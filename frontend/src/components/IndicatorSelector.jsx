import './IndicatorSelector.css';

const INDICATORS = [
  { id: 'sma', label: 'SMA', color: '#f59e0b', desc: 'Simple Moving Average (20, 50)' },
  { id: 'ema', label: 'EMA', color: '#ec4899', desc: 'Exponential Moving Average (12, 26)' },
  { id: 'rsi', label: 'RSI', color: '#f59e0b', desc: 'Relative Strength Index (14)' },
  { id: 'macd', label: 'MACD', color: '#6366f1', desc: 'Moving Avg Convergence Divergence' },
  { id: 'bollinger', label: 'Bollinger', color: '#8b5cf6', desc: 'Bollinger Bands (20, 2σ)' },
];

export default function IndicatorSelector({ active, onToggle }) {
  return (
    <div className="indicator-selector glass-card">
      <h3 className="indicator-selector-title">Technical Indicators</h3>
      <div className="indicator-chips">
        {INDICATORS.map(ind => {
          const isActive = active.includes(ind.id);
          return (
            <button
              key={ind.id}
              className={`indicator-chip ${isActive ? 'active' : ''}`}
              onClick={() => onToggle(ind.id)}
              style={isActive ? { borderColor: ind.color, boxShadow: `0 0 10px ${ind.color}25` } : {}}
              title={ind.desc}
            >
              <span
                className="indicator-dot"
                style={{ background: isActive ? ind.color : 'var(--text-muted)' }}
              />
              {ind.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
