import { memo, useState } from 'react';
import './StockLogo.css';

const PALETTE = [
  'linear-gradient(135deg, #6366f1, #8b5cf6)',
  'linear-gradient(135deg, #06b6d4, #3b82f6)',
  'linear-gradient(135deg, #10b981, #14b8a6)',
  'linear-gradient(135deg, #f59e0b, #ef4444)',
  'linear-gradient(135deg, #ec4899, #8b5cf6)',
];

// Session-level memory so cached logos appear instantly without flicker and
// broken/missing tickers don't spam the network on every tab switch.
const loadedUrls = new Set();
const failedUrls = new Set();

function hashSymbol(sym) {
  let h = 0;
  for (let i = 0; i < sym.length; i++) h = (h * 31 + sym.charCodeAt(i)) >>> 0;
  return h;
}

function LogoImage({ src, alt, size, name, clean, gradient, initials }) {
  const [status, setStatus] = useState(() => (loadedUrls.has(src) ? 'loaded' : 'loading'));

  if (status === 'error') {
    return (
      <div
        className="stock-logo-fallback"
        style={{ width: size, height: size, background: gradient, fontSize: size * 0.36 }}
        title={name || clean}
        aria-hidden="true"
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={`stock-logo ${status === 'loaded' ? 'is-loaded' : ''}`}
      style={{ width: size, height: size }}
      title={name || clean}
    >
      {status === 'loading' && (
        <span className="stock-logo-shimmer" aria-hidden="true" />
      )}
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onLoad={() => {
          loadedUrls.add(src);
          setStatus('loaded');
        }}
        onError={() => {
          failedUrls.add(src);
          setStatus('error');
        }}
      />
    </div>
  );
}

function StockLogo({ symbol = '', name = '', size = 48 }) {
  const clean = (symbol || '').replace(/[^A-Z0-9.-]/gi, '').toUpperCase();
  // FMP image endpoint covers US-listed tickers; foreign listings with exchange suffixes
  // (e.g. MSFT.TO, RELIANCE.NS) go straight to the monogram badge without a 404 request.
  const isUsTicker = Boolean(clean) && !clean.includes('.');
  const src = isUsTicker ? `https://financialmodelingprep.com/image-stock/${clean}.png` : '';
  const isFailed = !isUsTicker || failedUrls.has(src);

  const initials = clean.replace(/\.[A-Z]+$/, '').slice(0, 2) || 'ST';
  const gradient = PALETTE[hashSymbol(clean) % PALETTE.length];

  if (!clean || isFailed) {
    return (
      <div
        className="stock-logo-fallback"
        style={{ width: size, height: size, background: gradient, fontSize: size * 0.36 }}
        aria-hidden="true"
      >
        {initials}
      </div>
    );
  }

  return (
    <LogoImage
      key={src}
      src={src}
      alt={`${name || clean} logo`}
      size={size}
      name={name}
      clean={clean}
      gradient={gradient}
      initials={initials}
    />
  );
}

export default memo(StockLogo);
