import { memo, useId } from 'react';
import './LoadingLogo.css';

/**
 * Branded StockPulse loading indicator.
 * - GPU-friendly CSS animations (transform + opacity only)
 * - Self-drawing ECG pulse trace + orbiting arc + breathing halo
 * - Scoped SVG gradient IDs via useId so multiple instances never collide
 * - Respects prefers-reduced-motion
 */
function LoadingLogo({
  label = '',
  sublabel = '',
  size = 'md',
  brand = false,
  className = '',
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `lp-grad-${uid}`;
  const glowId = `lp-glow-${uid}`;

  return (
    <div
      className={`loading-logo loading-logo--${size} ${className}`.trim()}
      role="status"
      aria-live="polite"
    >
      <div className="loading-logo-stage" aria-hidden="true">
        <span className="loading-logo-halo" />
        <svg className="loading-logo-svg" viewBox="0 0 80 80" fill="none">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="80" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="55%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#06b6d4" />
            </linearGradient>
            <linearGradient id={glowId} x1="14" y1="40" x2="66" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="50%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>

          {/* Orbiting arc ring */}
          <g className="loading-logo-orbit" style={{ transformOrigin: '40px 40px' }}>
            <circle
              cx="40"
              cy="40"
              r="35"
              stroke={`url(#${gradId})`}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="72 148"
            />
          </g>

          {/* Emblem tile */}
          <rect
            x="16"
            y="16"
            width="48"
            height="48"
            rx="14"
            fill="rgba(99, 102, 241, 0.1)"
            stroke={`url(#${gradId})`}
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />

          {/* Track + animated pulse trace */}
          <path
            d="M22 41 H31 L35 31 L41 50 L46 36 L49 41 H58"
            stroke="rgba(148, 163, 184, 0.2)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            className="loading-logo-trace"
            d="M22 41 H31 L35 31 L41 50 L46 36 L49 41 H58"
            stroke={`url(#${glowId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {(brand || label || sublabel) && (
        <div className="loading-logo-copy">
          {brand && <span className="loading-logo-brand">StockPulse</span>}
          {label && <span className="loading-logo-label">{label}</span>}
          {sublabel && <span className="loading-logo-sublabel">{sublabel}</span>}
          <span className="loading-logo-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </div>
      )}
    </div>
  );
}

export default memo(LoadingLogo);
