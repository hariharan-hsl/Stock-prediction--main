# Folder and File Structure — StockPulse

This document lists the actual project structure and explains the purpose of **every important folder and file** in the repository.

> **Excluded from tree for readability:** `.git/`, `node_modules/`, `dist/`, `__pycache__/`, `backend/.venv/` (legacy virtual environment, not needed for development), and `backend/.venv-local/` (local Python virtual environment). Neither virtual environment should be edited by hand; `.gitignore` ignores both.

---

## 1. Complete Directory Tree

```text
Stock-prediction--main/
│
├── README.md                          # Main project documentation (overview, features, setup, API, screenshots)
├── .gitignore                         # Root Git ignore rules (secrets, virtualenvs, bytecode, node_modules, dist)
├── opencode.json                      # OpenCode AI tool config (GitHub remote MCP server via env var token)
├── render.yaml                        # Render Blueprint: backend web service, Gunicorn start command, health check
├── vercel.json                        # Vercel config: Vite framework, build command, output dir, env placeholder
├── COMMIT_MESSAGE.txt                 # Notes saved from the Render + Vercel deployment preparation commit
│
├── docs/                              # Technical documentation set
│   ├── PROJECT_WORKFLOW.md            # Step-by-step startup, user flow, data flow, caching, error handling
│   ├── FOLDER_STRUCTURE.md            # This file — every folder and file explained
│   ├── ARCHITECTURE.md                # System architecture, component layers, caching & concurrency design
│   └── SETUP_GUIDE.md                 # Detailed prerequisites, installation, env vars, running, troubleshooting
│
├── screenshots/                       # Real screenshots captured from the running application (1440×1000 PNG)
│   ├── 01-home-landing-page.png
│   ├── 02-market-pulse-live-quotes.png
│   ├── 03-dashboard-overview.png
│   ├── 04-stock-search-company-logo.png
│   ├── 05-loading-logo-indicator.png
│   ├── 06-sentiment-analysis-news.png
│   ├── 07-predictions-forecast-module.png
│   ├── 08-compare-stocks-module.png
│   └── 09-methodology-analysis-section.png
│
├── backend/                           # Flask REST API service
│   ├── app.py                         # Single-module Flask application (routes, cache, Yahoo HTTP engine, analytics)
│   ├── requirements.txt               # Pinned Python package dependencies (Flask, pandas, numpy, etc.)
│   ├── .env.example                   # Template for backend environment variables (PORT, ALLOWED_ORIGINS)
│   ├── .gitignore                     # Backend ignore rules (e.g., .env, .venv-local/)
│   └── __pycache__/                   # Python bytecode cache (generated automatically, ignored by .gitignore)
│
└── frontend/                          # React + Vite single-page application
    ├── index.html                     # HTML entry: meta/fonts, CDN preconnects, inline #boot-splash, #root
    ├── package.json                   # npm scripts (dev, build, lint, preview) and dependency versions
    ├── package-lock.json              # Exact locked npm dependency tree for reproducible installs
    ├── vite.config.js                 # Vite config: React plugin, host/port, /api proxy, manualChunks build split
    ├── eslint.config.js               # ESLint 9 flat config (JS, React Hooks, React Refresh rules)
    ├── .env.example                   # Template for frontend env var (VITE_API_URL)
    ├── .gitignore                     # Frontend ignore rules (node_modules, dist, local env files)
    ├── README.md                      # Frontend-specific README pointing to root docs and local scripts
    │
    ├── public/                        # Static assets served at site root without bundler transformation
    │   ├── favicon.svg                # Browser tab icon referenced by index.html
    │   └── icons.svg                  # Static SVG icon sprite asset
    │
    └── src/                           # Application source code (bundled by Vite)
        ├── main.jsx                   # React root mount (<StrictMode><App/></StrictMode>) + boot splash removal
        ├── App.jsx                    # Root component: hash ticker state, tabs, useAsyncResource, header/footer
        ├── index.css                  # Global design tokens, CSS variables, glass-card utility, animations, a11y
        ├── App.css                    # Layout styles for header, context bar, tabs, overview grid, footer, error banner
        │
        ├── assets/                    # Bundled image/SVG assets imported or shipped with template
        │   ├── hero.png               # Bundled hero image asset
        │   ├── react.svg              # React logo asset
        │   └── vite.svg               # Vite logo asset
        │
        ├── services/
        │   └── api.js                 # Axios client, TTL cache, in-flight dedupe, concurrency limiter, API functions
        │
        └── components/                # UI components (one .jsx per component, most with matching .css)
            ├── WelcomeHero.jsx        # Landing page: hero CTA, ticker chips, features, workflow, FAQ, disclaimer
            ├── WelcomeHero.css        # Landing page styles and responsive grid layouts
            ├── MarketPulse.jsx        # Live market ticker tape and 8 index/tech quote cards (45s polling)
            ├── MarketPulse.css        # Marquee tape animation and quote card grid styles
            ├── SearchBar.jsx          # Ticker search with debounce, keyboard nav, race guard, logo containers
            ├── SearchBar.css          # Search input, dropdown, featured top-match company container styles
            ├── StockLogo.jsx          # Company logo image with session caching and monogram fallback
            ├── StockLogo.css          # Logo frame, shimmer, fade-in, .company-logo-container tile styles
            ├── StockChart.jsx         # Main OHLCV chart (candlestick/line), overlays, period buttons, meta grid
            ├── StockChart.css         # Chart header, brand row, controls, meta grid, custom tooltip styles
            ├── IndicatorSelector.jsx  # Toggle pills for SMA, EMA, RSI, MACD, Bollinger indicators
            ├── IndicatorSelector.css  # Indicator pill toggle styles
            ├── IndicatorCharts.jsx    # Memoized RSI and MACD sub-charts (lazy-loaded on Overview)
            ├── IndicatorCharts.css    # Indicator sub-chart card and legend styles
            ├── PredictionPanel.jsx    # Memoized 30-day forecast panel with BiLSTM/BiGRU bands and cards
            ├── PredictionPanel.css    # Forecast cards, legend, and loading box styles
            ├── SentimentPanel.jsx     # Memoized sentiment gauge, score summary, and scrollable news feed
            ├── SentimentPanel.css     # Sentiment meter, news cards with thumbnails, hover lift styles
            ├── ComparisonView.jsx     # Multi-ticker comparison chart, normalized view, stats table, refresh UI
            ├── ComparisonView.css     # Ticker chips, mode/period toggles, chart, syncing pill, stats table
            ├── RecommendationBadge.jsx# BUY/HOLD/SELL badge, confidence bar, and signal rationale list
            ├── RecommendationBadge.css# Recommendation card, confidence meter, rationale list styles
            ├── RefreshControl.jsx     # Manual refresh button and auto-refresh interval selector (Off–5m)
            ├── RefreshControl.css     # Refresh control button group and countdown styles
            ├── LoadingLogo.jsx        # Branded animated SVG loading indicator (ECG trace + orbit + halo)
            ├── LoadingLogo.css        # GPU-only LoadingLogo animations, sm/md/lg sizes, reduced-motion rules
            ├── LazyImage.jsx          # IntersectionObserver lazy image with fixed aspect ratio and fallback
            ├── LazyImage.css          # LazyImage shimmer placeholder, fade-in, and fallback styling
            ├── MethodologySection.jsx # Educational explanation cards tailored to active ticker & sector
            ├── MethodologySection.css # Methodology banner, 3-card grid, and risk note styles
            ├── ErrorBoundary.jsx      # React class error boundary isolating render crashes to workspace card
            ├── ErrorBoundary.css      # Error recovery card layout, icon, and retry button styles
            ├── Login.jsx              # STANDALONE PROTOTYPE (not mounted in App.jsx): localStorage login form
            ├── Register.jsx           # STANDALONE PROTOTYPE (not mounted in App.jsx): localStorage signup form
            └── Auth.css               # Styles for the standalone Login/Register prototype forms
```

---

## 2. Root-Level Files Explained

| File | Purpose | Important notes |
|---|---|---|
| `README.md` | Primary GitHub repository landing document: overview, objectives, features, stack, architecture summary, structure, setup, API reference, screenshots, workflow summary, troubleshooting, future enhancements, author. | Uses relative paths (`screenshots/...`, `docs/...`) so links work on GitHub. |
| `.gitignore` | Prevents committing secrets (`.env*`, `*.local`), Python virtualenvs (`.venv/`, `.venv-local/`, `venv/`) and bytecode, `node_modules/`, `dist/`, logs, and editor/OS files. | Explicitly un-ignores `.env.example` files (`!.env.example`) so templates are tracked. Does not ignore `opencode.json`. |
| `opencode.json` | Configuration for the OpenCode AI coding tool (V2 schema `mcp.servers.github` pointing to `https://api.githubcopilot.com/mcp/`). | Uses `{env:GITHUB_PERSONAL_ACCESS_TOKEN}` variable substitution — **never paste a literal token into this file**. Has zero effect on the running web app. |
| `render.yaml` | Render infrastructure Blueprint for `stock-prediction-backend` Python web service in `oregon` with `PYTHON_VERSION=3.12.10`, Gunicorn `2` workers / `4` threads (`120s` timeout), and `/api/health` health check. | Comment notes: set **Root Directory** to `backend` in the Render dashboard. `ALLOWED_ORIGINS` is `sync: false` (set in dashboard). |
| `vercel.json` | Vercel deployment configuration (`framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`, `installCommand: "npm install"`, `regions: ["iad1"]`). | Contains a placeholder `VITE_API_URL` (`https://your-backend.onrender.com/api`) — replace with the real backend URL in Vercel settings. |
| `COMMIT_MESSAGE.txt` | Plain-text commit message draft saved during deployment preparation (documenting `PORT`, `ALLOWED_ORIGINS`, `VITE_API_URL`, `.gitignore`, `.env.example`, `render.yaml`, `vercel.json`). | Historical reference file; not used by any build script. |
| Project docs & slides (`Hari-stock -market.pdf`, `stock market Raak.docx`, `stock-proposed-paper.docx`, `stock_market-update (1).pptx`) | Academic/paper drafts and presentation materials related to the stock prediction project. | Binary documents tracked in Git; not required to build or run the application. |

---

## 3. Backend Files Explained (`backend/`)

| File | Responsibility | Key contents / design notes |
|---|---|---|
| `app.py` (1,285 lines) | Entire Flask backend: API routes, CORS, response caching, gzip, OHLCV DataFrame caching, Yahoo HTTP transport, technical indicators, recommendation scoring, sentiment scoring, prediction generator, and demo fallbacks. | Runs standalone via `if __name__ == "__main__": app.run(...)` on `0.0.0.0:$PORT` (default `5000`, `threaded=True`, `debug=False`). Exports `app` for Gunicorn (`app:app`). |
| `requirements.txt` | Pinned Python dependencies: `flask==3.1.0`, `flask-cors==5.0.1`, `yfinance==0.2.54`, `pandas==2.2.3`, `numpy==1.26.4`, `textblob==0.18.0`, `vaderSentiment==3.3.2`, `feedparser==6.0.11`, `scikit-learn==1.6.1`, `tensorflow==2.18.0`, `gunicorn==23.0.0`. | Note: `requests` (used directly in `app.py`) is installed transitively via `yfinance`. TensorFlow, scikit-learn, TextBlob, VADER, and feedparser are declared dependencies but are **not currently imported** by `app.py` (reserved for future model/sentiment integration). |
| `.env.example` | Documents `PORT=5000` and `ALLOWED_ORIGINS` for deployment. | Flask does **not** auto-load `.env` files (no `python-dotenv`); set variables in your shell or hosting platform dashboard. |
| `.gitignore` | Backend-specific ignore rules (`.venv-local/` and local env files). | Keeps local virtualenvs out of Git. |
| `__pycache__/` | Auto-generated `.pyc` bytecode cache produced when Python imports `app.py`. | Safe to delete locally; ignored by `.gitignore`. |
| `.venv/` (legacy, present locally) | Old virtual environment directory that exists locally and has historical Git-tracked files. | **Do not use it** (it is broken/stale). Use `.venv-local/` as described in `docs/SETUP_GUIDE.md`. Its unstaged deletions/changes should never be committed as part of feature or docs commits. |
| `.venv-local/` (local dev) | Clean local Python 3.12 virtual environment used to run `app.py` on Windows. | Created via `python -m venv .venv-local`; ignored by Git. |

---

## 4. Frontend Configuration & Static Files (`frontend/`)

| File / Folder | Responsibility | Key details |
|---|---|---|
| `package.json` | Declares package metadata (`"type": "module"`), scripts, and dependencies. | Scripts: `npm run dev` (`vite`), `npm run build` (`vite build`), `npm run lint` (`eslint .`), `npm run preview` (`vite preview`). Dependencies: `react`, `react-dom`, `axios`, `recharts`, `react-icons`. Dev dependencies: `vite`, `@vitejs/plugin-react`, `eslint` + plugins. |
| `package-lock.json` | Locks exact resolved versions of all npm packages and transitive dependencies. | Always commit when dependencies change; enables `npm ci`. |
| `vite.config.js` | Vite configuration. | `server.host: true`, `server.port: 5173`, `server.proxy['/api']` → `http://127.0.0.1:5000` (`changeOrigin: true`); `build.target: 'es2020'`, `cssCodeSplit: true`, `manualChunks` for `charts-vendor`, `react-vendor`, `icons-vendor`, `vendor`. |
| `eslint.config.js` | ESLint 9 flat configuration. | Enables recommended JS rules, `react-hooks` rules (including purity and `set-state-in-effect` checks), and `react-refresh` rules for React components. |
| `index.html` | Browser HTML entry point. | Loads fonts and favicon, preconnects to image CDNs, embeds inline `#boot-splash` CSS/SVG for instant visual feedback, mounts `<div id="root">`, and loads `/src/main.jsx`. |
| `.env.example` | Template for `VITE_API_URL` (e.g., `http://127.0.0.1:5000/api`). | Copy to `.env.local` for local overrides (gitignored). |
| `.gitignore` | Frontend-specific ignore patterns (`node_modules`, `dist`, logs, `.env*` local files). | Keeps build output and dependencies untracked. |
| `README.md` | Short frontend-specific entry doc pointing to root `README.md` and `docs/SETUP_GUIDE.md`, listing frontend-only commands. | Replaces the default Vite starter template text. |
| `public/favicon.svg` | Static favicon served at `/favicon.svg`. | Referenced directly by `index.html`. |
| `public/icons.svg` | Static SVG sprite asset. | Served unmodified at `/icons.svg`. |

---

## 5. Frontend Source Files Explained (`frontend/src/`)

### 5.1 Root source files and assets
| File | Explanation |
|---|---|
| `main.jsx` | Entry JavaScript module: renders `<App />` inside `<StrictMode>` with `createRoot`, imports `./index.css`, and smoothly fades out and removes `#boot-splash` after the first two animation frames (`transitionend` + 700 ms safety timeout). |
| `App.jsx` | The application shell and state coordinator. Contains `getInitialTicker()` (hash parsing), `useAsyncResource()` (cancellable, tab-scoped data fetching hook), `SectionFallback` (LoadingLogo fallback), `preloadMap` (lazy chunk prefetch on hover/focus), `BackendStatus` (health polling with visibility awareness), and `App` (header, search, context bar with company logo container, tabs, tab-scoped lazy panels, `MethodologySection`, footer, `ErrorBoundary` wrapper). |
| `index.css` | Global CSS custom properties (colors, radii, shadows, transitions, fonts), reset rules, `.glass-card` and `.btn` shared styles, `.loading-container` utility, keyframes (`fadeInUp`, `spin`, `pulse-glow`), and global `prefers-reduced-motion` accessibility overrides. |
| `App.css` | Component-scoped layout CSS for `App.jsx`: sticky `.app-header` grid, `.logo-mark` (including `.is-syncing` pulse animation), `.context-bar` and `.context-logo-container`, `.tab-nav`/`.tab-btn`, `.overview-layout` two-column grid and responsive breakpoints, `.error-banner`, and `.app-footer`. |
| `assets/hero.png`, `assets/react.svg`, `assets/vite.svg` | Image assets in `src/assets`. Live Unsplash photography used in the UI is loaded remotely via `LazyImage` rather than bundled from these files. |
| `services/api.js` | The single network boundary for the frontend. Creates an Axios instance pointed at `VITE_API_URL` (default `http://127.0.0.1:5000/api`) with 30 s timeout. Implements TTL caching, in-flight Promise deduplication, a 4-at-a-time concurrency queue, and `invalidateApiCache`. Exports `searchTicker`, `getStockData`, `getIndicators`, `getPredictions`, `getSentiment`, `getRecommendation`, `compareStocks`, `getMarketPulse`, `healthCheck`, and default `api`. |

### 5.2 Components (`src/components/`)

#### Active, mounted components
| Component | Props (summary) | What it does | Mounted where |
|---|---|---|---|
| `WelcomeHero` | `onSelectTicker` | Landing experience when no ticker is selected: hero headline & CTA buttons, quick-pick ticker chips, floating stat cards with `LazyImage` Unsplash photography, live `MarketPulse`, feature cards, 3-step workflow with images, methodology concepts, FAQ, and educational risk disclaimer. | `App.jsx` when `ticker === ''` (lazy) |
| `MarketPulse` | `onSelect` | Scrolling ticker tape and grid of 8 live quote cards (`SPY`, `QQQ`, `DIA`, `NVDA`, `AAPL`, `MSFT`, `TSLA`, `AMZN`). Self-scheduled refresh (45 s interval, 6 s retry on failure) that pauses when browser tab is hidden; clicking a quote card selects that ticker. | Inside `WelcomeHero` |
| `SearchBar` | `onSelect`, `currentTicker` | Combobox search with 400 ms debounce, sequence-ID race protection, ArrowUp/ArrowDown/Enter/Escape keyboard support, ARIA roles, top-match company image banner with **View** button, logo containers on every item, recent-search history in `localStorage` (`stock_recent_tickers`, max 8), and current-ticker badge with logo. | `App.jsx` header |
| `StockLogo` | `symbol`, `name`, `size` | Loads FMP logo PNGs for US tickers (no `.` in symbol); shows shimmer then smooth fade-in; falls back to a deterministic gradient monogram on failure or non-US suffix; memoizes loaded/failed URL Sets across session and exports `memo`. | Search items, context bar, ticker badge, `StockChart` header |
| `StockChart` | `data`, `meta`, `period`, `onPeriodChange`, `indicators`, `demo` | Main Recharts `ComposedChart` with custom candlestick or line rendering, SMA/EMA/Bollinger overlays, volume bars, period selector (`1M`–`5Y`), chart-type toggle, price & change header with `StockLogo`, and metadata grid (falling back to Day High/Day Low when P/E or market cap are unavailable). Wrapped in `memo`. | Overview tab |
| `IndicatorSelector` | `active`, `onToggle` | Renders toggle buttons for indicator families (SMA, EMA, RSI, MACD, Bollinger) and reports toggled IDs up to `App.jsx`. | Overview tab (below main chart) |
| `IndicatorCharts` | `indicators`, `activeIndicators` | Renders RSI line chart (with 30/70 reference levels) and MACD chart (MACD line, signal line, histogram) when those indicator groups are active. Mount animations disabled; wrapped in `memo`. | Overview tab (lazy, `<Suspense>`) |
| `PredictionPanel` | `predictions`, `loading` | Displays 30-day (or N-day) forecast for BiLSTM and BiGRU series, last price summary, model metric cards (confidence, RMSE), and a `ComposedChart` with predicted lines plus `[lower, upper]` range `<Area>` confidence bands scaled via `allowDataOverflow` Y-domain. Shows `LoadingLogo` while loading; wrapped in `memo`. | Predictions tab (lazy) |
| `SentimentPanel` | `sentiment`, `loading` | Shows overall sentiment gauge and label (`Bullish`/`Neutral`/`Bearish`), news count, and news list with thumbnails (`LazyImage`/`<img>`), source, relative time (`timeAgo` handling clock skew by showing formatted dates for future timestamps), per-article sentiment label/score, and external link. Shows `LoadingLogo` while loading; wrapped in `memo`. | Sentiment tab (lazy) |
| `ComparisonView` | `currentTicker` | Normalized performance comparison chart and raw price option for up to 5 tickers (prefilled `[currentTicker, 'MSFT', 'NVDA']`), period selector, add/remove ticker chips, formatted tooltip and summary comparison table. Keeps previous chart visible with a syncing pill during refetches and uses `LoadingLogo` for initial loads. | Compare tab (lazy, `key={ticker}`) |
| `RecommendationBadge` | `recommendation`, `loading` | BUY / SELL / HOLD badge with icon, confidence percentage bar, numeric score vs. `maxScore`, indicator summary values, and 5-signal rationale list. Uses `LoadingLogo` while loading. | Overview sidebar |
| `RefreshControl` | `onRefresh`, `loading` | Manual refresh button (spinning icon while loading) and auto-refresh interval selector (`Off`, `15s`, `30s`, `1m`, `5m`) with pause/resume and visible countdown. Resets countdown in event handlers to comply with hook rules. | `App.jsx` header right |
| `LoadingLogo` | `label`, `sublabel`, `size` (`sm`/`md`/`lg`), `brand`, `className` | Reusable memoized SVG loader with unique gradient IDs via `useId`, orbiting ring, self-drawing ECG trace, breathing halo, shimmer brand text, and bouncing dots. Uses `role="status"` and GPU-only animations with reduced-motion support. | Boot/suspense fallbacks, panel loading states |
| `LazyImage` | `src`, `alt`, `aspectRatio`, `icon`, `label`, `overlay` | Defers loading until within `IntersectionObserver` root margin, uses native `loading="lazy"` + `decoding="async"`, reserves aspect ratio to prevent CLS, shows shimmer and icon fallback on error. | `WelcomeHero`, `MethodologySection` |
| `MethodologySection` | `meta`, `ticker` | Educational section with lazy-loaded banner image (`LazyImage`), heading with ticker/sector, 3 explainer cards (Price & Indicators (Overview), Forecast Bands (Predictions), News Sentiment (Sentiment Tab)), and a risk note tailored to the active ticker. | Below tab content in `App.jsx` (lazy) |
| `ErrorBoundary` | `label`, `minHeight`, `onReset`, `children` | Class component implementing `getDerivedStateFromError` and `handleReset`. Displays an alert card with "Try again" button so render errors never blank the whole page. | Wraps `<main className="app-main">` in `App.jsx` |

#### Standalone prototype components (present in source, **not mounted**)
| File | Explanation |
|---|---|
| `Login.jsx` | Email + password form with client-side check against `localStorage['users']`. Calls `onLoginSuccess(user)` and `onNavigate('register')` props. **Not imported in `App.jsx`**; unreachable in the live UI. Stores/compares plaintext passwords in `localStorage` — prototype only, not production-secure. |
| `Register.jsx` | Username, email, phone, password form with regex validation rules, duplicate-email check against `localStorage['users']`, and `onNavigate('login')` link. **Not imported in `App.jsx`**; unreachable in the live UI. |
| `Auth.css` | Card, input-with-icon, error message, submit button, and switch-link styles shared by `Login.jsx` and `Register.jsx`. |

---

## 6. Folders to Know About (Generated / Non-Source)

| Folder | Status | Explanation |
|---|---|---|
| `docs/` | Tracked (new) | Holds the four detailed Markdown guides (`PROJECT_WORKFLOW.md`, `FOLDER_STRUCTURE.md`, `ARCHITECTURE.md`, `SETUP_GUIDE.md`). |
| `screenshots/` | Tracked (new) | Holds the 9 real application PNG screenshots referenced in `README.md`. |
| `node_modules/` (`frontend/`) | Ignored | Installed npm packages (`npm install` regenerates from `package.json` / `package-lock.json`). Never commit. |
| `dist/` (`frontend/`) | Ignored | Production static build produced by `npm run build`. This is the folder Vercel serves (`outputDirectory: "dist"`). |
| `backend/.venv-local/` | Ignored | Local Python virtual environment with installed packages. Activate its interpreter to run Flask locally. |
| `backend/.venv/` | Legacy (partially tracked historically) | Old broken environment. Leave out of new commits. |
| `.playwright-mcp/` | Untracked local tooling artifact | Browser automation session logs created during automated UI testing. Not part of the application. |
