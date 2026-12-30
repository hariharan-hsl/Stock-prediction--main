import { useState, useRef, useEffect, useCallback } from 'react';
import { FiSearch, FiClock, FiX } from 'react-icons/fi';
import { searchTicker } from '../services/api';
import StockLogo from './StockLogo';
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
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const debounceRef = useRef(null);
  const searchSeqRef = useRef(0);

  const doSearch = useCallback(async (q) => {
    const seq = ++searchSeqRef.current;
    if (!q || q.length < 1) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await searchTicker(q);
      if (seq !== searchSeqRef.current) return; // ignore stale out-of-order responses
      setResults(data.results || []);
      setActiveIndex(-1);
      setOpen(true);
      setShowRecent(false);
    } catch {
      if (seq === searchSeqRef.current) setResults([]);
    } finally {
      if (seq === searchSeqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.length >= 1) {
      debounceRef.current = setTimeout(() => doSearch(query), 400);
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
    searchSeqRef.current += 1; // invalidate any in-flight search
    setQuery('');
    setResults([]);
    setActiveIndex(-1);
    setLoading(false);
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
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-autocomplete="list"
          aria-controls="ticker-search-results"
          placeholder="Search stock ticker (e.g. AAPL, MSFT, TSLA)..."
          value={query}
          onChange={(e) => {
            const val = e.target.value.toUpperCase();
            setQuery(val);
            setActiveIndex(-1);
            if (!val) {
              searchSeqRef.current += 1;
              setLoading(false);
              setResults([]);
              setOpen(false);
            }
          }}
          onFocus={handleFocus}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && open && results.length > 0) {
              e.preventDefault();
              setActiveIndex((i) => (i + 1) % results.length);
            } else if (e.key === 'ArrowUp' && open && results.length > 0) {
              e.preventDefault();
              setActiveIndex((i) => (i <= 0 ? results.length - 1 : i - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (open && activeIndex >= 0 && results[activeIndex]) {
                handleSelect(results[activeIndex]);
              } else if (query) {
                doSearch(query);
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
              setShowRecent(false);
              setActiveIndex(-1);
            }
          }}
        />
        {loading && <div className="search-spinner" />}
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label="Clear search"
            onClick={() => {
              searchSeqRef.current += 1;
              setQuery('');
              setResults([]);
              setActiveIndex(-1);
              setLoading(false);
              setOpen(false);
            }}
          >
            <FiX />
          </button>
        )}
      </div>

      {currentTicker && (
        <div className="current-ticker-badge">
          <div className="company-logo-container company-logo-container--xs">
            <StockLogo symbol={currentTicker} name={currentTicker} size={20} />
          </div>
          <span>{currentTicker}</span>
        </div>
      )}

      {(open && results.length > 0) && (
        <div className="search-dropdown" id="ticker-search-results" role="listbox">
          <div className="dropdown-header">
            <span>Search Results</span>
            <span className="dropdown-kbd-hint">↑↓ navigate · ↵ select</span>
          </div>

          {/* Top-match company image container shown immediately on search */}
          <div className="search-featured-company">
            <div className="company-logo-container company-logo-container--lg">
              <StockLogo
                symbol={results[0].symbol}
                name={results[0].name}
                size={48}
              />
            </div>
            <div className="featured-company-info">
              <span className="featured-company-label">Top match</span>
              <strong className="featured-company-name">{results[0].name}</strong>
              <span className="featured-company-meta mono">
                {results[0].symbol}{results[0].exchange ? ` · ${results[0].exchange}` : ''}
              </span>
            </div>
            <button
              type="button"
              className="featured-company-btn"
              onClick={() => handleSelect(results[0])}
            >
              View
            </button>
          </div>

          {results.map((r, i) => (
            <button
              key={r.symbol}
              type="button"
              role="option"
              aria-selected={i === activeIndex}
              className={`dropdown-item dropdown-item-anim ${i === activeIndex ? 'active' : ''}`}
              style={{ animationDelay: `${Math.min(i, 8) * 22}ms` }}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => handleSelect(r)}
            >
              <div className="dropdown-item-left">
                <div className="company-logo-container company-logo-container--item">
                  <StockLogo symbol={r.symbol} name={r.name} size={28} />
                </div>
                <span className="dropdown-symbol">{r.symbol}</span>
                <span className="dropdown-name">{r.name}</span>
              </div>
              <span className="dropdown-exchange">{r.exchange}</span>
            </button>
          ))}
        </div>
      )}

      {showRecent && !open && recent.length > 0 && (
        <div className="search-dropdown">
          <div className="dropdown-header">
            <span><FiClock size={12} /> Recent</span>
            <button type="button" className="dropdown-clear" onClick={clearRecent}>Clear</button>
          </div>
          {recent.map((r) => (
            <button key={r.symbol} type="button" className="dropdown-item" onClick={() => handleSelect(r)}>
              <div className="dropdown-item-left">
                <div className="company-logo-container company-logo-container--item">
                  <StockLogo symbol={r.symbol} name={r.name} size={28} />
                </div>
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
