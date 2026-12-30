import { useState, useEffect, useRef } from 'react';
import { FiRefreshCw, FiClock, FiPause, FiPlay } from 'react-icons/fi';
import './RefreshControl.css';

const INTERVALS = [
  { label: 'Off', value: 0 },
  { label: '15s', value: 15 },
  { label: '30s', value: 30 },
  { label: '1m', value: 60 },
  { label: '5m', value: 300 },
];

export default function RefreshControl({ onRefresh, loading }) {
  const [interval, setInterval_] = useState(0);
  const [paused, setPaused] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [lastRefresh, setLastRefresh] = useState(null);
  const timerRef = useRef(null);
  const countRef = useRef(null);

  const handleManualRefresh = () => {
    setLastRefresh(new Date());
    onRefresh();
  };

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (countRef.current) clearInterval(countRef.current);

    if (interval > 0 && !paused) {
      countRef.current = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) return interval;
          return prev - 1;
        });
      }, 1000);

      timerRef.current = setInterval(() => {
        setLastRefresh(new Date());
        onRefresh();
      }, interval * 1000);
    }

    return () => {
      clearInterval(timerRef.current);
      clearInterval(countRef.current);
    };
  }, [interval, paused, onRefresh]);

  return (
    <div className="refresh-control">
      <button
        className={`btn btn-sm refresh-btn ${loading ? 'spinning' : ''}`}
        onClick={handleManualRefresh}
        disabled={loading}
        title="Refresh data"
      >
        <FiRefreshCw size={14} />
      </button>

      <div className="refresh-interval-select">
        <FiClock size={12} className="refresh-clock-icon" />
        {INTERVALS.map(iv => (
          <button
            key={iv.value}
            className={`btn btn-sm ${interval === iv.value ? 'active' : ''}`}
            onClick={() => { setInterval_(iv.value); setPaused(false); setCountdown(iv.value); }}
          >
            {iv.label}
          </button>
        ))}
      </div>

      {interval > 0 && (
        <button
          className="btn btn-sm btn-icon"
          onClick={() => { setPaused(!paused); setCountdown(interval); }}
          title={paused ? 'Resume' : 'Pause'}
        >
          {paused ? <FiPlay size={12} /> : <FiPause size={12} />}
        </button>
      )}

      {interval > 0 && !paused && (
        <span className="refresh-countdown mono">
          {countdown}s
        </span>
      )}

      {lastRefresh && (
        <span className="refresh-last">
          Last: {lastRefresh.toLocaleTimeString()}
        </span>
      )}
    </div>
  );
}
