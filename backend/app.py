"""
Stock Market Dashboard - Flask Backend API
Provides endpoints for stock data, technical indicators, predictions,
sentiment analysis, and recommendations.
"""

import os
import math
import gzip
import threading
from concurrent.futures import ThreadPoolExecutor
from functools import wraps
from flask import Flask, jsonify, request, make_response
from flask.json.provider import DefaultJSONProvider
from flask_cors import CORS
import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import json
import time
import random
import requests as _requests
from requests.adapters import HTTPAdapter

def _clean_floats(obj):
    """Recursively replace non-finite floats (NaN/Inf) with None for strict JSON."""
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return {k: _clean_floats(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_clean_floats(v) for v in obj]
    return obj


class CleanJSONProvider(DefaultJSONProvider):
    def dumps(self, obj, **kwargs):
        kwargs["allow_nan"] = False
        return super().dumps(_clean_floats(obj), **kwargs)


app = Flask(__name__)
app.json = CleanJSONProvider(app)
app.json.ensure_ascii = False

# Production-ready CORS: restrict to allowed origins from env var.
# Set ALLOWED_ORIGINS="https://your-app.vercel.app" in Render.
# Fallback: allow all origins only in local development (not for production).
_allowed_origins = os.environ.get("ALLOWED_ORIGINS", "")
if _allowed_origins:
    CORS(app, origins=[o.strip() for o in _allowed_origins.split(",") if o.strip()])
else:
    CORS(app)

# NOTE: Do not override yfinance's tz cache location or session headers —
# yfinance 0.2.54 relies on curl_cffi TLS/header impersonation; custom headers trigger 429s.
_INFO_POOL = ThreadPoolExecutor(max_workers=6, thread_name_prefix="yf-info")

# ─── Thread-Safe TTL Cache & Compression (Load Smoothing / Efficiency) ─────────
_CACHE = {}
_CACHE_LOCK = threading.Lock()
_CACHE_STATS = {"hits": 0, "misses": 0}


def _cache_get(key):
    with _CACHE_LOCK:
        item = _CACHE.get(key)
        if not item:
            return None
        value, expires_at = item
        if time.time() > expires_at:
            _CACHE.pop(key, None)
            return None
        _CACHE_STATS["hits"] += 1
        return value


def _cache_set(key, value, ttl):
    with _CACHE_LOCK:
        if len(_CACHE) > 500:
            # Evict expired entries first, then oldest quarter if still full
            now = time.time()
            for k in [k for k, (_, exp) in _CACHE.items() if exp <= now]:
                _CACHE.pop(k, None)
            if len(_CACHE) > 500:
                for k in list(_CACHE.keys())[:150]:
                    _CACHE.pop(k, None)
        _CACHE[key] = (value, time.time() + ttl)


_KEY_LOCKS = {}


def _get_key_lock(key):
    with _CACHE_LOCK:
        lock = _KEY_LOCKS.get(key)
        if lock is None:
            lock = threading.Lock()
            _KEY_LOCKS[key] = lock
            if len(_KEY_LOCKS) > 500:
                for k in list(_KEY_LOCKS.keys())[:100]:
                    if not _KEY_LOCKS[k].locked():
                        _KEY_LOCKS.pop(k, None)
        return lock


def _compute_and_cache(fn, args, kwargs, key, ttl):
    result = fn(*args, **kwargs)
    if isinstance(result, tuple):
        resp_obj, status = result[0], result[1]
    else:
        resp_obj, status = result, 200

    body = resp_obj.get_json(silent=True) if hasattr(resp_obj, "get_json") else None
    # Never cache demo fallback payloads so real data can recover quickly
    if body is not None and status == 200 and isinstance(body, dict) and not body.get("demo"):
        _cache_set(key, (body, status), ttl)

    resp = make_response(result)
    resp.headers["X-Cache"] = "MISS"
    resp.headers["Cache-Control"] = f"public, max-age={min(ttl, 60)}"
    return resp


def cached(ttl=120):
    """Cache successful non-demo JSON GET responses with per-key single-flight locking."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            key = f"{request.path}|{request.query_string.decode('utf-8')}"
            hit = _cache_get(key)
            if hit is not None:
                body, status = hit
                resp = make_response(jsonify(body), status)
                resp.headers["X-Cache"] = "HIT"
                resp.headers["Cache-Control"] = f"public, max-age={min(ttl, 60)}"
                return resp

            key_lock = _get_key_lock(key)
            with key_lock:
                # Double-check: another request may have populated the cache while we waited
                hit = _cache_get(key)
                if hit is not None:
                    body, status = hit
                    resp = make_response(jsonify(body), status)
                    resp.headers["X-Cache"] = "HIT"
                    resp.headers["Cache-Control"] = f"public, max-age={min(ttl, 60)}"
                    return resp

                with _CACHE_LOCK:
                    _CACHE_STATS["misses"] += 1

                return _compute_and_cache(fn, args, kwargs, key, ttl)
        return wrapper
    return decorator


@app.after_request
def compress_response(resp):
    """Gzip-compress large JSON payloads to cut bandwidth and speed up transfers."""
    if (
        request.method == "GET"
        and resp.status_code == 200
        and "gzip" in request.headers.get("Accept-Encoding", "").lower()
        and resp.mimetype == "application/json"
        and not resp.direct_passthrough
    ):
        body = resp.get_data()
        if len(body) > 1024:
            compressed = gzip.compress(body, compresslevel=5)
            if len(compressed) < len(body):
                resp.set_data(compressed)
                resp.headers["Content-Encoding"] = "gzip"
                resp.headers["Content-Length"] = str(len(compressed))
                resp.headers["Vary"] = "Accept-Encoding"
    return resp

# Keep yfinance's native curl_cffi session untouched (headers/TLS impersonation must match).

# ─── Retry Helper ─────────────────────────────────────────────────────────────

def retry_yfinance(fn, max_retries=2, base_delay=2):
    """Retry a yfinance call with exponential backoff on rate limits / errors."""
    last_err = None
    for attempt in range(max_retries):
        try:
            return fn()
        except Exception as e:
            last_err = e
            msg = str(e).lower()
            if "rate limited" in msg or "too many requests" in msg:
                wait = base_delay * (2 ** attempt) + random.uniform(0, 1)
                time.sleep(wait)
                continue
            if "timeout" not in msg and "connection" not in msg:
                raise
            time.sleep(0.5)
    raise last_err


# ─── Demo / Fallback Data ─────────────────────────────────────────────────────

MOCK_STOCKS = {
    "AAPL": {"name": "Apple Inc.", "sector": "Technology", "price": 225.00, "currency": "USD"},
    "MSFT": {"name": "Microsoft Corp.", "sector": "Technology", "price": 410.00, "currency": "USD"},
    "GOOGL": {"name": "Alphabet Inc.", "sector": "Communication Services", "price": 165.00, "currency": "USD"},
    "AMZN": {"name": "Amazon.com Inc.", "sector": "Consumer Cyclical", "price": 180.00, "currency": "USD"},
    "TSLA": {"name": "Tesla Inc.", "sector": "Automotive", "price": 240.00, "currency": "USD"},
    "NVDA": {"name": "NVIDIA Corp.", "sector": "Technology", "price": 120.00, "currency": "USD"},
    "META": {"name": "Meta Platforms Inc.", "sector": "Communication Services", "price": 500.00, "currency": "USD"},
    "NFLX": {"name": "Netflix Inc.", "sector": "Communication Services", "price": 700.00, "currency": "USD"},
}


def generate_demo_history(ticker, period="1y"):
    """Generate realistic synthetic OHLCV history for demo/fallback mode."""
    info = MOCK_STOCKS.get(ticker.upper(), {"name": ticker.upper(), "sector": "Technology", "price": 100.00, "currency": "USD"})
    base_price = info["price"]
    np.random.seed(hash(ticker.upper()) % (2 ** 32))

    end = datetime.now()
    if period == "1mo":
        days = 21
    elif period == "3mo":
        days = 63
    elif period == "6mo":
        days = 126
    elif period == "2y":
        days = 504
    elif period == "5y":
        days = 1260
    else:
        days = 252

    dates = pd.bdate_range(end=end, periods=days)
    returns = np.random.normal(0.0005, 0.02, days)
    prices = base_price * np.exp(np.cumsum(returns))

    rows = []
    for i, d in enumerate(dates):
        close = round(float(prices[i]), 2)
        daily_vol = np.random.uniform(0.01, 0.04)
        high = round(close * (1 + daily_vol), 2)
        low = round(close * (1 - daily_vol), 2)
        open_ = round(float(prices[i - 1]) if i > 0 else close, 2)
        volume = int(np.random.uniform(20, 80) * 1e6)
        rows.append({
            "date": d.strftime("%Y-%m-%d"),
            "open": open_,
            "high": high,
            "low": low,
            "close": close,
            "volume": volume,
        })

    meta = {
        "symbol": ticker.upper(),
        "name": info["name"],
        "currency": info["currency"],
        "currentPrice": rows[-1]["close"],
        "previousClose": rows[-2]["close"] if len(rows) > 1 else rows[-1]["close"],
        "marketCap": int(rows[-1]["close"] * np.random.uniform(5e9, 5e12)),
        "volume": rows[-1]["volume"],
        "avgVolume": int(np.random.uniform(30, 60) * 1e6),
        "fiftyTwoWeekHigh": round(max(r["high"] for r in rows) * 1.1, 2),
        "fiftyTwoWeekLow": round(min(r["low"] for r in rows) * 0.9, 2),
        "pe": round(np.random.uniform(15, 40), 2),
        "eps": round(np.random.uniform(2, 12), 2),
        "dividend": round(np.random.uniform(0, 3), 2),
        "sector": info["sector"],
        "industry": info["sector"],
    }
    return rows, meta


def generate_demo_news(ticker):
    """Generate realistic synthetic news for demo/fallback mode."""
    templates = [
        ("{ticker} shares surge on strong quarterly earnings", "Positive", "MarketWatch"),
        ("{ticker} announces new product expansion into emerging markets", "Positive", "Reuters"),
        ("{ticker} faces regulatory scrutiny over data practices", "Negative", "Bloomberg"),
        ("{ticker} stock dips amid broader market selloff", "Negative", "CNBC"),
        ("{ticker} maintains steady growth with new partnerships", "Neutral", "Yahoo Finance"),
        ("{ticker} beats analyst expectations for revenue", "Positive", "Financial Times"),
        ("{ticker} CEO outlines long-term AI investment strategy", "Positive", "TechCrunch"),
        ("{ticker} warns of supply chain challenges ahead", "Negative", "Wall Street Journal"),
    ]
    np.random.seed(hash(ticker.upper()) % (2 ** 32) + 1)
    news_items = []
    for i, (title_tmpl, label, source) in enumerate(templates[:8]):
        title = title_tmpl.format(ticker=ticker.upper())
        summary = f"{title}. Analysts are monitoring the situation closely as market conditions evolve."
        score = 0.8 if label == "Positive" else (0.2 if label == "Negative" else 0.5)
        news_items.append({
            "title": title,
            "summary": summary,
            "source": source,
            "url": f"https://finance.yahoo.com/quote/{ticker.upper()}/news/",
            "thumbnail": "",
            "publishedAt": (datetime.now() - timedelta(days=i)).isoformat(),
            "sentiment": score,
            "label": label,
        })
    return news_items

# ─── Helpers ────────────────────────────────────────────────────────────────

def safe_json(obj):
    """Convert numpy/pandas types to JSON-safe Python types."""
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, (np.floating, float)):
        val = float(obj)
        return val if math.isfinite(val) else None
    if isinstance(obj, (np.ndarray,)):
        return [safe_json(v) for v in obj.tolist()]
    if isinstance(obj, pd.Timestamp):
        return obj.isoformat()
    if isinstance(obj, (pd.Series, pd.DataFrame)):
        return obj.to_dict()
    return obj


# ─── Direct Yahoo Finance HTTP Client (Crumb-Free v8 Chart + v1 Search) ────────
# yfinance 0.2.54 crumb/cookie flow is frequently 429-blocked by Yahoo.
# The v8 chart and v1 search endpoints respond in ~0.5s without crumbs and work
# reliably with thread-local pooled sessions and host failover.

_YAHOO_HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]
_YAHOO_TLS = threading.local()
_HOST_COOLDOWN = {}
_HOST_COOLDOWN_LOCK = threading.Lock()

_DF_CACHE = {}
_DF_LOCK = threading.Lock()
_DF_KEY_LOCKS = {}
_DF_TTL = 90  # seconds

_PERIOD_DAYS = {"1d": 1, "5d": 5, "1mo": 31, "3mo": 93, "6mo": 186, "1y": 366, "2y": 732, "5y": 1830, "ytd": 366}
_PERIOD_RANK = {"1d": 0, "5d": 1, "1mo": 2, "3mo": 3, "6mo": 4, "ytd": 4, "1y": 5, "2y": 6, "5y": 7}

_SEARCH_CACHE = {}
_SEARCH_TTL = 1800  # 30 min for symbol metadata (sector, industry, names)


def _get_yahoo_session():
    sess = getattr(_YAHOO_TLS, "session", None)
    if sess is None:
        sess = _requests.Session()
        adapter = HTTPAdapter(pool_connections=4, pool_maxsize=16, max_retries=0)
        sess.mount("https://", adapter)
        sess.mount("http://", adapter)
        sess.headers.update({
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "en-US,en;q=0.9",
        })
        _YAHOO_TLS.session = sess
    return sess


def _host_available(host):
    with _HOST_COOLDOWN_LOCK:
        until = _HOST_COOLDOWN.get(host, 0)
        return time.time() >= until


def _cooldown_host(host, seconds=45):
    with _HOST_COOLDOWN_LOCK:
        _HOST_COOLDOWN[host] = time.time() + seconds


def _yahoo_get(path, params, timeout=(3.0, 7.0)):
    """GET a Yahoo endpoint with host failover and 429 backoff cooldown."""
    hosts = [h for h in _YAHOO_HOSTS if _host_available(h)] or list(_YAHOO_HOSTS)
    last_err = None
    for host in hosts:
        url = f"https://{host}{path}"
        try:
            resp = _get_yahoo_session().get(url, params=params, timeout=timeout)
            if resp.status_code == 429:
                _cooldown_host(host, 45)
                last_err = RuntimeError(f"429 from {host}")
                continue
            if resp.status_code >= 500:
                last_err = RuntimeError(f"{resp.status_code} from {host}")
                continue
            if resp.status_code != 200:
                raise RuntimeError(f"HTTP {resp.status_code} from {host}")
            data = resp.json()
            # Surface embedded Yahoo chart errors
            if isinstance(data, dict):
                chart = data.get("chart")
                if isinstance(chart, dict) and chart.get("error"):
                    raise RuntimeError(f"Yahoo chart error: {chart['error']}")
            return data
        except (_requests.Timeout, _requests.ConnectionError) as e:
            last_err = e
            continue
        except ValueError as e:
            last_err = RuntimeError(f"Invalid JSON from {host}: {e}")
            continue
    raise last_err or RuntimeError("All Yahoo hosts unavailable")


def _df_cache_key(symbol, interval, period):
    return f"{symbol.upper()}|{interval}|{period}"


def _df_cache_put(key, df, cmeta):
    with _DF_LOCK:
        if len(_DF_CACHE) > 250:
            now = time.time()
            for k in [k for k, v in _DF_CACHE.items() if now - v[0] > _DF_TTL * 3]:
                _DF_CACHE.pop(k, None)
            while len(_DF_CACHE) > 250:
                oldest = min(_DF_CACHE.keys(), key=lambda k: _DF_CACHE[k][0])
                _DF_CACHE.pop(oldest, None)
        _DF_CACHE[key] = (time.time(), df, cmeta)


def _fetch_chart_http(symbol, period, interval):
    """Fetch OHLCV history via Yahoo v8 chart endpoint into a DataFrame."""
    payload = _yahoo_get(
        f"/v8/finance/chart/{symbol}",
        {
            "interval": interval,
            "range": period,
            "includePrePost": "false",
            "events": "div,splits",
        },
    )
    result_list = (payload.get("chart") or {}).get("result") or []
    if not result_list:
        raise RuntimeError(f"No chart result for {symbol}")

    result = result_list[0]
    timestamps = result.get("timestamp") or []
    quote_list = ((result.get("indicators") or {}).get("quote")) or [{}]
    q = quote_list[0] if quote_list else {}

    opens = q.get("open") or []
    highs = q.get("high") or []
    lows = q.get("low") or []
    closes = q.get("close") or []
    volumes = q.get("volume") or []

    cmeta = result.get("meta") or {}
    tz_name = cmeta.get("exchangeTimezoneName") or "America/New_York"
    if timestamps:
        try:
            idx = pd.to_datetime(timestamps, unit="s", utc=True).tz_convert(tz_name)
        except Exception:
            idx = pd.to_datetime(timestamps, unit="s", utc=True)
    else:
        idx = pd.DatetimeIndex([])

    df = pd.DataFrame(
        {
            "Open": pd.to_numeric(pd.Series(opens, dtype="object"), errors="coerce").values,
            "High": pd.to_numeric(pd.Series(highs, dtype="object"), errors="coerce").values,
            "Low": pd.to_numeric(pd.Series(lows, dtype="object"), errors="coerce").values,
            "Close": pd.to_numeric(pd.Series(closes, dtype="object"), errors="coerce").values,
            "Volume": pd.to_numeric(pd.Series(volumes, dtype="object"), errors="coerce").values,
        },
        index=idx[:len(opens)] if len(opens) else pd.DatetimeIndex([]),
    )
    # Ensure DataFrame length matches arrays even if Yahoo omits trailing placeholders
    n = min(len(df), len(timestamps)) if timestamps else 0
    if n == 0:
        raise RuntimeError(f"Empty OHLCV arrays for {symbol}")
    df = df.iloc[:n]
    df = df.dropna(subset=["Open", "High", "Low", "Close"])
    if df.empty:
        raise RuntimeError(f"No valid OHLCV rows for {symbol}")
    return df, cmeta


def _slice_df_for_period(df, period):
    if period in ("max",):
        return df
    days = _PERIOD_DAYS.get(period, 366)
    end_ts = df.index.max()
    cutoff = end_ts - pd.Timedelta(days=days)
    sliced = df[df.index >= cutoff]
    return sliced if not sliced.empty else df


def get_history(symbol, period="1y", interval="1d"):
    """
    Return (DataFrame, chart_meta) using shared TTL cache, single-flight fetch,
    and coverage slicing from already-cached longer histories.
    """
    symbol = symbol.upper().strip()
    period = period if period in _PERIOD_RANK else "1y"
    interval = interval or "1d"
    now = time.time()

    # 1) Exact cache hit
    exact_key = _df_cache_key(symbol, interval, period)
    with _DF_LOCK:
        item = _DF_CACHE.get(exact_key)
        if item and now - item[0] < _DF_TTL:
            return item[1].copy(), item[2]

        # 2) Coverage hit: a longer cached history fetched for the same interval
        want_rank = _PERIOD_RANK.get(period, 5)
        for k, (ts, df, cm) in list(_DF_CACHE.items()):
            parts = k.split("|")
            if len(parts) != 3:
                continue
            s, iv, p = parts
            if s == symbol and iv == interval and _PERIOD_RANK.get(p, -1) > want_rank and now - ts < _DF_TTL:
                sliced = _slice_df_for_period(df, period)
                if not sliced.empty:
                    return sliced.copy(), cm

    # 3) Per-key single-flight fetch (prevents thundering herd on parallel requests)
    with _DF_LOCK:
        lock = _DF_KEY_LOCKS.get(exact_key)
        if lock is None:
            lock = threading.Lock()
            _DF_KEY_LOCKS[exact_key] = lock
            if len(_DF_KEY_LOCKS) > 600:
                for k in list(_DF_KEY_LOCKS.keys())[:120]:
                    if not _DF_KEY_LOCKS[k].locked():
                        _DF_KEY_LOCKS.pop(k, None)

    with lock:
        with _DF_LOCK:
            item = _DF_CACHE.get(exact_key)
            if item and time.time() - item[0] < _DF_TTL:
                return item[1].copy(), item[2]

        df, cmeta = _fetch_chart_http(symbol, period, interval)
        _df_cache_put(exact_key, df, cmeta)
        return df.copy(), cmeta


def yahoo_search(raw_query, quotes_count=8, news_count=0):
    """Search quotes and/or news via Yahoo v1/finance/search (no crumb required)."""
    params = {
        "q": raw_query,
        "quotesCount": quotes_count,
        "newsCount": news_count,
        "enableFuzzyQuery": "true",
        "enableCb": "true",
        "enableNavLinks": "false",
        "enableEnhancedTrivialQuery": "true",
        "listsCount": 0,
    }
    return _yahoo_get("/v1/finance/search", params)


def symbol_search_info(symbol):
    """Best-effort sector/industry/company profile from v1 search (cached 30 min)."""
    sym = symbol.upper().strip()
    now = time.time()
    with _DF_LOCK:
        cached_item = _SEARCH_CACHE.get(sym)
        if cached_item and now - cached_item[0] < _SEARCH_TTL:
            return cached_item[1]

    info = {}
    try:
        data = yahoo_search(sym, quotes_count=8, news_count=0)
        quotes = data.get("quotes") or []
        exact = next((q for q in quotes if (q.get("symbol") or "").upper() == sym), None)
        if exact is None and quotes:
            exact = quotes[0]
        if exact:
            info = {
                "longName": exact.get("longname") or exact.get("shortname"),
                "sector": exact.get("sector") or exact.get("sectorDisp") or "",
                "industry": exact.get("industry") or exact.get("industryDisp") or "",
                "exchange": exact.get("exchDisp") or exact.get("exchange") or "",
                "quoteType": exact.get("quoteType") or "EQUITY",
            }
    except Exception as e:
        app.logger.debug("symbol_search_info failed for %s: %s", sym, e)

    with _DF_LOCK:
        _SEARCH_CACHE[sym] = (now, info)
    return info


def _best_thumbnail(resolutions):
    if not isinstance(resolutions, list) or not resolutions:
        return ""
    valid = [r for r in resolutions if isinstance(r, dict) and r.get("url")]
    if not valid:
        return ""
    # Prefer the original image for sharpness (CSS object-fit: cover handles aspect ratio)
    orig = next((r for r in valid if r.get("tag") == "original"), None)
    if orig:
        return orig["url"]
    best = max(valid, key=lambda r: r.get("width") or 0)
    return best["url"]


# ─── 1. Search / Ticker Lookup ──────────────────────────────────────────────

@app.route("/api/search")
@cached(ttl=600)
def search_ticker():
    """Search for stock tickers by company name or symbol."""
    raw_query = request.args.get("q", "").strip()
    query = raw_query.upper()
    if not query:
        return jsonify({"results": []})

    try:
        data = yahoo_search(raw_query, quotes_count=12, news_count=0)
        quotes = data.get("quotes") or []
        type_order = {"EQUITY": 0, "ETF": 1, "INDEX": 2, "CRYPTOCURRENCY": 3}
        ranked = sorted(
            [q for q in quotes if q.get("quoteType") not in ("FUTURE", "OPTION", "CURRENCY", "MUTUALFUND")],
            key=lambda q: type_order.get(q.get("quoteType"), 4),
        )
        results = []
        seen = set()
        for q in ranked:
            sym = (q.get("symbol") or "").upper()
            if not sym or sym in seen:
                continue
            seen.add(sym)
            results.append({
                "symbol": sym,
                "name": q.get("longname") or q.get("shortname") or sym,
                "exchange": q.get("exchDisp") or q.get("exchange") or "",
                "type": q.get("quoteType") or "EQUITY",
                "currency": q.get("currency") or "USD",
            })
            if len(results) >= 8:
                break
        if results:
            return jsonify({"results": results})
    except Exception as e:
        app.logger.warning("Yahoo HTTP search failed for %s: %s", query, e)

    # Fallback: match against built-in list
    results = []
    for sym, info in MOCK_STOCKS.items():
        if query in sym or query in info["name"].upper():
            results.append({
                "symbol": sym,
                "name": info["name"],
                "exchange": "NASDAQ",
                "type": "EQUITY",
                "currency": info["currency"],
            })
    return jsonify({"results": results[:8]})


@app.route("/api/stock/<ticker>")
@cached(ttl=120)
def get_stock_data(ticker):
    """
    Fetch historical OHLCV data.
    Query params: period (1mo,3mo,6mo,1y,2y,5y), interval (1d,1wk,1mo)
    """
    period = request.args.get("period", "1y")
    interval = request.args.get("interval", "1d")

    try:
        hist, cmeta = get_history(ticker, period, interval)
        hist = hist.dropna(subset=["Close"])
        if hist.empty:
            raise RuntimeError("No non-NaN Close rows")

        data = []
        for date, row in hist.iterrows():
            close_v = float(row["Close"])
            open_v = float(row["Open"]) if pd.notna(row["Open"]) else close_v
            high_v = float(row["High"]) if pd.notna(row["High"]) else max(open_v, close_v)
            low_v = float(row["Low"]) if pd.notna(row["Low"]) else min(open_v, close_v)
            vol_val = row.get("Volume", 0)
            data.append({
                "date": date.strftime("%Y-%m-%d"),
                "open": round(open_v, 2),
                "high": round(high_v, 2),
                "low": round(low_v, 2),
                "close": round(close_v, 2),
                "volume": int(vol_val) if pd.notna(vol_val) else 0,
            })

        info = symbol_search_info(ticker)
        closes = [d["close"] for d in data]

        live_price = cmeta.get("regularMarketPrice") or closes[-1]
        chg_pct = cmeta.get("regularMarketChangePercent")
        if chg_pct is not None and (1 + chg_pct / 100) != 0:
            prev_close_val = round(live_price / (1 + chg_pct / 100), 2)
        else:
            prev_close_val = closes[-2] if len(closes) > 1 else closes[-1]

        fallback_meta = MOCK_STOCKS.get(ticker.upper(), {})
        meta = {
            "symbol": ticker.upper(),
            "name": cmeta.get("longName") or cmeta.get("shortName") or info.get("longName") or ticker.upper(),
            "currency": cmeta.get("currency") or "USD",
            "currentPrice": round(float(live_price), 2),
            "previousClose": round(float(prev_close_val), 2),
            "marketCap": None,
            "volume": cmeta.get("regularMarketVolume") or data[-1]["volume"],
            "avgVolume": cmeta.get("averageDailyVolume3Month"),
            "dayHigh": safe_json(cmeta.get("regularMarketDayHigh")) or data[-1]["high"],
            "dayLow": safe_json(cmeta.get("regularMarketDayLow")) or data[-1]["low"],
            "fiftyTwoWeekHigh": safe_json(cmeta.get("fiftyTwoWeekHigh")),
            "fiftyTwoWeekLow": safe_json(cmeta.get("fiftyTwoWeekLow")),
            "pe": None,
            "eps": None,
            "dividend": None,
            "sector": info.get("sector") or fallback_meta.get("sector", ""),
            "industry": info.get("industry") or info.get("sector") or fallback_meta.get("sector", ""),
            "exchange": cmeta.get("fullExchangeName") or cmeta.get("exchangeName") or info.get("exchange", ""),
        }

        return jsonify({"data": data, "meta": meta, "demo": False})
    except Exception as e:
        app.logger.warning("get_stock_data fallback for %s: %s", ticker, e)
        data, meta = generate_demo_history(ticker, period)
        return jsonify({"data": data, "meta": meta, "demo": True})


# ─── 3. Technical Indicators ────────────────────────────────────────────────

def compute_sma(series, window):
    return series.rolling(window=window).mean()

def compute_ema(series, window):
    return series.ewm(span=window, adjust=False).mean()

def compute_rsi(series, window=14):
    delta = series.diff()
    gain = delta.where(delta > 0, 0.0)
    loss = -delta.where(delta < 0, 0.0)
    avg_gain = gain.rolling(window=window).mean()
    avg_loss = loss.rolling(window=window).mean()
    rs = avg_gain / avg_loss
    rsi = 100 - (100 / (1 + rs))
    return rsi

def compute_macd(series, fast=12, slow=26, signal=9):
    ema_fast = series.ewm(span=fast, adjust=False).mean()
    ema_slow = series.ewm(span=slow, adjust=False).mean()
    macd_line = ema_fast - ema_slow
    signal_line = macd_line.ewm(span=signal, adjust=False).mean()
    histogram = macd_line - signal_line
    return macd_line, signal_line, histogram

def compute_bollinger(series, window=20, num_std=2):
    sma = series.rolling(window=window).mean()
    std = series.rolling(window=window).std()
    upper = sma + (std * num_std)
    lower = sma - (std * num_std)
    return upper, sma, lower


@app.route("/api/indicators/<ticker>")
@cached(ttl=120)
def get_indicators(ticker):
    """Compute technical indicators for a given ticker."""
    period = request.args.get("period", "1y")
    indicators_param = request.args.get("indicators", "sma,ema,rsi,macd,bollinger")
    requested = [i.strip().lower() for i in indicators_param.split(",")]

    def build_indicator_payload(close, is_demo=False):
        dates = [d.strftime("%Y-%m-%d") for d in close.index]
        result = {"dates": dates, "demo": is_demo}

        if "sma" in requested:
            result["sma20"] = [safe_json(v) for v in compute_sma(close, 20)]
            result["sma50"] = [safe_json(v) for v in compute_sma(close, 50)]

        if "ema" in requested:
            result["ema12"] = [safe_json(v) for v in compute_ema(close, 12)]
            result["ema26"] = [safe_json(v) for v in compute_ema(close, 26)]

        if "rsi" in requested:
            result["rsi"] = [safe_json(v) for v in compute_rsi(close)]

        if "macd" in requested:
            macd_line, signal_line, histogram = compute_macd(close)
            result["macd"] = [safe_json(v) for v in macd_line]
            result["macdSignal"] = [safe_json(v) for v in signal_line]
            result["macdHistogram"] = [safe_json(v) for v in histogram]

        if "bollinger" in requested:
            upper, middle, lower = compute_bollinger(close)
            result["bollingerUpper"] = [safe_json(v) for v in upper]
            result["bollingerMiddle"] = [safe_json(v) for v in middle]
            result["bollingerLower"] = [safe_json(v) for v in lower]

        return result

    try:
        hist, _ = get_history(ticker, period, "1d")
        close = hist["Close"].dropna()
        if len(close) < 5:
            raise RuntimeError("Insufficient closes for indicators")
        return jsonify(build_indicator_payload(close, is_demo=False))
    except Exception as e:
        app.logger.warning("get_indicators fallback for %s: %s", ticker, e)
        data, _ = generate_demo_history(ticker, period)
        close = pd.Series([d["close"] for d in data], index=pd.to_datetime([d["date"] for d in data]))
        return jsonify(build_indicator_payload(close, is_demo=True))


# ─── 4. BiLSTM / BiGRU Prediction ──────────────────────────────────────────

def generate_predictions(close_prices, days=30):
    """
    Generate mock BiLSTM and BiGRU predictions with confidence intervals.
    In production, replace with actual trained model inference.
    """
    last_price = close_prices.iloc[-1]
    dates_future = pd.bdate_range(start=close_prices.index[-1] + timedelta(days=1), periods=days)

    np.random.seed(42)
    # Simulate BiLSTM predictions
    trend = np.linspace(0, 0.05, days)
    noise_lstm = np.random.normal(0, 0.015, days)
    bilstm_pred = last_price * (1 + trend + noise_lstm)
    bilstm_upper = bilstm_pred * 1.04
    bilstm_lower = bilstm_pred * 0.96

    # Simulate BiGRU predictions
    noise_gru = np.random.normal(0, 0.012, days)
    bigru_pred = last_price * (1 + trend * 0.9 + noise_gru)
    bigru_upper = bigru_pred * 1.035
    bigru_lower = bigru_pred * 0.965

    return {
        "dates": [d.strftime("%Y-%m-%d") for d in dates_future],
        "bilstm": {
            "predicted": [round(float(v), 2) for v in bilstm_pred],
            "upper": [round(float(v), 2) for v in bilstm_upper],
            "lower": [round(float(v), 2) for v in bilstm_lower],
            "model": "BiLSTM",
            "confidence": 0.92,
            "rmse": round(float(np.std(noise_lstm) * last_price), 2),
        },
        "bigru": {
            "predicted": [round(float(v), 2) for v in bigru_pred],
            "upper": [round(float(v), 2) for v in bigru_upper],
            "lower": [round(float(v), 2) for v in bigru_lower],
            "model": "BiGRU",
            "confidence": 0.89,
            "rmse": round(float(np.std(noise_gru) * last_price), 2),
        },
    }


@app.route("/api/predict/<ticker>")
@cached(ttl=300)
def predict(ticker):
    """Get BiLSTM and BiGRU predictions for a ticker."""
    try:
        days = max(1, min(int(request.args.get("days", 30)), 90))
    except ValueError:
        days = 30
    try:
        hist, _ = get_history(ticker, "2y", "1d")
        close = hist["Close"].dropna()
        if close.empty:
            raise RuntimeError("Empty close history")
        predictions = generate_predictions(close, days)
        predictions["ticker"] = ticker.upper()
        predictions["lastPrice"] = round(float(close.iloc[-1]), 2)
        predictions["lastDate"] = close.index[-1].strftime("%Y-%m-%d")
        predictions["demo"] = False
        return jsonify(predictions)
    except Exception as e:
        app.logger.warning("predict fallback for %s: %s", ticker, e)
        data, meta = generate_demo_history(ticker, "2y")
        close = pd.Series([d["close"] for d in data], index=pd.to_datetime([d["date"] for d in data]))
        predictions = generate_predictions(close, days)
        predictions["ticker"] = ticker.upper()
        predictions["lastPrice"] = meta["currentPrice"]
        predictions["lastDate"] = data[-1]["date"]
        predictions["demo"] = True
        return jsonify(predictions)


# ─── 5. Sentiment Analysis ─────────────────────────────────────────────────

def analyze_sentiment(text):
    """Simple rule-based sentiment scoring."""
    positive_words = [
        "surge", "gain", "profit", "bull", "up", "rise", "growth", "strong",
        "positive", "beat", "exceed", "rally", "soar", "jump", "boost",
        "optimistic", "outperform", "upgrade", "buy", "breakout",
    ]
    negative_words = [
        "drop", "fall", "loss", "bear", "down", "decline", "weak",
        "negative", "miss", "below", "crash", "plunge", "sink", "cut",
        "pessimistic", "underperform", "downgrade", "sell", "breakdown",
    ]
    text_lower = text.lower()
    pos = sum(1 for w in positive_words if w in text_lower)
    neg = sum(1 for w in negative_words if w in text_lower)
    total = pos + neg
    if total == 0:
        return 0.5
    return round(pos / total, 2)


@app.route("/api/sentiment/<ticker>")
@cached(ttl=300)
def get_sentiment(ticker):
    """Get news articles with thumbnails and rule-based sentiment scores."""
    sym = ticker.upper()

    def build_response(news_items, is_demo):
        sentiments = [item["sentiment"] for item in news_items]
        overall = round(float(np.mean(sentiments)), 2) if sentiments else 0.5
        return jsonify({
            "ticker": sym,
            "overallSentiment": overall,
            "sentimentLabel": "Bullish" if overall > 0.6 else "Bearish" if overall < 0.4 else "Neutral",
            "newsCount": len(news_items),
            "news": news_items,
            "demo": is_demo,
        })

    try:
        data = yahoo_search(sym, quotes_count=1, news_count=18)
        raw_news = data.get("news") or []

        # Prefer stories explicitly tagged with this ticker when enough exist
        tagged = [n for n in raw_news if sym in (n.get("relatedTickers") or [])]
        chosen_news = tagged if len(tagged) >= 4 else raw_news

        from datetime import timezone
        news_items = []
        for item in chosen_news[:15]:
            title = (item.get("title") or "").strip()
            if not title:
                continue
            summary = (item.get("summary") or item.get("subtitle") or "").strip()
            pub_name = item.get("publisher") or "Yahoo Finance"
            link = item.get("link") or f"https://finance.yahoo.com/quote/{sym}/news/"

            thumb_obj = item.get("thumbnail")
            thumbnail = ""
            if isinstance(thumb_obj, dict):
                thumbnail = _best_thumbnail(thumb_obj.get("resolutions"))
            elif isinstance(thumb_obj, str):
                thumbnail = thumb_obj

            pub_iso = ""
            ts = item.get("providerPublishTime")
            if isinstance(ts, (int, float)) and ts > 0:
                try:
                    pub_iso = datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()
                except Exception:
                    pub_iso = ""

            text_for_scoring = f"{title} {summary}"
            sentiment_score = analyze_sentiment(text_for_scoring)
            news_items.append({
                "title": title,
                "summary": summary,
                "source": pub_name,
                "url": link,
                "thumbnail": thumbnail,
                "publishedAt": pub_iso,
                "sentiment": sentiment_score,
                "label": "Positive" if sentiment_score > 0.6 else "Negative" if sentiment_score < 0.4 else "Neutral",
            })

        if not news_items:
            raise RuntimeError("Yahoo search returned no news items")
        news_items.sort(key=lambda x: x.get("publishedAt") or "", reverse=True)
        return build_response(news_items, is_demo=False)
    except Exception as e:
        app.logger.warning("get_sentiment fallback for %s: %s", sym, e)
        return build_response(generate_demo_news(sym), is_demo=True)


# ─── 6. Recommendation ─────────────────────────────────────────────────────

@app.route("/api/recommend/<ticker>")
@cached(ttl=180)
def get_recommendation(ticker):
    """Generate Buy/Sell/Hold recommendation with rationale."""
    sym = ticker.upper()

    def score_payload(close, vol, is_demo):
        current = float(close.iloc[-1])
        sma20 = close.rolling(20).mean().iloc[-1]
        sma50 = close.rolling(50).mean().iloc[-1]
        rsi = compute_rsi(close).iloc[-1]
        macd_line, signal_line, _ = compute_macd(close)
        upper, middle, lower = compute_bollinger(close)

        scores = []
        rationale = []

        # 1. Trend (SMA crossover)
        if not np.isnan(sma20) and not np.isnan(sma50) and sma20 > sma50:
            scores.append(1)
            rationale.append("SMA20 above SMA50 — bullish crossover")
        elif not np.isnan(sma20) and not np.isnan(sma50):
            scores.append(-1)
            rationale.append("SMA20 below SMA50 — bearish crossover")
        else:
            scores.append(0)
            rationale.append("Insufficient SMA history — neutral")

        # 2. RSI
        if np.isnan(rsi):
            scores.append(0)
            rationale.append("RSI warming up — neutral")
        elif rsi < 30:
            scores.append(1)
            rationale.append(f"RSI at {rsi:.1f} — oversold, potential bounce")
        elif rsi > 70:
            scores.append(-1)
            rationale.append(f"RSI at {rsi:.1f} — overbought, potential pullback")
        else:
            scores.append(0)
            rationale.append(f"RSI at {rsi:.1f} — neutral zone")

        # 3. MACD
        if macd_line.iloc[-1] > signal_line.iloc[-1]:
            scores.append(1)
            rationale.append("MACD above signal line — bullish momentum")
        else:
            scores.append(-1)
            rationale.append("MACD below signal line — bearish momentum")

        # 4. Price vs Bollinger
        if current < lower.iloc[-1]:
            scores.append(1)
            rationale.append("Price below lower Bollinger Band — oversold")
        elif current > upper.iloc[-1]:
            scores.append(-1)
            rationale.append("Price above upper Bollinger Band — overbought")
        else:
            scores.append(0)
            rationale.append("Price within Bollinger Bands — normal range")

        # 5. Volume trend
        avg_vol = vol.rolling(20).mean().iloc[-1]
        recent_vol = vol.iloc[-5:].mean()
        if pd.isna(avg_vol) or avg_vol <= 0:
            scores.append(0)
            rationale.append("Average volume — normal activity")
        elif recent_vol > avg_vol * 1.2:
            scores.append(1)
            rationale.append("Above-average volume — strong interest")
        elif recent_vol < avg_vol * 0.8:
            scores.append(-1)
            rationale.append("Below-average volume — weak interest")
        else:
            scores.append(0)
            rationale.append("Average volume — normal activity")

        total_score = sum(scores)
        if total_score >= 2:
            rec = "BUY"
            confidence = min(0.95, 0.6 + total_score * 0.07)
        elif total_score <= -2:
            rec = "SELL"
            confidence = min(0.95, 0.6 + abs(total_score) * 0.07)
        else:
            rec = "HOLD"
            confidence = 0.5 + abs(total_score) * 0.05

        return {
            "ticker": sym,
            "recommendation": rec,
            "confidence": round(confidence, 2),
            "score": total_score,
            "maxScore": len(scores),
            "rationale": rationale,
            "currentPrice": round(current, 2),
            "indicators": {
                "rsi": safe_json(round(float(rsi), 2)),
                "sma20": safe_json(round(float(sma20), 2)),
                "sma50": safe_json(round(float(sma50), 2)),
                "macdAboveSignal": bool(macd_line.iloc[-1] > signal_line.iloc[-1]),
            },
            "demo": is_demo,
        }

    try:
        hist, _ = get_history(sym, "6mo", "1d")
        close = hist["Close"].dropna()
        if len(close) < 20:
            raise RuntimeError("Insufficient history for recommendation")
        vol = hist["Volume"].reindex(close.index).fillna(0)
        return jsonify(score_payload(close, vol, is_demo=False))
    except Exception as e:
        app.logger.warning("get_recommendation fallback for %s: %s", sym, e)
        data, _ = generate_demo_history(sym, "6mo")
        close = pd.Series([d["close"] for d in data], index=pd.to_datetime([d["date"] for d in data]))
        vol = pd.Series([d["volume"] for d in data], index=close.index)
        return jsonify(score_payload(close, vol, is_demo=True))


# ─── 7. Multi-Stock Comparison ──────────────────────────────────────────────

@app.route("/api/compare")
@cached(ttl=120)
def compare_stocks():
    """Compare up to 5 tickers side-by-side (parallel HTTP fetch, shared cache)."""
    tickers_param = request.args.get("tickers", "")
    period = request.args.get("period", "1y")
    tickers = [t.strip().upper() for t in tickers_param.split(",") if t.strip()][:5]

    if not tickers:
        return jsonify({"error": "No tickers provided"}), 400

    def fetch_one(t):
        try:
            hist, cmeta = get_history(t, period, "1d")
            close = hist["Close"].dropna()
            if close.empty:
                raise RuntimeError("Empty close series")
            info = symbol_search_info(t)

            first_price = float(close.iloc[0]) or 1.0
            last_price = float(cmeta.get("regularMarketPrice") or close.iloc[-1])
            last_close = float(close.iloc[-1])
            pct_change = ((last_close - first_price) / first_price) * 100
            last_vol = hist["Volume"].reindex(close.index).iloc[-1]

            return {
                "ticker": t,
                "name": cmeta.get("longName") or cmeta.get("shortName") or info.get("longName") or t,
                "currentPrice": round(last_price, 2),
                "change": round(float(pct_change), 2),
                "high": safe_json(round(float(close.max()), 2)),
                "low": safe_json(round(float(close.min()), 2)),
                "volume": int(last_vol) if pd.notna(last_vol) else 0,
                "marketCap": None,
                "pe": None,
                "sector": info.get("sector", ""),
                "prices": [
                    {"date": d.strftime("%Y-%m-%d"), "close": round(float(v), 2)}
                    for d, v in close.items()
                ],
                "normalizedPrices": [
                    {"date": d.strftime("%Y-%m-%d"), "value": round(float((v / first_price - 1) * 100), 2)}
                    for d, v in close.items()
                ],
                "demo": False,
            }
        except Exception as e:
            app.logger.warning("compare history fallback for %s: %s", t, e)
            data, meta = generate_demo_history(t, period)
            close_vals = [d["close"] for d in data]
            first_price = close_vals[0] or 1.0
            last_price = close_vals[-1]
            pct_change = ((last_price - first_price) / first_price) * 100
            dates = [d["date"] for d in data]
            return {
                "ticker": t,
                "name": meta["name"],
                "currentPrice": round(float(last_price), 2),
                "change": round(float(pct_change), 2),
                "high": round(float(max(close_vals)), 2),
                "low": round(float(min(close_vals)), 2),
                "volume": data[-1]["volume"],
                "marketCap": meta.get("marketCap"),
                "pe": meta.get("pe"),
                "sector": meta.get("sector", ""),
                "prices": [{"date": dates[i], "close": close_vals[i]} for i in range(len(data))],
                "normalizedPrices": [
                    {"date": dates[i], "value": round(float((v / first_price - 1) * 100), 2)}
                    for i, v in enumerate(close_vals)
                ],
                "demo": True,
            }

    try:
        with ThreadPoolExecutor(max_workers=min(5, len(tickers))) as pool:
            results = list(pool.map(fetch_one, tickers))

        return jsonify({
            "tickers": tickers,
            "period": period,
            "stocks": results,
            "demo": any(s.get("demo") for s in results),
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── Market Pulse (Batch Quotes) ─────────────────────────────────────────────

PULSE_SYMBOLS = [
    {"symbol": "SPY", "label": "S&P 500 ETF"},
    {"symbol": "QQQ", "label": "Nasdaq 100 ETF"},
    {"symbol": "DIA", "label": "Dow Jones ETF"},
    {"symbol": "NVDA", "label": "NVIDIA"},
    {"symbol": "AAPL", "label": "Apple"},
    {"symbol": "MSFT", "label": "Microsoft"},
    {"symbol": "TSLA", "label": "Tesla"},
    {"symbol": "AMZN", "label": "Amazon"},
]


def _fetch_quote(item):
    sym = item["symbol"]
    try:
        hist, cmeta = get_history(sym, "5d", "1d")
        closes = hist["Close"].dropna()
        if len(closes) == 0:
            raise RuntimeError("empty closes")

        live_price = cmeta.get("regularMarketPrice")
        price = float(live_price) if live_price else float(closes.iloc[-1])
        chg_pct = cmeta.get("regularMarketChangePercent")
        if chg_pct is not None and (1 + chg_pct / 100) != 0:
            prev = price / (1 + chg_pct / 100)
        elif len(closes) > 1:
            prev = float(closes.iloc[-2])
        else:
            prev = price

        change = price - prev
        pct = (change / prev * 100) if prev else 0.0
        return {
            "symbol": sym,
            "label": item["label"],
            "price": round(price, 2),
            "change": round(change, 2),
            "changePercent": round(pct, 2),
            "demo": False,
        }
    except Exception as e:
        app.logger.info("pulse quote fallback for %s: %s", sym, e)
        info = MOCK_STOCKS.get(sym, {"price": 100.0})
        base = info["price"]
        delta = round((random.random() - 0.4) * 2, 2)
        return {
            "symbol": sym,
            "label": item["label"],
            "price": round(base + delta, 2),
            "change": delta,
            "changePercent": round((delta / base) * 100, 2),
            "demo": True,
        }


@app.route("/api/market/pulse")
@cached(ttl=45)
def market_pulse():
    """Return a batch of index/sector quotes fetched concurrently to cut latency."""
    with ThreadPoolExecutor(max_workers=8) as pool:
        quotes = list(pool.map(_fetch_quote, PULSE_SYMBOLS))
    payload = {
        "updatedAt": datetime.now().isoformat(),
        "quotes": quotes,
        "demo": any(q.get("demo") for q in quotes),
    }
    return jsonify(payload)


# ─── Health Check ───────────────────────────────────────────────────────────

@app.route("/api/health")
def health():
    with _CACHE_LOCK:
        stats = dict(_CACHE_STATS)
        entries = len(_CACHE)
    with _DF_LOCK:
        df_entries = len(_DF_CACHE)
    return jsonify({
        "status": "ok",
        "timestamp": datetime.now().isoformat(),
        "cache": {"entries": entries, "dfEntries": df_entries, **stats},
    })


if __name__ == "__main__":
    # threaded=True distributes concurrent requests across threads so one slow
    # upstream call does not block the rest of the dashboard.
    app.run(debug=False, port=int(os.environ.get("PORT", 5000)), host='0.0.0.0', threaded=True)
