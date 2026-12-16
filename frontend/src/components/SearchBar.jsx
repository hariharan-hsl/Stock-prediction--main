import { useState, useRef, useEffect, useCallback } from 'react';
import { FiSearch, FiClock, FiX, FiTrendingUp } from 'react-icons/fi';
import { searchTicker } from '../services/api';
import './SearchBar.css';

const RECENT_KEY = 'stock_recent_tickers';
const MAX_RECENT = 8;

function getRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch { return []; }
}

function addRecent(item) {
  const recent = getRecent().filter(r => r.symbol !== item.symbol);
  recent.unshift(item);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, MAX_RECENT)));
}

export default function SearchBar({ onSelect, currentTicker }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const debounceRef = useRef(null);

  const doSearch = useCallback(async (q) => {
    if (!q || q.length < 1) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const data = await searchTicker(q);
      setResults(data.results || []);
      setOpen(true);
      setShowRecent(false);
    } catch {
      setResults([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.length >= 1) {
      debounceRef.current = setTimeout(() => doSearch(query), 400);
    } else {
      setResults([]);
      setOpen(false);
    }
    return () => clearTimeout(debounceRef.current);
  }, [query, doSearch]);

  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setShowRecent(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = (item) => {
    addRecent(item);
    setQuery('');
    setOpen(false);
    setShowRecent(false);
    onSelect(item.symbol);
  };

  const handleFocus = () => {
    if (query) {
      setOpen(true);
    } else {
      setShowRecent(true);
    }
  };

  const clearRecent = () => {
    localStorage.removeItem(RECENT_KEY);
    setShowRecent(false);
  };

  const recent = getRecent();

  return (
    <div className="search-bar" ref={containerRef}>
      <div className="search-input-wrapper">
        <FiSearch className="search-icon" />
        <input
          ref={inputRef}
          id="ticker-search-input"
          className="search-input"
          type="text"
          placeholder="Search stock ticker (e.g. AAPL, MSFT, TSLA)..."
          value={query}
          onChange={(e) => setQuery(e.target.value.toUpperCase())}
          onFocus={handleFocus}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && query) doSearch(query);
            if (e.key === 'Escape') { setOpen(false); setShowRecent(false); }
          }}
        />
        {loading && <div className="search-spinner" />}
        {query && (
          <button className="search-clear" onClick={() => { setQuery(''); setResults([]); setOpen(false); }}>
            <FiX />
          </button>
        )}
      </div>

      {currentTicker && (
        <div className="current-ticker-badge">
          <FiTrendingUp size={14} />
          <span>{currentTicker}</span>
        </div>
      )}

      {(open && results.length > 0) && (
        <div className="search-dropdown fade-in-up">
          <div className="dropdown-header">Search Results</div>
          {results.map((r, i) => (
            <button key={i} className="dropdown-item" onClick={() => handleSelect(r)}>
              <div className="dropdown-item-left">
                <span className="dropdown-symbol">{r.symbol}</span>
                <span className="dropdown-name">{r.name}</span>
              </div>
              <span className="dropdown-exchange">{r.exchange}</span>
            </button>
          ))}
        </div>
      )}

      {showRecent && !open && recent.length > 0 && (
        <div className="search-dropdown fade-in-up">
          <div className="dropdown-header">
            <span><FiClock size={12} /> Recent</span>
            <button className="dropdown-clear" onClick={clearRecent}>Clear</button>
          </div>
          {recent.map((r, i) => (
            <button key={i} className="dropdown-item" onClick={() => handleSelect(r)}>
              <div className="dropdown-item-left">
                <span className="dropdown-symbol">{r.symbol}</span>
                <span className="dropdown-name">{r.name}</span>
              </div>
              <FiClock size={12} className="dropdown-recent-icon" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
