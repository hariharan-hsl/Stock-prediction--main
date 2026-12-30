import { FiThumbsUp, FiThumbsDown, FiMinusCircle, FiCheckCircle, FiAlertTriangle } from 'react-icons/fi';
import LoadingLogo from './LoadingLogo';
import './RecommendationBadge.css';

const REC_CONFIG = {
  BUY: {
    gradient: 'var(--gradient-buy)',
    icon: <FiThumbsUp size={20} />,
    bgClass: 'rec-buy',
    glow: 'var(--shadow-glow-green)',
  },
  SELL: {
    gradient: 'var(--gradient-sell)',
    icon: <FiThumbsDown size={20} />,
    bgClass: 'rec-sell',
    glow: 'var(--shadow-glow-red)',
  },
  HOLD: {
    gradient: 'var(--gradient-hold)',
    icon: <FiMinusCircle size={20} />,
    bgClass: 'rec-hold',
    glow: '0 0 20px rgba(245, 158, 11, 0.15)',
  },
};

export default function RecommendationBadge({ recommendation, loading }) {
  if (loading) {
    return (
      <div className="recommendation glass-card">
        <div className="loading-container recommendation-loading-box">
          <LoadingLogo size="sm" label="Analyzing signals…" />
        </div>
      </div>
    );
  }

  if (!recommendation) return null;

  const config = REC_CONFIG[recommendation.recommendation] || REC_CONFIG.HOLD;

  return (
    <div className="recommendation glass-card fade-in-up">
      <div className="rec-header">
        <h3>Recommendation</h3>
        <span className="rec-price mono">${recommendation.currentPrice}</span>
      </div>

      {/* Big Badge */}
      <div className={`rec-main-badge ${config.bgClass}`} style={{ boxShadow: config.glow }}>
        <div className="rec-icon">{config.icon}</div>
        <div className="rec-action">{recommendation.recommendation}</div>
        <div className="rec-confidence">
          {(recommendation.confidence * 100).toFixed(0)}% confidence
        </div>
      </div>

      {/* Score */}
      <div className="rec-score-bar">
        <div className="rec-score-labels">
          <span>Sell</span>
          <span>Hold</span>
          <span>Buy</span>
        </div>
        <div className="rec-score-track">
          <div
            className="rec-score-fill"
            style={{
              left: `${((recommendation.score + recommendation.maxScore) / (recommendation.maxScore * 2)) * 100}%`,
            }}
          />
        </div>
        <div className="rec-score-value mono">
          Score: {recommendation.score > 0 ? '+' : ''}{recommendation.score}/{recommendation.maxScore}
        </div>
      </div>

      {/* Rationale */}
      <div className="rec-rationale">
        <h4>Analysis Rationale</h4>
        <ul className="rec-rationale-list">
          {recommendation.rationale?.map((r, i) => {
            const isBull = r.toLowerCase().includes('bullish') || r.toLowerCase().includes('above') || r.toLowerCase().includes('bounce') || r.toLowerCase().includes('strong');
            const isBear = r.toLowerCase().includes('bearish') || r.toLowerCase().includes('below') || r.toLowerCase().includes('pullback') || r.toLowerCase().includes('weak');
            return (
              <li key={i} className={`rationale-item ${isBull ? 'bull' : isBear ? 'bear' : 'neutral'}`}>
                {isBull ? <FiCheckCircle size={13} /> : isBear ? <FiAlertTriangle size={13} /> : <FiMinusCircle size={13} />}
                <span>{r}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
