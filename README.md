# StockPulse — AI Stock Market Intelligence Dashboard

StockPulse is a full-stack web application that gives a dark-glass dashboard for researching stocks. It combines live market data from Yahoo Finance with technical indicators, a BUY/SELL/HOLD recommendation, simulated BiLSTM/BiGRU forecast panels, news sentiment analysis, and multi-stock comparison.

This repository contains:

- `frontend/` — React 19 + Vite 8 single-page application (chart UI, search, panels).
- `backend/` — Flask REST API (data fetching, technical analysis, sentiment, recommendations).
- `docs/` — detailed documentation (`PROJECT_WORKFLOW.md`, `FOLDER_STRUCTURE.md`, `ARCHITECTURE.md`, `SETUP_GUIDE.md`).
- `screenshots/` — real screenshots captured from the running application.

> **Scope notes (important):**
> - StockPulse does **not** use a database.
> - The running application has **no authentication**. Prototype `Login` / `Register` components exist in the source (`frontend/src/components/Login.jsx`, `Register.jsx`) but are **not mounted** in the app; they are localStorage-based prototypes only.

---

## Table of Contents

1. [Overview](#overview)
2. [Description and Objectives](#description-and-objectives)
3. [Key Features and Functionalities](#key-features-and-functionalities)
4. [Technologies and Tools](#technologies-and-tools)
5. [System Architecture Overview](#system-architecture-overview)
6. [Project Folder Structure](#project-folder-structure)
7. [Installation and Setup](#installation-and-setup)
8. [Prerequisites and Dependencies](#prerequisites-and-dependencies)
9. [Environment Variable Configuration](#environment-variable-configuration)
10. [How to Run the Project Locally](#how-to-run-the-project-locally)
11. [Application Workflow](#application-workflow)
12. [API Documentation](#api-documentation)
13. [Database Configuration](#database-configuration)
14. [Screenshots](#screenshots)
15. [Common Errors and Troubleshooting](#common-errors-and-troubleshooting)
16. [Future Enhancements](#future-enhancements)
17. [Author](#author)

---

## Overview

StockPulse is a two-tier application:

- **Presentation tier** (`frontend/`): a React 19 + Vite 8 SPA with lazy-loaded panels, custom SVG charts (Recharts), search with debouncing and company-logo containers, and a dark glassmorphism UI with loading states and an error boundary.
- **API tier** (`backend/`): a Flask 3.1 REST API that fetches OHLCV history, quote metadata, search results, and news from Yahoo Finance, computes technical indicators, a 5-signal recommendation, a rule-based sentiment score, and simulated forecast series.

Data flow: the frontend calls the backend through an Axios client with a TTL cache, in-flight deduplication, and a concurrency limiter (max 4 simultaneous requests). The backend caches responses, OHLCV DataFrames, and symbol metadata in memory, and degrades to deterministic demo data when Yahoo Finance is unreachable. All screens were captured from the live running app (Vite dev server on port 5173).

Further documentation lives in the `docs/` folder:

- [docs/PROJECT_WORKFLOW.md](docs/PROJECT_WORKFLOW.md) — step-by-step startup, user interaction, data flow, request processing, database/storage operations, auth status, and error handling.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — system architecture, component layers, caching hierarchy, concurrency model, deployment topology.
- [docs/FOLDER_STRUCTURE.md](docs/FOLDER_STRUCTURE.md) — every folder and file explained.
- [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) — prerequisites, installation, environment variables, running, production builds, deployment, troubleshooting.

---

## Description and Objectives

### Description

StockPulse is an educational analytics platform that combines:

- **Live market data** from Yahoo Finance (quotes, OHLCV history, search, news).
- **Technical analysis** overlays: SMA, EMA, RSI (14-period), MACD, and Bollinger Bands.
- **A rule-based recommendation** (BUY/SELL/HOLD) driven by a 5-signal vote with confidence and rationale.
- **Forecast panels** labeled BiLSTM/BiGRU with predicted values, upper/lower uncertainty bands, confidence, and RMSE.
- **Sentiment analysis** of news headlines (positive/negative keyword scoring with overall Bullish/Neutral/Bearish labels).
- **Multi-stock comparison** (up to 5 tickers, price or normalized view).
- **Live market pulse** (8 index/ETF/tech quotes, auto-refresh every 45 s).

When Yahoo Finance is unreachable or returns invalid data, the backend substitutes deterministic demo data (marked with `"demo": true`); the UI shows a "Demo Data" indication.

### Objectives

- Provide a fast, interactive, responsive dashboard with lazy-loaded panels so the initial bundle stays lean.
- Minimize redundant network calls via client-side TTL caching, in-flight deduplication, and a 4-request concurrency limit, plus server-side response/DataFrame caching with single-flight locking.
- Make every screen resilient: loading states, error boundaries, graceful demo fallbacks, and non-destructive loading (previous data stays visible while new data loads).
- Document the project thoroughly for GitHub, submissions, and portfolio review.

---

## Key Features and Functionalities

| # | Capability | Where | Backend endpoint / mechanism |
|---|---|---|---|
| 1 | Global search with debounced input, keyboard navigation, recent searches, and company logo containers | `frontend/src/components/SearchBar.jsx` | `GET /api/search?q=...` (server TTL 600 s) |
| 2 | Live market pulse: scrolling ticker tape + 8 quote cards (SPY, QQQ, DIA, NVDA, AAPL, MSFT, TSLA, AMZN); auto-refresh every 45 s, pauses when the tab is hidden | `frontend/src/components/MarketPulse.jsx` | `GET /api/market/pulse` (TTL 45 s) |
| 3 | Stock dashboard: OHLCV price chart (candlestick/line toggle), period selector (1M–5Y), metadata grid | `frontend/src/components/StockChart.jsx` | `GET /api/stock/<ticker>?period=&interval=` (TTL 120 s) |
| 4 | Technical indicator overlays and sub-charts: SMA, EMA, RSI (14), MACD (12/26/9), Bollinger (20, 2σ); RSI reference lines at 30/50/70 | `frontend/src/components/IndicatorSelector.jsx`, `IndicatorCharts.jsx` | `GET /api/indicators/<ticker>?period=&indicators=` (TTL 120 s) |
| 5 | BUY/SELL/HOLD recommendation with confidence, score, and per-signal rationale | `frontend/src/components/RecommendationBadge.jsx` | `GET /api/recommend/<ticker>` (TTL 180 s) |
| 6 | BiLSTM/BiGRU forecast panels: predicted values, upper/lower uncertainty bands, confidence, RMSE | `frontend/src/components/PredictionPanel.jsx` | `GET /api/predict/<ticker>?days=` (TTL 300 s) |
| 7 | News sentiment: overall sentiment label, per-article sentiment, thumbnails, source, link | `frontend/src/components/SentimentPanel.jsx` | `GET /api/sentiment/<ticker>` (TTL 300 s) |
| 8 | Multi-stock comparison: up to 5 tickers, price or normalized view, comparison table | `frontend/src/components/ComparisonView.jsx` | `GET /api/compare?tickers=&period=` (TTL 120 s) |
| 9 | Manual and automatic refresh (Off, 15s, 30s, 1m, 5m) with countdown | `frontend/src/components/RefreshControl.jsx` | any (clears frontend cache via `invalidateApiCache`) |
| 10 | Methodology and educational sections (workflow steps, FAQ, explainer cards, risk note) | `WelcomeHero.jsx`, `MethodologySection.jsx` | — |
| 11 | Loading states, branded loaders, and a React error boundary that contains render crashes | `LoadingLogo.jsx`, `ErrorBoundary.jsx` | — |

Honest implementation note: the forecast "models" are simulated (seeded Gaussian noise anchored to the latest close, with trend and fixed percentage bands). The docstring in `backend/app.py` states that these must be replaced with actual trained model inference in production. Sentiment uses a deterministic keyword-lexicon scorer.

---

## Technologies and Tools

| Layer | Technology | Version / notes |
|---|---|---|
| Frontend UI library | React | ^19.2.4 |
| Frontend build tool | Vite | ^8.0.1 (requires Node 20.19+ or 22.12+) |
| React plugin | @vitejs/plugin-react | ^6.0.1 (uses Oxc) |
| Charts | Recharts | ^3.8.1 (with d3/victory-vendor manual chunks) |
| HTTP client | axios | ^1.14.0 |
| Icons | react-icons | ^5.6.0 |
| Backend framework | Flask | 3.1.0 |
| Backend CORS | flask-cors | 5.0.1 |
| Data fetching (declared) | yfinance | 0.2.54 (declared; direct HTTP calls to Yahoo are used for the hot paths) |
| Data processing | pandas, numpy | 2.2.3, 1.26.4 |
| HTTP transport | requests | via `yfinance`/`requests` imports in `app.py` |
| WSGI server | gunicorn | 23.0.0 (production) |
| Declared but not currently imported | textblob, vaderSentiment, feedparser, scikit-learn, tensorflow | reserved for future model/sentiment integration |
| Deployment | Render, Vercel | `render.yaml`, `vercel.json` |
| Browser automation (screenshots) | Playwright | used to capture the PNGs in `screenshots/` |

---

## System Architecture Overview

```text
Browser (React SPA, Vite dev server or built assets)
   │  HTTP GET /api/* (JSON, gzip)
   ▼
Flask API (backend/app.py) — routes, @cached single-flight cache, in-memory
  response cache, OHLCV DataFrame cache (90 s), symbol metadata cache (30 min),
  Yahoo host failover (query1/query2, 45 s 429 cooldown), gzip, CleanJSONProvider
   │  data
   ▼
Yahoo Finance (query1.finance.yahoo.com / query2.finance.yahoo.com)
   │  logos (FMP CDN), editorial photos (Unsplash), fonts (Google Fonts) — fetched
   ▼
React renders: charts, cards, news feed, prediction panels, comparison table
```

Highlights:

- **Frontend data layer** (`frontend/src/services/api.js`): single Axios instance, TTL memory cache (max 120 entries), in-flight Promise dedup, and a FIFO concurrency limiter (max 4 simultaneous requests). Demo payloads are cached for at most 20 s client-side.
- **Backend data layer**: `@cached(ttl)` response cache with per-key single-flight locks (max ~500 entries), per-key DataFrame locks, thread-local `requests.Session` pools, and period slicing from longer cached OHLCV windows.
- **Production**: Render runs Gunicorn (`2` workers × `4` threads, `--worker-class gthread`, 120 s timeout, health check `/api/health`); Vercel serves the Vite build.

Full details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Project Folder Structure

```text
Stock-prediction--main/
├── README.md
├── .gitignore
├── opencode.json
├── render.yaml
├── vercel.json
├── COMMIT_MESSAGE.txt
├── docs/
│   ├── PROJECT_WORKFLOW.md
│   ├── FOLDER_STRUCTURE.md
│   ├── ARCHITECTURE.md
│   └── SETUP_GUIDE.md
├── screenshots/            # 11 real PNG captures (see "Screenshots" below)
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   ├── .env.example
│   └── .gitignore
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── vite.config.js
│   ├── eslint.config.js
│   ├── .env.example
│   ├── README.md
│   ├── public/
│   │   ├── favicon.svg
│   │   └── icons.svg
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css
│       ├── App.css
│       ├── services/
│       │   └── api.js
│       ├── assets/
│       │   ├── hero.png
│       │   ├── react.svg
│       │   └── vite.svg
│       └── components/
│           ├── WelcomeHero.jsx/.css
│           ├── MarketPulse.jsx/.css
│           ├── SearchBar.jsx/.css
│           ├── StockLogo.jsx/.css
│           ├── StockChart.jsx/.css
│           ├── IndicatorSelector.jsx/.css
│           ├── IndicatorCharts.jsx/.css
│           ├── PredictionPanel.jsx/.css
│           ├── SentimentPanel.jsx/.css
│           ├── ComparisonView.jsx/.css
│           ├── RecommendationBadge.jsx/.css
│           ├── RefreshControl.jsx/.css
│           ├── LoadingLogo.jsx/.css
│           ├── LazyImage.jsx/.css
│           ├── MethodologySection.jsx/.css
│           ├── ErrorBoundary.jsx/.css
│           ├── Login.jsx / Register.jsx / Auth.css   # prototype auth (not mounted)
└── (academic docs: Hari-stock -market.pdf, stock market Raak.docx, stock-proposed-paper.docx, stock_market-update (1).pptx)
```

For the complete, file-by-file explanation, see [docs/FOLDER_STRUCTURE.md](docs/FOLDER_STRUCTURE.md).

---

## Installation and Setup

### Prerequisites

| Requirement | Version / notes |
|---|---|
| Python | 3.12 (64-bit recommended) |
| Node.js | 20.19+ or 22.12+ (required by Vite 8) |
| npm | 10+ |
| Git | any recent version |
| Internet access | for Yahoo Finance data and the first `npm install` |

### Dependencies

- Backend: `pip install -r backend/requirements.txt`
- Frontend: `npm install` (run inside `frontend/`)

See [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) for full, step-by-step instructions.

---

## Environment Variable Configuration

| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `PORT` | Backend | `5000` | Port for `python app.py` (Render sets it automatically). |
| `ALLOWED_ORIGINS` | Backend | *(unset: all origins allowed)* | Comma-separated allowed browser origins, e.g. `https://your-app.vercel.app`. Required in production. |
| `VITE_API_URL` | Frontend | `http://127.0.0.1:5000/api` | Base URL of the backend API. Use `/api` to go through the Vite dev proxy. |

Template files: `backend/.env.example`, `frontend/.env.example`. Note: the Flask backend does not auto-load `.env` files (no `python-dotenv`).

---

## How to Run the Project Locally

Backend (one terminal):

```bash
cd backend
py -3.12 -m venv .venv-local
backend\.venv-local\Scripts\activate
pip install -r requirements.txt
python app.py
```

Frontend (second terminal):

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Verify the backend with `http://127.0.0.1:5000/api/health` (returns `{"status": "ok", ...}`).

On Windows, use `npm.cmd` instead of `npm` if `npm` is not found. The Vite dev server proxies `/api` to `http://127.0.0.1:5000` (see `frontend/vite.config.js`); to use that proxy, set `VITE_API_URL=/api` in `frontend/.env.local`.

---

## Application Workflow

1. **Start** the Flask backend (`python app.py`) and the Vite frontend (`npm run dev`).
2. **Open** `http://localhost:5173` (landing page) or navigate to a hash such as `http://localhost:5173/#AAPL` (dashboard for that ticker).
3. **Interact**: use the search bar (debounced, keyboard navigation, recent searches), click ticker chips, switch tabs (Overview, Predictions, Sentiment, Compare), change the period (1M–5Y), toggle indicators (SMA, EMA, RSI, MACD, Bollinger), and use the refresh control (manual or 15s/30s/1m/5m auto).
4. **Data flow**: React state changes trigger `useAsyncResource` fetches through the API service layer (TTL cache → in-flight dedupe → concurrency-limited Axios calls). Requests reach Flask routes, which use the response cache (single-flight), in-memory OHLCV/quote caches, and Yahoo Finance HTTP (with host failover). Responses render into charts, cards, prediction bands, and the news feed.
5. **Errors**: upstream failures fall back to deterministic demo data (never cached server-side); request failures show an error banner while retaining previous data; render crashes are contained by the React Error Boundary.

Step-by-step detail: [docs/PROJECT_WORKFLOW.md](docs/PROJECT_WORKFLOW.md).

---

## API Documentation

Base URL (local): `http://127.0.0.1:5000/api`.

| Endpoint | Method | Query parameters | Server cache TTL | Response (summary) |
|---|---|---|---|---|
| `/api/search` | GET | `q` | 600 s | `{"results": [{symbol, name, exchange, type, currency}]}` (max 8) |
| `/api/stock/<ticker>` | GET | `period` (default `1y`), `interval` (default `1d`) | 120 s | `{"data": [{date, open, high, low, close, volume}], "meta": {...}, "demo": bool}` |
| `/api/indicators/<ticker>` | GET | `period` (default `1y`), `indicators` (comma list: `sma,ema,rsi,macd,bollinger`) | 120 s | `{"dates": [...], <series for requested indicators>, "demo": bool}` |
| `/api/predict/<ticker>` | GET | `days` (default 30, clamped 1–90) | 300 s | `{"dates": [...], bilstm: {...}, bigru: {...}, ticker, lastPrice, lastDate, demo}` |
| `/api/sentiment/<ticker>` | GET | none | 300 s | `{"ticker", "overallSentiment", "sentimentLabel", "newsCount", "news": [...], "demo"}` |
| `/api/recommend/<ticker>` | GET | none | 180 s | `{"ticker", "recommendation", "confidence", "score", "maxScore", "rationale", "currentPrice", "indicators", "demo"}` |
| `/api/compare` | GET | `tickers` (comma-separated, max 5), `period` (default `1y`) | 120 s | `{"tickers": [...], "period": ..., "stocks": [...], "demo": ...}`; `400` if no tickers |
| `/api/market/pulse` | GET | none | 45 s | `{"updatedAt", "quotes": [{symbol, label, price, change, changePercent, demo}], "demo"}` |
| `/api/health` | GET | none | none | `{"status": "ok", "timestamp", "cache": {...}}` |

Example requests:

```bash
curl "http://127.0.0.1:5000/api/search?q=tesla"
curl "http://127.0.0.1:5000/api/stock/AAPL?period=1y"
curl "http://127.0.0.1:5000/api/recommend/AAPL"
curl "http://127.0.0.1:5000/api/compare?tickers=AAPL,MSFT,TSLA"
curl "http://127.0.0.1:5000/api/health"
```

Example responses:

```json
// GET /api/search?q=tesla
{
  "results": [
    { "symbol": "TSLA", "name": "Tesla, Inc.", "exchange": "NASDAQ", "type": "EQUITY", "currency": "USD" }
  ]
}
```

```json
// GET /api/health
{
  "status": "ok",
  "timestamp": "2026-12-30T12:00:00.000000",
  "cache": { "entries": 12, "dfEntries": 5, "hits": 3, "misses": 9 }
}
```

Response behavior notes:

- `X-Cache: HIT` / `X-Cache: MISS` headers report cache state; `Cache-Control: public, max-age=<min(ttl, 60)>` is set.
- JSON bodies larger than 1,024 bytes are gzip-compressed when the client sends `Accept-Encoding: gzip`.
- Non-finite floats (`NaN`, `Infinity`) are converted to `null` (strict JSON).
- `"demo": true` responses are fallbacks and are **never** cached by the backend; the frontend caches them for at most 20 s.
- `GET /api/compare` without `tickers` returns HTTP 400; an unhandled compare failure returns HTTP 500 with `{"error": "..."}`.

Full endpoint details: [docs/PROJECT_WORKFLOW.md](docs/PROJECT_WORKFLOW.md) (section 4) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Database Configuration

**N/A — StockPulse does not use a database.** There are no database connection strings, ORMs, migrations, or schema files.

Storage that does exist:

- **Server-side in-memory caches** (per worker process, lost on restart):
  - Response cache (`_CACHE`): max ~500 entries; TTL 45 s–600 s depending on route; never stores `demo: true` payloads.
  - OHLCV DataFrame cache (`_DF_CACHE`): TTL 90 s, max 250 entries; longer cached periods are sliced locally to serve shorter periods.
  - Symbol metadata cache (`_SEARCH_CACHE`): TTL 30 min.
  - Yahoo host cooldown map: 45 s entries.
- **Browser `localStorage`** (client-side persistence): key `stock_recent_tickers` (up to 8 recent searches). Key `users` exists only for the unmounted Login/Register prototype components.

Full caching design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (section 5).

---

## Screenshots

All screenshots are real captures from the running application (Vite dev server, 1440×1000), saved in the `screenshots/` folder. Relative paths are used so they render on GitHub.

### Home / landing page

![Home / landing page](screenshots/01-home-landing-page.png)

The landing page at `/`: hero section with headline and quick-pick ticker chips, the live market pulse tape, feature cards, the 3-step workflow, methodology concepts, and an FAQ.

### Live market pulse

![Live market pulse](screenshots/02-market-pulse-live-quotes.png)

The live market pulse section: scrolling ticker tape and quote cards for SPY, QQQ, DIA, NVDA, AAPL, MSFT, TSLA, and AMZN with prices and percentage changes; refreshes every 45 s and pauses when the browser tab is hidden.

### Dashboard overview

![Dashboard overview](screenshots/03-dashboard-overview.png)

The Overview tab for AAPL: main price chart (candlestick/line), period buttons (1M–5Y), indicator toggle pills (SMA, EMA, RSI, MACD, Bollinger), and the recommendation badge (BUY/SELL/HOLD).

### Search with company logo containers

![Search with company logo containers](screenshots/04-stock-search-company-logo.png)

Search for "microsoft": the top-match company container (logo, name, symbol·exchange, View button) and ranked results with logo containers.

### Loading state

![Loading state](screenshots/05-loading-logo-indicator.png)

The branded loading indicator shown while the NVDA sentiment request is pending (captured during a deliberately slowed API request).

### Sentiment / news

![Sentiment / news](screenshots/06-sentiment-analysis-news.png)

The Sentiment tab: overall sentiment and label (Bullish/Neutral/Bearish), and a news list with thumbnails, sources, sentiment labels, and article links.

### Predictions

![Predictions](screenshots/07-predictions-forecast-module.png)

The Predictions tab: BiLSTM and BiGRU forecast panels with predicted values, upper/lower uncertainty bands, confidence, and RMSE.

### Compare stocks

![Compare stocks](screenshots/08-compare-stocks-module.png)

The Compare tab: comparison chart across up to 5 tickers (prefilled with the current ticker plus MSFT and NVDA) and the comparison stats table.

### Methodology

![Methodology](screenshots/09-methodology-analysis-section.png)

The Methodology section: banner image, explainer cards (Price & Indicators (Overview), Forecast Bands (Predictions), News Sentiment (Sentiment Tab)), and a risk note.

### Login prototype (status note)

![Login prototype](screenshots/10-login-prototype.png)

The repository contains prototype Login and Register components (`frontend/src/components/Login.jsx`, `Register.jsx`). They are **not mounted** in the running application (there is no authentication in the active app). These two screenshots were captured from the actual components rendered through a temporary Vite preview entry, which was removed after capture.

### Register prototype (status note)

![Register prototype](screenshots/11-register-prototype.png)

Same as above: the real `Register.jsx` component rendered in isolation (prototype only; not part of the running app).

---

## Common Errors and Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `python` is not recognized (Windows) | Microsoft Store Python stub | Use `py -3.12` or the venv interpreter path. |
| `npm` is not recognized (Windows) | npm not on PATH | Use `npm.cmd` in PowerShell; Node 20.19+/22.12+ required. |
| Port 5000/5173 already in use | Another process holds the port | Stop that process or change the port (`PORT` for the backend). |
| CORS/network errors in the browser | Backend not running or `ALLOWED_ORIGINS` unset | Start the backend; set `ALLOWED_ORIGINS` (production) or use `VITE_API_URL=/api`. |
| Blank page | Frontend dev server not running | Run `npm run dev` inside `frontend/`. |
| Charts missing / "Demo Data" shown | Yahoo Finance unreachable | Check internet access; demo fallbacks are deterministic and marked. |
| TensorFlow install fails | 32-bit Python | Use 64-bit Python 3.12. |
| Backend edits not reflected | Flask dev server has no auto-reload (`debug=False`) | Restart `python app.py`. |

Full troubleshooting list: [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md).

---

## Future Enhancements

- Train and load real BiLSTM/BiGRU models (TensorFlow/scikit-learn are declared but not used for inference yet).
- Add a database (e.g., PostgreSQL) and persistence for watchlists, saved views, and user data.
- Wire the Login/Register prototypes into the app with backend authentication (JWT/session) and protect API endpoints.
- Add automated tests (pytest for the backend, Vitest/React Testing Library for the frontend).
- Add CI (e.g., GitHub Actions) for lint, build, and tests.
- Expand sentiment (NLP models), add more indicators, and export reports (CSV/JSON).

---

## Author

Developed & Maintained By: Hariharan

This project is an educational analytics platform; it is not financial advice. Predictions, sentiment scores, and recommendations should not be used for investment decisions.
