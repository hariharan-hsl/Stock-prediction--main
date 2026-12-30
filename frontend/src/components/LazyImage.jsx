import { useEffect, useRef, useState } from 'react';
import { FiImage } from 'react-icons/fi';
import './LazyImage.css';

/**
 * Viewport-aware lazy image:
 * - Only assigns `src` once the element approaches the viewport (IntersectionObserver)
 * - Uses native loading="lazy" + decoding="async" for browser-level scheduling
 * - Smooth fade-in on load, graceful gradient fallback on network/CDN failure
 * - Fixed aspect-ratio container prevents Cumulative Layout Shift (CLS)
 */
export default function LazyImage({
  src,
  alt = '',
  aspectRatio = '16 / 10',
  className = '',
  eager = false,
  overlay = null,
  icon: iconProp = null,
  label = '',
}) {
  const Icon = iconProp || FiImage;
  const containerRef = useRef(null);
  const supportsObserver = typeof IntersectionObserver !== 'undefined';
  const [shouldLoad, setShouldLoad] = useState(() => eager || !supportsObserver);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [prevSrc, setPrevSrc] = useState(src);

  // Official React pattern for adjusting state when a prop changes (no effect cascade)
  if (prevSrc !== src) {
    setPrevSrc(src);
    setLoaded(false);
    setFailed(false);
    setShouldLoad(eager || !supportsObserver);
  }

  useEffect(() => {
    if (shouldLoad || !supportsObserver) return undefined;
    const node = containerRef.current;
    if (!node) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldLoad, supportsObserver]);

  return (
    <div
      ref={containerRef}
      className={`lazy-image ${loaded ? 'is-loaded' : ''} ${className}`}
      style={{ aspectRatio }}
    >
      {shouldLoad && !failed && src && (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}

      {(!loaded || failed || !src) && (
        <div className={`lazy-image-placeholder ${failed || !src ? 'is-fallback' : ''}`}>
          <Icon size={28} />
          {label && <span>{label}</span>}
        </div>
      )}

      {overlay && <div className="lazy-image-overlay">{overlay}</div>}
    </div>
  );
}
