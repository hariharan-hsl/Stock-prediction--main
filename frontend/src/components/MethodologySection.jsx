import { FiBookOpen, FiActivity, FiCpu, FiAlertTriangle } from 'react-icons/fi';
import LazyImage from './LazyImage';
import './MethodologySection.css';

export default function MethodologySection({ meta, ticker }) {
  return (
    <section className="methodology glass-card" aria-label="How to interpret this analysis">
      <div className="methodology-banner">
        <LazyImage
          src="https://images.unsplash.com/photo-1535320903710-d993d3d77d29?auto=format&fit=crop&w=1200&q=70"
          alt="Stock market price charts on digital displays"
          aspectRatio="21 / 5"
          icon={FiActivity}
          label={`${ticker || meta?.symbol || 'Market'} Research Notes`}
        />
      </div>

      <div className="methodology-inner">
        <div className="methodology-heading">
          <FiBookOpen size={18} />
          <h3>How to Read {meta?.name || ticker || 'This Stock'}&rsquo;s Signals</h3>
          <span className="methodology-sector">{meta?.sector || 'Equity Research'}</span>
        </div>

        <p className="methodology-intro">
          No single indicator tells the whole story. Professional analysts cross-reference trend,
          momentum, volatility, volume, and sentiment before forming a thesis. Use the guide below
          to interpret the tabs in this workspace for {ticker || 'this ticker'}.
        </p>

        <div className="methodology-grid">
          <div className="methodology-card">
            <h4><FiActivity size={14} /> Price &amp; Indicators (Overview)</h4>
            <p>
              Compare price against SMA 20/50 and EMA 12/26 to gauge trend direction. When price
              hugs the upper Bollinger Band, volatility and momentum are elevated — a breakout
              can continue, or revert to the mean. Confirm breakouts with volume spikes above the
              20-day average.
            </p>
          </div>

          <div className="methodology-card">
            <h4><FiCpu size={14} /> Forecast Bands (Predictions)</h4>
            <p>
              Predicted lines show the central 30-day path for BiLSTM and BiGRU, while dashed
              bands represent uncertainty intervals. A wider band means the model expects greater
              dispersion of outcomes. Check whether BiLSTM and BiGRU agree on direction before
              assigning weight to either target.
            </p>
          </div>

          <div className="methodology-card">
            <h4><FiBookOpen size={14} /> News Sentiment (Sentiment Tab)</h4>
            <p>
              Headline sentiment captures tone, not financial impact. A &ldquo;Positive&rdquo; label means
              bullish keywords outnumbered bearish ones in the title and summary. Always read the
              linked article — markets sometimes sell off on good news if expectations were even higher.
            </p>
          </div>
        </div>

        <div className="methodology-risk">
          <FiAlertTriangle size={16} />
          <p>
            <strong>Risk Note:</strong> RSI overbought/oversold levels can stay extreme during strong
            trends, and past volatility does not cap future losses. Position sizing, diversification,
            and a predefined risk tolerance matter more than any single BUY or SELL badge.
          </p>
        </div>
      </div>
    </section>
  );
}
