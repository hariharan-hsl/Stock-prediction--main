# System Architecture — StockPulse

This document describes the architectural design of StockPulse: its two-tier client/server topology, frontend component and data layers, backend Flask pipeline, multi-tier caching and concurrency strategy, external services, and deployment topology.

---

## 1. High-Level Overview

StockPulse follows a **decoupled two-tier SPA + REST API architecture**:

- **Presentation tier:** A single-page application (SPA) built with React 19 and Vite 8. Heavy panels are code-split and lazy-loaded. It renders interactive SVG charts with Recharts.
- **Application / API tier:** A stateless-at-the-edge Flask 3.1 REST API written in Python 3.12. It aggregates, computes, sanitizes, and caches financial data.
- **Upstream data tier:** Yahoo Finance public HTTP endpoints (v8 chart API and v1 search/news API), queried directly via pooled `requests` sessions.
- **Persistence:** **None** at the database level. Server caches live in process memory; client caches live in browser memory and `localStorage`.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ BROWSER (User)                                                               │
└───────────────┬──────────────────────────────────────────────────────────────┘
                │ HTTPS / HTTP (JSON, gzip)
                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ PRESENTATION TIER — React 19 + Vite 8 SPA                                    │
│  index.html (#boot-splash + CDN preconnects)                                 │
│  main.jsx (createRoot, splash fade-out)                                      │
│  App.jsx (hash ticker state, tabs, useAsyncResource, ErrorBoundary)          │
│  ├─ Header: SearchBar, BackendStatus, RefreshControl                         │
│  ├─ Landing (!ticker): WelcomeHero → MarketPulse, LazyImage, FAQ             │
│  └─ Dashboard (ticker): Context bar (StockLogo container), Tabs              │
│       Overview    → StockChart, IndicatorSelector, IndicatorCharts,          │
│                     RecommendationBadge                                      │
│       Predictions → PredictionPanel (lazy)                                   │
│       Sentiment   → SentimentPanel (lazy)                                    │
│       Compare     → ComparisonView (lazy)                                    │
│       Below tabs  → MethodologySection (lazy, LazyImage)                     │
│  services/api.js (Axios + TTL cache + in-flight dedupe + concurrency queue)  │
└───────────────┬──────────────────────────────────────────────────────────────┘
                │ GET /api/* (VITE_API_URL, or Vite proxy /api in dev)
                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ API TIER — Flask 3.1 (Python 3.12, Gunicorn in production)                   │
│  CORS (ALLOWED_ORIGINS) → @cached(ttl) response cache (single-flight locks)  │
│  Route handlers (search, stock, indicators, predict, sentiment, recommend,   │
│  compare, market pulse, health)                                              │
│  Domain helpers (compute_sma/ema/rsi/macd/bollinger, score_payload,          │
│  analyze_sentiment, generate_predictions)                                    │
│  get_history() → _DF_CACHE (90s DataFrame cache + coverage slicing + locks)  │
│  _yahoo_get() → thread-local requests.Session pool, query1/query2 failover,  │
│  45s 429 host cooldown, connect/read timeouts                                │
│  CleanJSONProvider (NaN/Inf → null) + gzip middleware (> 1 KB)               │
└───────────────┬──────────────────────────────────────────────────────────────┘
                │ HTTPS
                ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ EXTERNAL SERVICES                                                            │
│  • query1.finance.yahoo.com / query2.finance.yahoo.com                       │
│      - GET /v8/finance/chart/{symbol} (OHLCV + quote meta)                   │
│      - GET /v1/finance/search (quotes, sector/industry, news, thumbnails)    │
│  • financialmodelingprep.com/image-stock/{SYM}.png  (US company logos, direct │
│    browser fetch with monogram fallback)                                     │
│  • images.unsplash.com (landing/workflow/methodology photos via LazyImage)   │
│  • fonts.googleapis.com / fonts.gstatic.com (web fonts)                      │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Frontend Architecture

### 2.1 Build and module structure
- **Bundler / dev server:** Vite 8 (`@vitejs/plugin-react` v6 using Oxc transform). Dev server binds `host: true` on port `5173` and proxies `/api` → `http://127.0.0.1:5000` when relative API URLs are used.
- **Language & runtime:** Modern JavaScript (ES2020 target in production builds), JSX, ES Modules (`"type": "module"`).
- **Code splitting (`vite.config.js` + `React.lazy`):**
  - `App.jsx` lazily imports `IndicatorCharts`, `PredictionPanel`, `SentimentPanel`, `ComparisonView`, `WelcomeHero`, and `MethodologySection`.
  - Tab hover/focus triggers `preloadMap[id]()` so chunks download before the user clicks.
  - `manualChunks` in `vite.config.js` groups dependencies into stable vendor bundles:
    - `charts-vendor` (`recharts`, `d3-*`, `victory-vendor`) — the largest library group, isolated from app code.
    - `react-vendor` (`react`, `react-dom`, `scheduler`) — rarely changes between releases.
    - `icons-vendor` (`react-icons`).
    - `vendor` (other `node_modules`, e.g., `axios`).
  - `cssCodeSplit: true` emits per-component CSS chunks alongside lazy components.

### 2.2 State management (no external state library)
State is managed with React hooks — no Redux, Zustand, or Context store is needed at this scale:

| State owner | State | Lifetime |
|---|---|---|
| `App` | `ticker` (synced with URL hash), `period` (`'1y'` default), `activeTab` (`'overview'`), `activeIndicators` (`['sma', 'bollinger']`), `refreshTick` | Session / URL hash |
| `useAsyncResource` (custom hook in `App.jsx`) | `{ key, scope, status, data, error }` per endpoint | Per mounted hook instance |
| `SearchBar` | `query`, `results`, `loading`, `open`, `showRecent`, `activeIndex`, debounce & sequence refs | Component |
| `ComparisonView` | `tickers` list, `period`, `mode`, `loading`, `chartData`, table data | Component (`key={ticker}` remounts on ticker change) |
| `RefreshControl` | `interval`, `paused`, `countdown`, `lastRefresh` | Component |
| `StockLogo` / `LazyImage` | `status` (`loading` / `loaded` / `error`) + module-level `Set`s of `loadedUrls` and `failedUrls` | Component + session memory |

### 2.3 Client-side data access (`src/services/api.js`)
- Single configured Axios instance (`baseURL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api'`, `timeout: 30000`).
- `cachedGet(url, params, ttlMs)` wraps all GET helpers:
  - **TTL cache:** `Map` keyed by URL + sorted non-empty params. Max 120 entries with expired-first eviction. Demo responses are capped at 20 s TTL.
  - **In-flight deduplication:** `inflight` `Map` shares one Promise among concurrent callers for the same key (important under React `<StrictMode>`, which mounts effects twice in development).
  - **Concurrency limiter:** FIFO queue (`queue`) pumps at most `MAX_CONCURRENT = 4` requests at a time via `pumpQueue()`, preventing a burst of parallel calls from saturating the browser connection pool or backend workers.
  - **Manual invalidation:** `invalidateApiCache(prefix)` clears all entries or only matching prefixes.

### 2.4 UI, styling, and resilience patterns
- **Styling:** Plain CSS per component (`Component.css`) plus global tokens/utilities in `src/index.css`. Dark glassmorphism theme (`.glass-card`), CSS custom properties (`--accent-indigo`, `--bg-secondary`, `--text-primary`, etc.), and utility entrance classes (`.fade-in-up`).
- **Animations:** GPU-friendly `transform`/`opacity` transitions, CSS keyframe shimmer/spinner animations, and global `@media (prefers-reduced-motion: reduce)` overrides.
- **Logo & image resilience:**
  - `StockLogo` loads US ticker logos from Financial Modeling Prep (`financialmodelingprep.com/image-stock/{SYM}.png`), skips dot-suffixed foreign tickers (e.g., `MSFT.TO`) to avoid 404s, and renders a colored monogram badge on failure. Session-level `loadedUrls`/`failedUrls` Sets eliminate flicker and repeat failed requests.
  - `LazyImage` uses `IntersectionObserver` to defer setting `src` until near the viewport, uses `loading="lazy"` and `decoding="async"`, reserves aspect-ratio space (no layout shift), and renders a fallback icon if loading fails.
- **Accessibility:** Semantic roles (`tablist`, `tab`, `listbox`, `option`, `status`, `alert`), ARIA attributes on search combobox and tabs, and `prefers-reduced-motion` support.

---

## 3. Backend Architecture (`backend/app.py`)

### 3.1 Layered design inside a single module
`app.py` is organized into clearly separated horizontal sections (single-file Flask service):

1. **Serialization & App bootstrap:** `CleanJSONProvider` + `_clean_floats`, CORS initialization.
2. **Infrastructure middleware & decorators:** `cached(ttl)` response cache with per-key locks, `compress_response` gzip hook, `retry_yfinance` backoff helper.
3. **Demo/fallback data generators:** `generate_demo_history`, `generate_demo_news`, `MOCK_STOCKS` — used only when Yahoo calls fail.
4. **Yahoo HTTP engine:**
   - `_get_yahoo_session()` — per-thread `requests.Session` with connection pooling.
   - `_yahoo_get(path, params)` — host failover (`query1` ↔ `query2`), 45 s 429 cooldown, timeouts `(3s, 7s)`.
   - `_fetch_chart_http(symbol, period, interval)` — calls `/v8/finance/chart/{symbol}` and converts arrays into a clean numeric pandas DataFrame with exchange-timezone `DatetimeIndex`.
   - `get_history(symbol, period, interval)` — 3-stage retrieval: exact `_DF_CACHE` hit → coverage slice from longer cached period → locked upstream fetch.
   - `yahoo_search(raw_query, quotes_count, news_count)` — calls `/v1/finance/search`.
   - `symbol_search_info(symbol)` — extracts sector/industry/longName, cached 30 minutes.
5. **Domain computation functions:**
   - `compute_sma`, `compute_ema`, `compute_rsi` (14-period), `compute_macd` (12, 26, 9), `compute_bollinger` (20, 2σ) — vectorized with pandas rolling windows and exponential moving averages.
   - `score_payload` — 5-signal voting model (`SMA20 vs SMA50`, `RSI`, `MACD`, `Bollinger position`, `Volume trend`) summing integer votes in `[-5, +5]` to produce `BUY` (`score >= 2`), `SELL` (`score <= -2`), or `HOLD`, with confidence capped at `0.95` and human-readable `rationale` strings.
   - `analyze_sentiment(text)` — deterministic keyword-lexicon scorer: counts positive vs. negative finance words in `title + summary`; returns `pos / (pos + neg)` (or `0.5` neutral when no keywords match). Labels: `Positive` (`> 0.6`), `Negative` (`< 0.4`), otherwise `Neutral`. Overall label is `Bullish` / `Bearish` / `Neutral` on the mean score.
   - `generate_predictions(close_prices, days)` — **honest implementation note:** despite the UI labels "BiLSTM" and "BiGRU", this function currently generates **simulated forecasts** anchored to the real last closing price using a seeded Gaussian noise generator (`np.random.seed(42)`) plus a linear trend (`+5%` for BiLSTM, `+4.5%` for BiGRU) and fixed percentage bands (±4% and ±3.5%). The docstring explicitly states *"In production, replace with actual trained model inference."* No TensorFlow model weights are trained or loaded at runtime.

### 3.2 Why direct HTTP instead of `yfinance` for history?
Although `yfinance==0.2.54` is installed and imported (and used via `retry_yfinance` helper utilities), the core hot paths use direct `requests` calls to Yahoo's v8 chart and v1 search endpoints because:
- They require **no crumb/cookie handshake** for chart/search, avoiding crumb-expiry failures.
- `yfinance` 0.2.54 relies on `curl_cffi` TLS impersonation and breaks when callers override session headers (noted in code comments).
- Direct HTTP gives explicit control over timeouts, thread-local pooling, host failover, and 429 cooldowns.

### 3.3 Concurrency model
- **Local dev:** Flask's built-in server with `threaded=True` handles each request on a worker thread.
- **Production (Render):** Gunicorn with `--workers 2 --threads 4 --worker-class gthread --timeout 120`. Up to **8 concurrent request threads** across 2 processes, with blocking I/O (`requests.get`) released via the GIL so threads overlap network waits.
- **In-process fan-out:** `/api/compare` (up to 5 tickers) and `/api/market/pulse` (8 symbols) spawn short-lived `ThreadPoolExecutor` pools per request (or reuse `_INFO_POOL` where applicable) so per-ticker latency overlaps.
- **Thread safety:** All shared dicts (`_CACHE`, `_DF_CACHE`, `_SEARCH_CACHE`, `_KEY_LOCKS`, `_DF_KEY_LOCKS`, `_HOST_COOLDOWN`) are accessed under `threading.Lock` guards. Cached DataFrames are returned via `.copy()` so callers cannot mutate cached arrays.
- **Single-flight deduplication:** Two levels of per-key locks prevent duplicate upstream work:
  - `_KEY_LOCKS` (keyed by full request path + query string) inside `@cached`.
  - `_DF_KEY_LOCKS` (keyed by `SYM|interval|period`) inside `get_history`.
  - Double-checked locking ensures that threads unblocking after a fetch read the freshly cached result instead of fetching again.

### 3.4 Caching hierarchy summary

| Layer | Location | Key | TTL | Max size | Special rules |
|---|---|---|---|---|---|
| L1 Browser memory | `src/services/api.js` | URL + sorted params | 35 s – 5 min by endpoint (demo ≤ 20 s) | 120 entries | In-flight promise dedupe + max 4 concurrent HTTP calls |
| L2 Flask response cache | `_CACHE` in `app.py` | `path\|query_string` | 45 s – 600 s per route | ~500 entries | Never stores `demo: True` or non-200; single-flight lock |
| L3 Flask OHLCV DataFrame cache | `_DF_CACHE` in `app.py` | `SYM\|interval\|period` | 90 s | 250 entries | Re-slices longer cached periods to serve shorter requests locally |
| L4 Flask symbol profile cache | `_SEARCH_CACHE` in `app.py` | `SYM` | 1800 s (30 min) | Unbounded small dict of ticker strings | Company name, sector, industry, exchange |
| L5 Browser HTTP cache | `Cache-Control` header | URL | `min(ttl, 60)` seconds | Browser-managed | `X-Cache: HIT/MISS` aids debugging |

---

## 4. Error Handling and Fallback Architecture

- **Fault isolation per ticker:** In `/api/compare` and `/api/market/pulse`, exceptions are caught *inside* the per-symbol worker function so one bad symbol never aborts the whole batch.
- **Non-caching of degraded data:** Because `@cached` skips `demo: True`, an upstream outage never "locks in" mock data for minutes — recovery is automatic as soon as Yahoo responds again.
- **Strict JSON contract:** `NaN`/`Infinity` from pandas rolling indicators are converted to `null` before serialization so standard JSON parsers and Recharts never break.
- **Frontend containment:** Request errors are scoped to individual `useAsyncResource` hooks; render errors are contained by `ErrorBoundary`. Neither blanks the global shell.

---

## 5. Authentication, Authorization, and Data Storage Architecture

- **Authentication & Authorization:** Not implemented in the active system. All Flask routes are anonymous and read-only (`GET` only — note: Flask `@app.route` without `methods` also accepts `HEAD`/`OPTIONS`, which Flask handles automatically). `Login.jsx` and `Register.jsx` exist as disconnected client-side prototypes using `localStorage['users']` and are not wired into `App.jsx` or Flask.
- **Database:** Not used. There is no persistence layer, ORM, or migration tooling. Server caches are volatile process memory; client persistence is limited to `localStorage` for recent searches.

---

## 6. External Services and Third-Party Dependencies at Runtime

| Service | Used by | Purpose | Failure behavior |
|---|---|---|---|
| `query1.finance.yahoo.com` / `query2.finance.yahoo.com` | Flask `_yahoo_get` | OHLCV charts, quote metadata, ticker search, news articles & thumbnails | Failover between hosts → 45 s cooldown on 429 → per-endpoint demo fallback |
| `financialmodelingprep.com` | Browser `StockLogo` | Company logo PNGs for US tickers | Monogram fallback badge (no API key needed for image CDN) |
| `images.unsplash.com` | Browser `LazyImage` | Editorial photos on landing page and methodology banner | Gradient icon placeholder in `LazyImage` |
| `fonts.googleapis.com` / `fonts.gstatic.com` | Browser `index.html` | Typography | Falls back to system sans-serif/monospace stacks |

> **Privacy / backend boundary:** Logo and editorial image requests are made **directly by the user's browser** to their CDNs, not proxied through Flask.

---

## 7. Deployment Architecture

```text
Developer pushes to GitHub
        │
        ├──────────────────────────────► Render (backend Web Service)
        │                                • Root Directory: backend
        │                                • Build: pip install -r requirements.txt
        │                                • Start: gunicorn --bind 0.0.0.0:$PORT --workers 2 --threads 4
        │                                         --worker-class gthread --timeout 120 app:app
        │                                • Health check: /api/health
        │                                • PYTHON_VERSION=3.12.10 (render.yaml)
        │                                • ALLOWED_ORIGINS=<Vercel domain>
        │
        └──────────────────────────────► Vercel (frontend static SPA)
                                         • framework: vite (vercel.json)
                                         • Build: npm run build → dist/
                                         • Region: iad1
                                         • Env: VITE_API_URL=https://<backend>.onrender.com/api
```

- `render.yaml` is an infrastructure-as-code Blueprint for the backend service (region `oregon`).
- `vercel.json` configures the frontend Vite build. **Note:** `vercel.json` currently contains a placeholder `"VITE_API_URL": "https://your-backend.onrender.com/api"` and should be set to the real Render URL (or overridden in Vercel Project Settings → Environment Variables) for production use.

---

## 8. Tooling & Quality Architecture

- **Linting:** ESLint 9 flat config (`frontend/eslint.config.js`) with `@eslint/js`, `eslint-plugin-react-hooks` v7 (enforces `rules-of-hooks` and purity rules such as `react-hooks/set-state-in-effect` and `react-hooks/purity`), and `eslint-plugin-react-refresh`.
- **Build verification:** `vite build` validates production bundling, chunking, and import resolution.
- **OpenCode developer tooling (`opencode.json`):** Configures a remote GitHub MCP server for the OpenCode AI coding assistant (`https://api.githubcopilot.com/mcp/`) authenticated via `{env:GITHUB_PERSONAL_ACCESS_TOKEN}`. This is strictly a development-environment tool config and is not part of the deployed application.
