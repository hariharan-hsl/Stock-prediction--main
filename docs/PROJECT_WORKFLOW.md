# Application Workflow — StockPulse

This document explains, step by step, how StockPulse starts, how users interact with it, how data moves between the React frontend and the Flask backend, how API requests are processed and cached, and how errors and responses are handled.

> **Scope note:** StockPulse is a read-only market analytics dashboard. It does **not** use a relational/NoSQL database and does **not** enforce authentication or authorization in its running application. Sections below describe exactly what happens today and explicitly call out prototype-only code.

---

## Table of Contents
1. [How the Application Starts](#1-how-the-application-starts)
2. [How Users Interact with the Application](#2-how-users-interact-with-the-application)
3. [How Data Flows Between Frontend and Backend](#3-how-data-flows-between-frontend-and-backend)
4. [How API Requests Are Processed on the Backend](#4-how-api-requests-are-processed-on-the-backend)
5. [How Database and Storage Operations Work](#5-how-database-and-storage-operations-work)
6. [Authentication and Authorization](#6-authentication-and-authorization)
7. [How the Application Handles Errors and Responses](#7-how-the-application-handles-errors-and-responses)
8. [End-to-End Example: Searching for TSLA](#8-end-to-end-example-searching-for-tsla)

---

## 1. How the Application Starts

StockPulse runs as **two separate processes** locally: a Python Flask API server and a Vite development server serving the React SPA.

### 1.1 Backend startup (`backend/app.py`)

1. **Module import:** Python loads `app.py`, importing `Flask`, `flask_cors.CORS`, `yfinance`, `pandas`, `numpy`, and `requests`.
2. **Flask app creation:**
   - `app = Flask(__name__)`
   - `app.json = CleanJSONProvider(app)` — overrides JSON serialization so `NaN` and `Infinity` become `null` (`allow_nan=False`).
   - `CORS(app, origins=...)` — reads `ALLOWED_ORIGINS` from the environment. If set, only those comma-separated origins are allowed; if unset, all origins are allowed (local development default).
3. **Shared state initialization (in memory, per process):**
   - `_CACHE` + `_CACHE_LOCK` + `_CACHE_STATS` — response cache for `@cached(...)` routes.
   - `_KEY_LOCKS` — per-key locks for single-flight request coalescing.
   - `_DF_CACHE` + `_DF_LOCK` + `_DF_KEY_LOCKS` — pandas OHLCV DataFrame cache (`_DF_TTL = 90` seconds).
   - `_SEARCH_CACHE` — symbol profile/sector cache (`_SEARCH_TTL = 1800` seconds).
   - `_YAHOO_TLS = threading.local()` and `_HOST_COOLDOWN` — thread-local `requests.Session` pools and per-host rate-limit cooldown tracking.
   - `_INFO_POOL` — a `ThreadPoolExecutor(max_workers=6)` helper pool.
4. **HTTP server bind:**
   - Running `python app.py` executes:
     ```python
     app.run(debug=False, port=int(os.environ.get("PORT", 5000)), host='0.0.0.0', threaded=True)
     ```
   - Listens on `0.0.0.0:5000` by default (`PORT` overrides it). `threaded=True` lets Flask handle concurrent requests on threads. `debug=False` means **no auto-reload**: restart the process after editing `app.py`.
   - In production on Render, Gunicorn replaces Flask's dev server (`render.yaml`):
     ```
     gunicorn --bind 0.0.0.0:$PORT --workers 2 --threads 4 --worker-class gthread --timeout 120 app:app
     ```

### 1.2 Frontend startup (`frontend/index.html` → `src/main.jsx` → `src/App.jsx`)

1. **Pre-React boot splash (`index.html`):** The browser immediately parses `index.html`, which contains:
   - `<meta>` tags, Google Fonts, and CDN `preconnect`/`dns-prefetch` hints (`images.unsplash.com`, `financialmodelingprep.com`, `s.yimg.com`).
   - Inline CSS, dark `#0a0e1a` body background, and a static inline SVG `#boot-splash` overlay (animated StockPulse pulse logo). Users see this within milliseconds, before React or Recharts bundles download — no blank white flash.
2. **Module entry (`src/main.jsx`):**
   - Loads `./index.css` (design tokens, glass-card utilities, animations, `prefers-reduced-motion` rules) and `App.jsx`.
   - Calls `createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)`.
   - After two `requestAnimationFrame` ticks (so React's first frame has painted), adds `.boot-splash--hide` to `#boot-splash`, which fades opacity via CSS transition. The element is removed on `transitionend` (with a 700 ms fallback timer).
3. **Initial route decision (`App.jsx`):**
   - `getInitialTicker()` reads `window.location.hash` (e.g., `#AAPL` → `'AAPL'`, empty hash → `''`).
   - `ticker === ''` → renders lazy-loaded `<WelcomeHero />` (landing page with hero section, `MarketPulse` live quotes, capabilities, workflow images via `LazyImage`, methodology concepts, and FAQ).
   - `ticker !== ''` → renders the dashboard workspace (context bar, 4-tab navigation, active tab panel, and `MethodologySection`).
   - `BackendStatus` in the header polls `/api/health` immediately, then every **30 s** while online or **4 s** on failure (pausing background polling while the browser tab is hidden).

---

## 2. How Users Interact with the Application

| User action | Component | Resulting behavior |
|---|---|---|
| Open `/` (no hash) | `App.jsx` → `WelcomeHero` | Landing page appears with hero CTAs, popular ticker chips, live market tape/quote cards (`MarketPulse`), and educational sections. |
| Click a popular ticker chip or CTA | `WelcomeHero` → `onSelectTicker` | Calls `handleSelectTicker(symbol)` → sets `ticker`, resets `activeTab` to `'overview'`, writes `#SYMBOL` to URL via `history.replaceState`, smooth-scrolls to top. |
| Type in the search bar (e.g., `microsoft` or `TSLA`) | `SearchBar.jsx` | Input uppercases text, resets `activeIndex`, and after a **400 ms debounce** calls `searchTicker(query)` (deduped/cached in `api.js`). Dropdown shows a **Top Match company logo container** plus up to 8 ranked results with logo containers. |
| Navigate search with keyboard | `SearchBar.jsx` | `ArrowDown` / `ArrowUp` cycle `activeIndex`; `Enter` selects the highlighted result (or re-runs search if none highlighted); `Escape` closes dropdown. Stale responses are ignored via `searchSeqRef` sequence IDs. |
| Click a search result or recent search | `SearchBar.jsx` → `handleSelect` | Saves item to `localStorage` under `stock_recent_tickers` (max 8), clears query/dropdown, calls `onSelect(symbol)`. |
| Click a tab: Overview / Predictions / Sentiment / Compare | `App.jsx` | Sets `activeTab`. Panels are code-split with `React.lazy`; hovering/focusing a tab **prefetches** its chunk (`preloadMap`). Prediction and Sentiment data fetch **only when their tab becomes active**. |
| Change period (`1M`, `3M`, `6M`, `1Y`, `2Y`, `5Y`) | `StockChart.jsx` → `onPeriodChange` | Updates `period` state in `App.jsx`; triggers stock and indicator resource refreshes while keeping existing data on screen where available. |
| Toggle technical indicators (SMA, EMA, RSI, MACD, Bollinger) | `IndicatorSelector.jsx` | Updates `activeIndicators` array; refetches `/api/indicators/<ticker>` for the selected subset and renders overlays on `StockChart` and sub-charts in `IndicatorCharts`. |
| Change chart type (Candlestick / Line) | `StockChart.jsx` | Local `chartType` state switches custom candlestick rendering vs. line/area rendering without a network call. |
| Compare multiple stocks | `ComparisonView.jsx` | Prefills `[currentTicker, 'MSFT', 'NVDA']` (deduplicated). Add up to 5 tickers or switch period/mode. Refetches keep the previous chart mounted (dimmed) with an "Updating comparison…" pill. |
| Auto-refresh / manual refresh | `RefreshControl.jsx` | Intervals: Off (default), 15s, 30s, 1m, 5m, with pause/resume. Calls `handleRefresh` in `App.jsx`, which runs `invalidateApiCache()` (clears frontend memory cache) and increments `refreshTick` so all active `useAsyncResource` hooks refetch. |
| Click header brand logo | `App.jsx` | `handleGoHome()` clears `ticker`, resets tab, and removes URL hash → returns to `WelcomeHero`. |
| Paste or navigate to `#TSLA` hash | `App.jsx` `hashchange` listener | Syncs `ticker` state and switches to Overview tab, enabling shareable ticker links. |

---

## 3. How Data Flows Between Frontend and Backend

```text
User input (click / type / tab / period)
        │
        ▼
React state in App.jsx (ticker, period, activeTab, activeIndicators, refreshTick)
        │
        ▼
useAsyncResource(key, fetchFn, enabled, scope)          [src/App.jsx]
  • Skips fetch when enabled === false (lazy by tab)
  • Marks old-key state as loading and keeps in-scope previous data
  • Sets cancelled = true on cleanup to ignore stale resolutions
        │
        ▼
API helper functions                                   [src/services/api.js]
  • getStockData / getIndicators / getPredictions / getSentiment / getRecommendation / compareStocks / searchTicker
        │
        ▼
cachedGet(url, params, ttlMs) client-side efficiency layer
  1. TTL memory cache hit?  → return Promise.resolve(cachedValue) (0 network calls)
  2. In-flight promise?     → return existing Promise (dedupes StrictMode / rapid clicks)
  3. Otherwise              → enqueue() in FIFO queue (MAX_CONCURRENT = 4 active requests)
                              axios.get(baseURL + url, { params, timeout: 30000 })
        │
        ▼
HTTP GET over network ────────────────────────────────────────────────►
  Default baseURL: http://127.0.0.1:5000/api  (VITE_API_URL overrides)
  Alternative: VITE_API_URL=/api → Vite dev server proxy forwards to 127.0.0.1:5000
        │
        ▼                                                Flask routes [backend/app.py]
Browser renders Recharts SVG charts, cards, news feed ◄── JSON (optionally gzip) + X-Cache + Cache-Control
```

### Key frontend data-fetching guarantees
- **No synchronous `setState` inside `useEffect` bodies:** `useAsyncResource` sets state only inside promise callbacks, satisfying `eslint-plugin-react-hooks` v7 rules and avoiding cascading render loops.
- **Cancellation on key change:** Switching quickly from `AAPL` to `TSLA` sets `cancelled = true` for the `AAPL` effect cleanup so late `AAPL` responses cannot overwrite `TSLA` state.
- **Non-destructive loading:** `useAsyncResource` keeps `prev.data` when `prev.scope === scope` (same ticker, e.g., period change), and `ComparisonView` explicitly retains `chartData` during refresh.

---

## 4. How API Requests Are Processed on the Backend

### 4.1 Request lifecycle in Flask

For a typical endpoint such as `GET /api/stock/AAPL?period=1y`:

1. **Flask routing & CORS:** Flask matches `/api/stock/<ticker>` to `get_stock_data`. `flask-cors` attaches CORS headers (restricted origins if `ALLOWED_ORIGINS` is set).
2. **`@cached(ttl=120)` decorator:**
   - Builds cache key from `request.path|request.query_string`.
   - Checks `_CACHE` under `_CACHE_LOCK`. On a fresh hit (`X-Cache: HIT`), returns `jsonify(body)` immediately with `Cache-Control: public, max-age=60` (`min(ttl, 60)`).
   - On miss, acquires (or creates) a **per-key `threading.Lock`** from `_KEY_LOCKS`. Concurrent identical requests block on that lock, then **double-check** `_CACHE` inside the lock — so only **one** upstream computation runs (single-flight / thundering-herd protection).
3. **History retrieval (`get_history(symbol, period, interval)`):**
   - Normalizes period against `_PERIOD_RANK` (fallback `'1y'`).
   - **Exact DataFrame cache lookup** in `_DF_CACHE` (key `SYM|interval|period`, TTL 90 s).
   - **Coverage lookup:** if a *longer* period for the same symbol and interval is already cached and fresh (e.g., `2y` cached and caller wants `1y`), `_slice_df_for_period` slices the cached DataFrame locally by calendar days — **zero Yahoo HTTP call**.
   - Otherwise acquires a `_DF_KEY_LOCKS` per-key lock, double-checks cache, and calls `_fetch_chart_http(symbol, period, interval)`.
4. **Yahoo Finance HTTP transport (`_yahoo_get`):**
   - Uses a **thread-local `requests.Session`** (`_YAHOO_TLS`) with `HTTPAdapter(pool_connections=4, pool_maxsize=16)` so keep-alive connections are reused per thread.
   - Tries healthy hosts in `_YAHOO_HOSTS` (`query1.finance.yahoo.com`, then `query2.finance.yahoo.com`).
   - Timeout `(connect=3.0s, read=7.0s)`.
   - On HTTP `429` (rate limit), puts that host in a **45-second cooldown** (`_cooldown_host`) and fails over to the other host.
   - On `5xx`, timeout, or connection error, tries the next host. Checks embedded `chart.error` payloads.
5. **Data transformation & business logic:**
   - Parses timestamps into a timezone-aware pandas `DatetimeIndex` (using exchange timezone from chart metadata), builds numeric `Open/High/Low/Close/Volume` DataFrame, drops NaN rows.
   - Route computes derived fields (price change from `regularMarketChangePercent`, `previousClose`, sector/industry via `symbol_search_info` which caches profile metadata for 30 minutes, technical indicators, recommendation score, or sentiment scores).
   - Returns `jsonify(...)` with `"demo": False`.
6. **Response post-processing:**
   - `_compute_and_cache` caches the JSON body **only if `status == 200` and `body.get("demo")` is falsy**. Demo fallback responses are deliberately **never** cached so real Yahoo data can recover on the very next request.
   - Attaches `X-Cache: MISS` and `Cache-Control`.
   - `@app.after_request compress_response` gzips JSON bodies **larger than 1,024 bytes** when the client sent `Accept-Encoding: gzip` (`compresslevel=5`), setting `Content-Encoding: gzip` and `Vary: Accept-Encoding`.
7. **Parallel fan-out routes:**
   - `/api/compare` runs `fetch_one` concurrently in a `ThreadPoolExecutor(max_workers=min(5, len(tickers)))`.
   - `/api/market/pulse` fetches all 8 fixed quotes concurrently with `ThreadPoolExecutor(max_workers=8)`.

---

## 5. How Database and Storage Operations Work

**StockPulse does not connect to a database server** (no PostgreSQL, MySQL, MongoDB, or SQLite). There are no database connection strings, ORMs, migrations, or schema files.

### 5.1 Server-side in-memory stores (ephemeral, per worker process)

| Store | Key format | TTL / limit | Purpose |
|---|---|---|---|
| `_CACHE` (response cache) | `path?query` | Per-route TTL (45–600 s), max ~500 entries | Caches final JSON responses; skips `demo: True` |
| `_DF_CACHE` (OHLCV DataFrames) | `SYM|interval|period` | 90 s, max 250 entries (LRU-ish eviction of oldest) | Avoids refetching/re-parsing price history; supports period slicing |
| `_SEARCH_CACHE` (symbol profile) | `SYM` | 30 minutes (`1800` s) | Caches company name, sector, industry, exchange from Yahoo search |
| `_HOST_COOLDOWN` | Yahoo hostname | 45 s on HTTP 429 | Rate-limit backoff and automatic host failover |

- Every store is guarded by a `threading.Lock` for thread safety.
- Data is lost when the Python process restarts, and with Gunicorn (`--workers 2`), each worker maintains its own independent in-memory cache.

### 5.2 Browser `localStorage` (client-side persistence)

| Key | Written by | Contents | Notes |
|---|---|---|---|
| `stock_recent_tickers` | `SearchBar.jsx` (`addRecent`) | JSON array of up to 8 `{ symbol, name, ... }` items | Powers the "Recent" dropdown when focusing an empty search box. |
| `users` | `Register.jsx` / `Login.jsx` **(unmounted prototype components)** | JSON array of user objects with plaintext `password` | Not used by the running app because these components are not mounted in `App.jsx`. Do **not** use in production. |

---

## 6. Authentication and Authorization

### 6.1 What is active in the running application
- **None.** There is no login wall, no session cookie, no JWT, and no user roles.
- Every `/api/*` endpoint can be called directly by any HTTP client.
- Cross-origin browser access is controlled by **CORS** (`ALLOWED_ORIGINS` environment variable in production), which is a browser security boundary, not user authentication.

### 6.2 Prototype components in the repository (not mounted)
- `frontend/src/components/Login.jsx` and `Register.jsx` (styled by `Auth.css`) exist in source control but are **not imported or rendered in `App.jsx`**.
- How they are written if mounted manually:
  - `Register.jsx` validates username (`^[a-zA-Z0-9_]{3,}$`), email format, 10-digit Indian mobile (`^[6-9]\d{9}$`), and password length (≥ 6), then appends the plaintext form object to `localStorage['users']`.
  - `Login.jsx` checks `email` and `password` against `localStorage['users']` and calls `onLoginSuccess(user)` on match.
- Because there are no `/api/login` or `/api/register` backend routes, this mechanism cannot protect any API endpoint.

---

## 7. How the Application Handles Errors and Responses

StockPulse uses a **layered fallback strategy**: upstream failure should degrade gracefully rather than crash the UI.

### 7.1 Upstream (Yahoo Finance) failure → deterministic demo fallback

| Endpoint | Upstream call fails or data invalid | Fallback behavior | Response marker |
|---|---|---|---|
| `/api/search` | Yahoo search throws | Filters built-in `MOCK_STOCKS` list by symbol/name | `results` list (may be empty) |
| `/api/stock/<ticker>` | `get_history` fails or all `Close` values are NaN | `generate_demo_history(ticker, period)` | `demo: true` |
| `/api/indicators/<ticker>` | Fewer than 5 closes / history error | Computes indicators on `generate_demo_history` series | `demo: true` |
| `/api/predict/<ticker>` | History error or empty close series | Uses demo close series for forecast generator | `demo: true` |
| `/api/sentiment/<ticker>` | No news or search error | `generate_demo_news(ticker)` with rule-based scores | `demo: true` |
| `/api/recommend/<ticker>` | Fewer than 20 closes / history error | Scores demo close & volume series | `demo: true` |
| `/api/compare` | Individual ticker history fails | Fallback applied per ticker (`fetch_one` catches exceptions individually) | Per-stock `demo` flag + top-level `demo` (any) |
| `/api/market/pulse` | Individual quote fails | Deterministic base-price offset for that quote | Per-quote `demo` flag + top-level `demo` |

- On the frontend, `demo: true` payloads are cached for **at most 20 seconds** (`api.js`), and the UI displays a **"Demo Data"** badge on the chart header.
- Real upstream JSON responses include `"demo": false`.

### 7.2 Hard errors and HTTP status codes
- `400 Bad Request`: `/api/compare` with an empty/missing `tickers` query parameter returns `{"error": "No tickers provided"}`.
- `500 Internal Server Error`: unhandled failure in `/api/compare` returns `{"error": "<message>"}`.
- Invalid `days` on `/api/predict/<ticker>`: non-integer values fall back to `30`; integers are clamped to `[1, 90]`.
- Invalid `period` on stock history: coerced to `'1y'` by `get_history`.

### 7.3 Response integrity & serialization safety
- `CleanJSONProvider` recursively converts non-finite floats (`NaN`, `inf`, `-inf`) to JSON `null` via `_clean_floats` and serializes with `allow_nan=False`, preventing invalid JSON that breaks JavaScript `JSON.parse`.
- `safe_json()` also sanitizes indicator floats before list serialization (warm-up NaN values become `null`, and Recharts gaps handle `null` cleanly).
- `compress_response` only compresses when gzip actually reduces size.

### 7.4 Frontend error handling
1. **Axios layer:** 30-second timeout; HTTP 4xx/5xx or network errors reject the promise.
2. **`useAsyncResource`:** Catches rejection and stores `{ status: 'error', error }` while retaining previously loaded data for the same ticker (`prev.scope === scope`).
3. **Inline error banner:** `App.jsx` renders an accessible `role="alert"` `.error-banner` with ticker context and backend URL guidance when `stockRes.error` is set. Users can click manual refresh (`RefreshControl`) to invalidate cache and retry.
4. **Graceful module fallbacks:**
   - `ComparisonView` keeps previously loaded comparison data visible on transient errors.
   - `StockLogo` falls back to a deterministic gradient monogram badge on image `onError` and remembers failures for the session so broken logo URLs are not re-requested repeatedly.
   - `LazyImage` displays an icon gradient fallback if a photo fails to load.
5. **React Error Boundary (`ErrorBoundary.jsx`):** Wraps `<main className="app-main">`. If any child component throws during render, React unmounts that subtree into a friendly "Workspace couldn't be displayed" recovery card with a **Try again** button, while the header, search bar, and footer remain interactive.
6. **Reduced-motion accessibility:** Users with `prefers-reduced-motion: reduce` get near-instant transitions so animations never cause discomfort or block content visibility.
