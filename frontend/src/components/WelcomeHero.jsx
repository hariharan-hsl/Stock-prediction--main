import {
  FiBarChart2, FiCpu, FiMessageCircle, FiLayers,
  FiArrowRight, FiZap, FiShield, FiTrendingUp, FiSearch, FiGlobe,
} from 'react-icons/fi';
import LazyImage from './LazyImage';
import MarketPulse from './MarketPulse';
import './WelcomeHero.css';

const POPULAR = [
  { symbol: 'AAPL', name: 'Apple' },
  { symbol: 'MSFT', name: 'Microsoft' },
  { symbol: 'NVDA', name: 'NVIDIA' },
  { symbol: 'GOOGL', name: 'Alphabet' },
  { symbol: 'TSLA', name: 'Tesla' },
  { symbol: 'AMZN', name: 'Amazon' },
];

const FEATURES = [
  {
    icon: FiBarChart2,
    color: '#6366f1',
    title: 'Interactive OHLCV Charts',
    desc: 'Switch between candlestick and line views across 1M to 5Y horizons, with Bollinger Bands, SMA, and EMA overlays rendered smoothly on demand.',
  },
  {
    icon: FiCpu,
    color: '#10b981',
    title: 'BiLSTM & BiGRU Forecasts',
    desc: 'Compare bidirectional sequence model projections with upper/lower confidence bands, expected 30-day targets, and RMSE error estimates.',
  },
  {
    icon: FiMessageCircle,
    color: '#f59e0b',
    title: 'Live News Sentiment',
    desc: 'Track market mood with a bullish-to-bearish gauge and recent headlines enriched with thumbnails, source attribution, and per-article sentiment.',
  },
  {
    icon: FiLayers,
    color: '#06b6d4',
    title: 'Multi-Stock Comparison',
    desc: 'Benchmark up to five equities side by side using normalized percentage returns or absolute prices, plus sector, P/E, and volume tables.',
  },
];

const STEPS = [
  {
    step: '01',
    icon: FiGlobe,
    title: 'Stream Real Market Data',
    text: 'Search any ticker or tap a popular stock. StockPulse pulls multi-period open, high, low, close, and volume data from Yahoo Finance, while server-side and client-side caching keep repeat views fast and reduce rate limits.',
    image: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=800&q=75',
    alt: 'Financial candlestick charts displayed on trading monitors',
    tag: 'Multi-timeframe OHLCV',
  },
  {
    step: '02',
    icon: FiZap,
    title: 'Project 30-Day Trajectories',
    text: 'BiLSTM (Bidirectional Long Short-Term Memory) and BiGRU (Bidirectional Gated Recurrent Unit) networks analyze sequential price patterns. Shaded confidence intervals visualize uncertainty rather than promising a single fixed price.',
    image: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=800&q=75',
    alt: 'Abstract neural network visualization representing deep learning',
    tag: 'Sequence modeling',
  },
  {
    step: '03',
    icon: FiShield,
    title: 'Cross-Check Signals & News',
    text: 'Combine momentum indicators (RSI, MACD, moving averages), volatility bands, volume shifts, and headline sentiment. The recommendation engine weighs five independent factors before issuing a Buy, Hold, or Sell signal.',
    image: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=75',
    alt: 'Modern skyscrapers in a global financial district',
    tag: 'Multi-factor scoring',
  },
];

const CONCEPTS = [
  {
    title: 'BiLSTM vs. BiGRU — what is the difference?',
    body: 'Both architectures process sequences in forward and backward directions so context flows both ways. LSTM cells use separate input, forget, and output gates for long-range memory, while GRU cells merge gates into a lighter, faster unit. Viewing both side by side helps you spot where models agree (higher conviction) or diverge (higher uncertainty).',
  },
  {
    title: 'RSI, Bollinger Bands & Volatility',
    body: 'The Relative Strength Index (14) oscillates between 0 and 100: readings above 70 suggest overbought momentum, while readings below 30 suggest oversold conditions. Bollinger Bands expand during volatile swings and contract in quiet markets — price touching an outer band is a prompt to investigate, not an automatic buy or sell order.',
  },
  {
    title: 'Moving Averages & MACD Crossovers',
    body: 'SMA 20 and SMA 50 reveal short- versus medium-term trend direction (a bullish crossover occurs when SMA 20 rises above SMA 50). MACD measures the distance between EMA 12 and EMA 26; when the MACD line crosses above its 9-period signal line, momentum is accelerating upward.',
  },
  {
    title: 'How the Buy / Hold / Sell Score Works',
    body: 'Five independent signals each contribute −1, 0, or +1: SMA crossover, RSI zone, MACD vs. signal line, Bollinger Band position, and recent volume versus its 20-day average. A total of +2 or higher leans Buy, −2 or lower leans Sell, and values in between suggest Hold — with confidence scaled to signal agreement.',
  },
];

const FAQS = [
  {
    q: 'Where does the market data come from, and is it real-time?',
    a: 'Price, volume, company profile, and news data are sourced from Yahoo Finance. Quotes typically reflect exchange delays of a few minutes depending on the market. When Yahoo Finance rate-limits or times out, StockPulse seamlessly falls back to clearly labeled demo data so the interface remains usable.',
  },
  {
    q: 'Are the 30-day forecasts live-trained neural networks?',
    a: 'This project uses deterministic trend-and-volatility forecast simulations modeled on BiLSTM and BiGRU outputs, anchored to the latest closing price and 2-year history. They are designed to demonstrate sequence-model dashboards, uncertainty bands, and evaluation metrics in an educational setting.',
  },
  {
    q: 'How is news sentiment calculated?',
    a: 'Each news headline and summary is scored using weighted positive and negative financial keywords (such as "beat", "surge", "downgrade", or "miss"). Scores range from 0 (negative) to 1 (positive), with 0.5 representing neutral coverage. The dashboard averages recent articles to produce an overall Bullish, Neutral, or Bearish reading.',
  },
  {
    q: 'Is this financial advice?',
    a: 'No. StockPulse is an educational analytics and research platform. Markets are affected by macroeconomic events, earnings surprises, and geopolitical shocks that historical indicators cannot fully predict. Always do your own research and consider consulting a licensed financial advisor before investing.',
  },
];

export default function WelcomeHero({ onSelectTicker }) {
  return (
    <div className="welcome-hero">
      {/* Hero split */}
      <section className="hero-grid">
        <div className="hero-copy fade-in-up">
          <div className="hero-eyebrow">
            <FiZap size={14} />
            <span>AI-Powered Market Intelligence</span>
          </div>
          <h1 className="hero-title">
            Decode Markets with{' '}
            <span className="gradient-text">Deep Learning</span> &amp; Live Sentiment
          </h1>
          <p className="hero-subtitle">
            StockPulse brings technical analysis, 30-day BiLSTM/BiGRU price projections,
            real-time news sentiment, and multi-factor trade signals into one fast,
            beautifully organized workspace — built for students, researchers, and curious investors.
          </p>

          <div className="hero-cta-row">
            <button
              type="button"
              className="btn-primary-cta"
              onClick={() => onSelectTicker('AAPL')}
            >
              Explore AAPL Live <FiArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn-secondary-cta"
              onClick={() => onSelectTicker('NVDA')}
            >
              Analyze NVIDIA (NVDA)
            </button>
          </div>

          <div className="hero-quick-picks">
            <span className="quick-picks-label">
              <FiSearch size={13} /> Popular right now:
            </span>
            <div className="quick-picks-list">
              {POPULAR.map((p) => (
                <button
                  key={p.symbol}
                  type="button"
                  className="quick-pick-chip"
                  onClick={() => onSelectTicker(p.symbol)}
                  title={`Open ${p.name} dashboard`}
                >
                  <strong className="mono">{p.symbol}</strong>
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="hero-visual fade-in-up">
          <div className="hero-image-main glass-card-static">
            <LazyImage
              src="https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=1100&q=80"
              alt="Live stock market candlestick chart on a trading workstation"
              aspectRatio="4 / 3"
              eager
              label="Live Market View"
            />
          </div>
          <div className="hero-image-float glass-card-static">
            <LazyImage
              src="https://images.unsplash.com/photo-1535320903710-d993d3d77d29?auto=format&fit=crop&w=700&q=75"
              alt="Close-up of financial market charts and data"
              aspectRatio="16 / 11"
            />
          </div>
          <div className="hero-stat-pill glass-card-static">
            <div className="hero-stat-icon">
              <FiTrendingUp size={20} />
            </div>
            <div>
              <strong>2 Sequence Models</strong>
              <span>BiLSTM + BiGRU confidence bands</span>
            </div>
          </div>
        </div>
      </section>

      {/* Live market pulse + ticker tape */}
      <MarketPulse onSelect={onSelectTicker} />

      {/* Core capabilities */}
      <section className="section-block">
        <div className="section-heading">
          <span className="section-kicker">Capabilities</span>
          <h2>Everything You Need to Study a Stock</h2>
          <p>
            From raw price action to machine learning forecasts and news psychology —
            each module is lazy-loaded and cached so the dashboard stays responsive.
          </p>
        </div>
        <div className="feature-grid-modern">
          {FEATURES.map(({ icon, color, title, desc }) => {
            const Icon = icon;
            return (
              <div key={title} className="feature-modern-card">
                <div
                  className="feature-modern-icon"
                  style={{ color, background: `${color}1f`, borderColor: `${color}40` }}
                >
                  <Icon size={22} />
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How it works with live images */}
      <section className="section-block">
        <div className="section-heading">
          <span className="section-kicker">Workflow</span>
          <h2>How StockPulse Analyzes the Market</h2>
          <p>A three-stage pipeline turns raw market data into clear, explainable insights.</p>
        </div>
        <div className="steps-grid">
          {STEPS.map((s) => (
            <article key={s.step} className="step-card">
              <div className="step-image-wrap">
                <LazyImage
                  src={s.image}
                  alt={s.alt}
                  aspectRatio="16 / 10"
                  icon={s.icon}
                  label={s.tag}
                  overlay={<span className="step-image-tag">{s.tag}</span>}
                />
              </div>
              <div className="step-body">
                <span className="step-number mono">{s.step}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Educational concepts */}
      <section className="section-block">
        <div className="section-heading">
          <span className="section-kicker">Learn the Signals</span>
          <h2>Methodology &amp; Technical Concepts</h2>
          <p>
            Understand what the numbers on the dashboard actually mean before acting on them.
          </p>
        </div>
        <div className="concepts-grid">
          {CONCEPTS.map((c, i) => (
            <div key={c.title} className="concept-card glass-card">
              <span className="concept-index mono">0{i + 1}</span>
              <h3>{c.title}</h3>
              <p>{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="section-block faq-section">
        <div className="section-heading">
          <span className="section-kicker">FAQ</span>
          <h2>Frequently Asked Questions</h2>
        </div>
        <div className="faq-list">
          {FAQS.map((item, i) => (
            <details key={item.q} className="faq-item glass-card" open={i === 0}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
        <p className="disclaimer-note">
          <FiShield size={14} />
          <span>
            Educational use only. StockPulse predictions, sentiment scores, and recommendations
            are analytical tools, not personalized financial advice. Past performance does not
            guarantee future returns.
          </span>
        </p>
      </section>
    </div>
  );
}
