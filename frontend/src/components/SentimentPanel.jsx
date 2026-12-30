import { memo } from 'react';
import { FiMessageCircle, FiExternalLink, FiTrendingUp, FiTrendingDown, FiMinus } from 'react-icons/fi';
import LoadingLogo from './LoadingLogo';
import './SentimentPanel.css';

function timeAgo(isoDate) {
  if (!isoDate) return '';
  const t = new Date(isoDate).getTime();
  if (Number.isNaN(t)) return '';
  const now = Date.now();
  // Guard against publisher/server clock skew (timestamps in the future)
  if (t - now > 5 * 60000) {
    return new Date(t).toLocaleDateString('default', { month: 'short', day: 'numeric' });
  }
  const diff = Math.max(0, now - t);
  const mins = Math.floor(diff / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(t).toLocaleDateString('default', { month: 'short', day: 'numeric' });
}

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

function SentimentPanel({ sentiment, loading }) {
  if (loading) {
    return (
      <div className="sentiment-panel glass-card">
        <div className="loading-container sentiment-loading-box">
          <LoadingLogo
            label="Analyzing market sentiment…"
            sublabel="Fetching live headlines & scoring publisher tone"
          />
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
          {sentiment.news?.map((item, i) => {
            const headline = item.title?.trim() || 'Untitled story';
            const body = (
              <>
                {item.thumbnail && (
                  <img
                    src={item.thumbnail}
                    alt=""
                    className="news-thumb"
                    width={96}
                    height={68}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                )}
                <div className="news-item-body">
                  <div className="news-item-topline">
                    <SentimentIcon sentiment={item.sentiment} />
                    <span className={`news-sentiment-label ${item.label.toLowerCase()}`}>
                      {item.label}
                    </span>
                    <span className="news-sentiment-meter" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.round((item.sentiment ?? 0.5) * 100)}%`,
                          background: item.sentiment > 0.6 ? '#10b981' : item.sentiment < 0.4 ? '#f43f5e' : '#f59e0b',
                        }}
                      />
                    </span>
                  </div>
                  <h4 className="news-title">
                    {headline}
                    {item.url && <FiExternalLink size={11} />}
                  </h4>
                  {item.summary && (
                    <p className="news-summary">
                      {item.summary.length > 140 ? `${item.summary.slice(0, 140)}…` : item.summary}
                    </p>
                  )}
                  <div className="news-meta">
                    {item.source && <span className="news-source">{item.source}</span>}
                    {timeAgo(item.publishedAt) && (
                      <span className="news-time">· {timeAgo(item.publishedAt)}</span>
                    )}
                  </div>
                </div>
              </>
            );

            return item.url ? (
              <a
                key={`${item.title}-${i}`}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="news-item news-item-link"
                style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
              >
                {body}
              </a>
            ) : (
              <div
                key={`${item.title}-${i}`}
                className="news-item"
                style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
              >
                {body}
              </div>
            );
          })}
          {(!sentiment.news || sentiment.news.length === 0) && (
            <div className="news-empty">No recent news available</div>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(SentimentPanel);
