import { useMemo } from 'react';
import { FiMessageCircle, FiExternalLink, FiTrendingUp, FiTrendingDown, FiMinus } from 'react-icons/fi';
import './SentimentPanel.css';

function SentimentGauge({ value, label }) {
  // value is 0..1
  const angle = -90 + (value * 180); // -90 = bearish, 0 = neutral, 90 = bullish
  const color = value > 0.6 ? '#10b981' : value < 0.4 ? '#f43f5e' : '#f59e0b';

  return (
    <div className="sentiment-gauge">
      <svg viewBox="0 0 200 120" className="gauge-svg">
        {/* Background arc */}
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Colored segments */}
        <path
          d="M 20 100 A 80 80 0 0 1 66 34"
          fill="none"
          stroke="rgba(244, 63, 94, 0.3)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 66 34 A 80 80 0 0 1 134 34"
          fill="none"
          stroke="rgba(245, 158, 11, 0.3)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 134 34 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="rgba(16, 185, 129, 0.3)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Needle */}
        <line
          x1="100" y1="100"
          x2={100 + 60 * Math.cos((angle - 90) * Math.PI / 180)}
          y2={100 + 60 * Math.sin((angle - 90) * Math.PI / 180)}
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="100" cy="100" r="6" fill={color} />
        {/* Labels */}
        <text x="20" y="118" fill="#f43f5e" fontSize="10" fontWeight="600">Bearish</text>
        <text x="82" y="22" fill="#f59e0b" fontSize="10" fontWeight="600">Neutral</text>
        <text x="148" y="118" fill="#10b981" fontSize="10" fontWeight="600">Bullish</text>
      </svg>
      <div className="gauge-value" style={{ color }}>
        {(value * 100).toFixed(0)}%
      </div>
      <div className="gauge-label">{label}</div>
    </div>
  );
}

function SentimentIcon({ sentiment }) {
  if (sentiment > 0.6) return <FiTrendingUp className="sentiment-icon positive" />;
  if (sentiment < 0.4) return <FiTrendingDown className="sentiment-icon negative" />;
  return <FiMinus className="sentiment-icon neutral" />;
}

export default function SentimentPanel({ sentiment, loading }) {
  if (loading) {
    return (
      <div className="sentiment-panel glass-card">
        <div className="loading-container">
          <div className="spinner" />
          <span>Analyzing sentiment...</span>
        </div>
      </div>
    );
  }

  if (!sentiment) return null;

  return (
    <div className="sentiment-panel glass-card fade-in-up">
      <div className="sentiment-header">
        <h3><FiMessageCircle size={16} /> Sentiment Analysis</h3>
        <span className={`sentiment-badge ${sentiment.sentimentLabel.toLowerCase()}`}>
          {sentiment.sentimentLabel}
        </span>
      </div>

      <SentimentGauge value={sentiment.overallSentiment} label="Overall Market Sentiment" />

      {/* News Feed */}
      <div className="news-feed">
        <div className="news-feed-header">
          <span>Recent News ({sentiment.newsCount})</span>
        </div>
        <div className="news-list">
          {sentiment.news?.map((item, i) => (
            <div key={i} className="news-item">
              <div className="news-item-header">
                <SentimentIcon sentiment={item.sentiment} />
                <div className="news-item-content">
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="news-title">
                    {item.title}
                    <FiExternalLink size={11} />
                  </a>
                  {item.summary && (
                    <p className="news-summary">{item.summary.slice(0, 120)}...</p>
                  )}
                  <div className="news-meta">
                    <span className="news-source">{item.source}</span>
                    <span className={`news-sentiment-label ${item.label.toLowerCase()}`}>
                      {item.label}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {(!sentiment.news || sentiment.news.length === 0) && (
            <div className="news-empty">No recent news available</div>
          )}
        </div>
      </div>
    </div>
  );
}
