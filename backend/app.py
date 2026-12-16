"""
Stock Market Dashboard - Flask Backend API
Provides endpoints for stock data, technical indicators, predictions,
sentiment analysis, and recommendations.
"""

import os
from flask import Flask, jsonify, request
from flask_cors import CORS
import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
import json
import traceback
import time
import random
import requests as _requests

app = Flask(__name__)

# Production-ready CORS: restrict to allowed origins from env var.
# Set ALLOWED_ORIGINS="https://your-app.vercel.app" in Render.
# Fallback: allow all origins only in local development (not for production).
_allowed_origins = os.environ.get("ALLOWED_ORIGINS", "")
if _allowed_origins:
    CORS(app, origins=[o.strip() for o in _allowed_origins.split(",") if o.strip()])
else:
    CORS(app)

# Set a browser-like User-Agent to reduce Yahoo Finance rate limiting
yf.set_tz_cache_location("/tmp/yfinance_tz_cache")

# Patch yfinance Ticker to use browser-like headers on every session
_original_ticker_init = yf.Ticker.__init__
def _patched_ticker_init(self, *args, **kwargs):
    _original_ticker_init(self, *args, **kwargs)
    if hasattr(self, "_session") and self._session is not None:
        self._session.headers.update({
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "*/*",
            "Accept-Language": "en-US,en;q=0.9",
        })
yf.Ticker.__init__ = _patched_ticker_init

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
            time.sleep(1)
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
        summary = f"{ticker.upper()} {title.lower()}. Analysts are monitoring the situation closely as market conditions evolve."
        score = 0.8 if label == "Positive" else (0.2 if label == "Negative" else 0.5)
        news_items.append({
            "title": title,
            "summary": summary,
            "source": source,
            "url": f"https://example.com/news/{ticker.lower()}-{i}",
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
    if isinstance(obj, (np.floating,)):
        val = float(obj)
        return val if not np.isnan(val) else None
    if isinstance(obj, (np.ndarray,)):
        return [safe_json(v) for v in obj.tolist()]
    if isinstance(obj, pd.Timestamp):
        return obj.isoformat()
    if isinstance(obj, (pd.Series, pd.DataFrame)):
        return obj.to_dict()
    return obj


# ─── 1. Search / Ticker Lookup ──────────────────────────────────────────────

@app.route("/api/search")
def search_ticker():
    """Search for stock tickers by query string."""
    query = request.args.get("q", "").upper().strip()
    if not query:
        return jsonify({"results": []})

    try:
        def fetch():
            ticker = yf.Ticker(query)
            info = ticker.info
            if not info or not info.get("symbol"):
                return None
            return {
                "symbol": info.get("symbol", query),
                "name": info.get("longName") or info.get("shortName", ""),
                "exchange": info.get("exchange", ""),
                "type": info.get("quoteType", ""),
                "currency": info.get("currency", "USD"),
            }

        result = retry_yfinance(fetch)
        if result:
            return jsonify({"results": [result]})
    except Exception:
        pass

    # Fallback: match against demo stock list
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
def get_stock_data(ticker):
    """
    Fetch historical OHLCV data.
    Query params: period (1mo,3mo,6mo,1y,2y,5y), interval (1d,1wk,1mo)
    """
    period = request.args.get("period", "1y")
    interval = request.args.get("interval", "1d")

    try:
        def fetch():
            stock = yf.Ticker(ticker.upper())
            hist = stock.history(period=period, interval=interval)
            if hist.empty:
                return None
            info = stock.info
            return stock, hist, info

        result = retry_yfinance(fetch)
        if result is None:
            raise Exception("No data from Yahoo Finance")

        stock, hist, info = result

        data = []
        for date, row in hist.iterrows():
            close_val = float(row["Close"])
            if np.isnan(close_val):
                continue
            data.append({
                "date": date.strftime("%Y-%m-%d"),
                "open": round(float(row["Open"]), 2),
                "high": round(float(row["High"]), 2),
                "low": round(float(row["Low"]), 2),
                "close": round(close_val, 2),
                "volume": int(row["Volume"]),
            })

        meta = {
            "symbol": ticker.upper(),
            "name": info.get("longName") or info.get("shortName", ticker.upper()),
            "currency": info.get("currency", "USD"),
            "currentPrice": info.get("currentPrice") or info.get("regularMarketPrice"),
            "previousClose": info.get("previousClose"),
            "marketCap": info.get("marketCap"),
            "volume": info.get("volume"),
            "avgVolume": info.get("averageVolume"),
            "fiftyTwoWeekHigh": info.get("fiftyTwoWeekHigh"),
            "fiftyTwoWeekLow": info.get("fiftyTwoWeekLow"),
            "pe": info.get("trailingPE"),
            "eps": info.get("trailingEps"),
            "dividend": info.get("dividendYield"),
            "sector": info.get("sector", ""),
            "industry": info.get("industry", ""),
        }

        return jsonify({"data": data, "meta": meta})
    except Exception:
        # Fallback to demo data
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
def get_indicators(ticker):
    """Compute technical indicators for a given ticker."""
    period = request.args.get("period", "1y")
    indicators_param = request.args.get("indicators", "sma,ema,rsi,macd,bollinger")
    requested = [i.strip().lower() for i in indicators_param.split(",")]

    try:
        def fetch():
            stock = yf.Ticker(ticker.upper())
            hist = stock.history(period=period)
            if hist.empty:
                return None
            return hist

        hist = retry_yfinance(fetch)
        if hist is None:
            raise Exception("No data from Yahoo Finance")

        close = hist["Close"].dropna()
        dates = [d.strftime("%Y-%m-%d") for d in hist.index if d in close.index]
        result = {"dates": dates}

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

        return jsonify(result)
    except Exception:
        # Fallback to demo data
        data, meta = generate_demo_history(ticker, period)
        close = pd.Series([d["close"] for d in data], index=pd.to_datetime([d["date"] for d in data]))
        dates = [d.strftime("%Y-%m-%d") for d in close.index]
        result = {"dates": dates}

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

        return jsonify(result)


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
def predict(ticker):
    """Get BiLSTM and BiGRU predictions for a ticker."""
    days = int(request.args.get("days", 30))
    try:
        def fetch():
            stock = yf.Ticker(ticker.upper())
            hist = stock.history(period="2y")
            if hist.empty:
                return None
            return hist

        hist = retry_yfinance(fetch)
        if hist is None:
            raise Exception("No data from Yahoo Finance")

        close = hist["Close"].dropna()
        predictions = generate_predictions(close, days)
        predictions["ticker"] = ticker.upper()
        predictions["lastPrice"] = round(float(close.iloc[-1]), 2)
        predictions["lastDate"] = close.index[-1].strftime("%Y-%m-%d")
        return jsonify(predictions)
    except Exception:
        # Fallback to demo data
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
def get_sentiment(ticker):
    """Get sentiment analysis and recent news for a ticker."""
    try:
        def fetch():
            stock = yf.Ticker(ticker.upper())
            news = stock.news or []
            return stock, news

        stock, news = retry_yfinance(fetch)

        news_items = []
        sentiments = []

        for item in news[:15]:
            content = item.get("content", {})
            title = content.get("title", item.get("title", ""))
            summary = content.get("summary", "")
            provider = content.get("provider", {})
            pub_name = provider.get("displayName", "") if isinstance(provider, dict) else str(provider)

            thumbnail = ""
            thumb_data = content.get("thumbnail", {})
            if isinstance(thumb_data, dict):
                resolutions = thumb_data.get("resolutions", [])
                if resolutions and len(resolutions) > 0:
                    thumbnail = resolutions[0].get("url", "")

            pub_date = content.get("pubDate", "")
            link = content.get("canonicalUrl", {}).get("url", "") if isinstance(content.get("canonicalUrl"), dict) else ""

            sentiment_score = analyze_sentiment(f"{title} {summary}")
            sentiments.append(sentiment_score)

            news_items.append({
                "title": title,
                "summary": summary,
                "source": pub_name,
                "url": link,
                "thumbnail": thumbnail,
                "publishedAt": pub_date,
                "sentiment": sentiment_score,
                "label": "Positive" if sentiment_score > 0.6 else "Negative" if sentiment_score < 0.4 else "Neutral",
            })

        overall = round(np.mean(sentiments), 2) if sentiments else 0.5

        return jsonify({
            "ticker": ticker.upper(),
            "overallSentiment": overall,
            "sentimentLabel": "Bullish" if overall > 0.6 else "Bearish" if overall < 0.4 else "Neutral",
            "newsCount": len(news_items),
            "news": news_items,
        })
    except Exception:
        # Fallback to demo news
        news_items = generate_demo_news(ticker)
        sentiments = [item["sentiment"] for item in news_items]
        overall = round(np.mean(sentiments), 2) if sentiments else 0.5

        return jsonify({
            "ticker": ticker.upper(),
            "overallSentiment": overall,
            "sentimentLabel": "Bullish" if overall > 0.6 else "Bearish" if overall < 0.4 else "Neutral",
            "newsCount": len(news_items),
            "news": news_items,
            "demo": True,
        })


# ─── 6. Recommendation ─────────────────────────────────────────────────────

@app.route("/api/recommend/<ticker>")
def get_recommendation(ticker):
    """Generate Buy/Sell/Hold recommendation with rationale."""
    try:
        def fetch():
            stock = yf.Ticker(ticker.upper())
            hist = stock.history(period="6mo")
            info = stock.info
            if hist.empty:
                return None
            return stock, hist, info

        result = retry_yfinance(fetch)
        if result is None:
            raise Exception("No data from Yahoo Finance")

        stock, hist, info = result

        close = hist["Close"].dropna()
        current = close.iloc[-1]

        # Score components
        scores = []
        rationale = []

        # 1. Trend (SMA crossover)
        sma20 = close.rolling(20).mean().iloc[-1]
        sma50 = close.rolling(50).mean().iloc[-1]
        if sma20 > sma50:
            scores.append(1)
            rationale.append("SMA20 above SMA50 — bullish crossover")
        else:
            scores.append(-1)
            rationale.append("SMA20 below SMA50 — bearish crossover")

        # 2. RSI
        rsi = compute_rsi(close).iloc[-1]
        if rsi < 30:
            scores.append(1)
            rationale.append(f"RSI at {rsi:.1f} — oversold, potential bounce")
        elif rsi > 70:
            scores.append(-1)
            rationale.append(f"RSI at {rsi:.1f} — overbought, potential pullback")
        else:
            scores.append(0)
            rationale.append(f"RSI at {rsi:.1f} — neutral zone")

        # 3. MACD
        macd_line, signal_line, _ = compute_macd(close)
        if macd_line.iloc[-1] > signal_line.iloc[-1]:
            scores.append(1)
            rationale.append("MACD above signal line — bullish momentum")
        else:
            scores.append(-1)
            rationale.append("MACD below signal line — bearish momentum")

        # 4. Price vs Bollinger
        upper, middle, lower = compute_bollinger(close)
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
        vol = hist["Volume"]
        avg_vol = vol.rolling(20).mean().iloc[-1]
        recent_vol = vol.iloc[-5:].mean()
        if recent_vol > avg_vol * 1.2:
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
            recommendation = "BUY"
            confidence = min(0.95, 0.6 + total_score * 0.07)
        elif total_score <= -2:
            recommendation = "SELL"
            confidence = min(0.95, 0.6 + abs(total_score) * 0.07)
        else:
            recommendation = "HOLD"
            confidence = 0.5 + abs(total_score) * 0.05

        return jsonify({
            "ticker": ticker.upper(),
            "recommendation": recommendation,
            "confidence": round(confidence, 2),
            "score": total_score,
            "maxScore": len(scores),
            "rationale": rationale,
            "currentPrice": round(float(current), 2),
            "indicators": {
                "rsi": round(float(rsi), 2),
                "sma20": round(float(sma20), 2),
                "sma50": round(float(sma50), 2),
                "macdAboveSignal": bool(macd_line.iloc[-1] > signal_line.iloc[-1]),
            },
        })
    except Exception:
        # Fallback to demo data
        data, meta = generate_demo_history(ticker, "6mo")
        close = pd.Series([d["close"] for d in data], index=pd.to_datetime([d["date"] for d in data]))
        vol = pd.Series([d["volume"] for d in data], index=close.index)
        current = close.iloc[-1]

        scores = []
        rationale = []

        sma20 = close.rolling(20).mean().iloc[-1]
        sma50 = close.rolling(50).mean().iloc[-1]
        if sma20 > sma50:
            scores.append(1)
            rationale.append("SMA20 above SMA50 — bullish crossover")
        else:
            scores.append(-1)
            rationale.append("SMA20 below SMA50 — bearish crossover")

        rsi = compute_rsi(close).iloc[-1]
        if rsi < 30:
            scores.append(1)
            rationale.append(f"RSI at {rsi:.1f} — oversold, potential bounce")
        elif rsi > 70:
            scores.append(-1)
            rationale.append(f"RSI at {rsi:.1f} — overbought, potential pullback")
        else:
            scores.append(0)
            rationale.append(f"RSI at {rsi:.1f} — neutral zone")

        macd_line, signal_line, _ = compute_macd(close)
        if macd_line.iloc[-1] > signal_line.iloc[-1]:
            scores.append(1)
            rationale.append("MACD above signal line — bullish momentum")
        else:
            scores.append(-1)
            rationale.append("MACD below signal line — bearish momentum")

        upper, middle, lower = compute_bollinger(close)
        if current < lower.iloc[-1]:
            scores.append(1)
            rationale.append("Price below lower Bollinger Band — oversold")
        elif current > upper.iloc[-1]:
            scores.append(-1)
            rationale.append("Price above upper Bollinger Band — overbought")
        else:
            scores.append(0)
            rationale.append("Price within Bollinger Bands — normal range")

        avg_vol = vol.rolling(20).mean().iloc[-1]
        recent_vol = vol.iloc[-5:].mean()
        if recent_vol > avg_vol * 1.2:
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
            recommendation = "BUY"
            confidence = min(0.95, 0.6 + total_score * 0.07)
        elif total_score <= -2:
            recommendation = "SELL"
            confidence = min(0.95, 0.6 + abs(total_score) * 0.07)
        else:
            recommendation = "HOLD"
            confidence = 0.5 + abs(total_score) * 0.05

        return jsonify({
            "ticker": ticker.upper(),
            "recommendation": recommendation,
            "confidence": round(confidence, 2),
            "score": total_score,
            "maxScore": len(scores),
            "rationale": rationale,
            "currentPrice": round(float(current), 2),
            "indicators": {
                "rsi": round(float(rsi), 2),
                "sma20": round(float(sma20), 2),
                "sma50": round(float(sma50), 2),
                "macdAboveSignal": bool(macd_line.iloc[-1] > signal_line.iloc[-1]),
            },
            "demo": True,
        })


# ─── 7. Multi-Stock Comparison ──────────────────────────────────────────────

@app.route("/api/compare")
def compare_stocks():
    """Compare up to 5 tickers side-by-side."""
    tickers_param = request.args.get("tickers", "")
    period = request.args.get("period", "1y")
    tickers = [t.strip().upper() for t in tickers_param.split(",") if t.strip()][:5]

    if not tickers:
        return jsonify({"error": "No tickers provided"}), 400

    try:
        results = []
        for t in tickers:
            def fetch(ticker=t):
                stock = yf.Ticker(ticker)
                hist = stock.history(period=period)
                info = stock.info
                if hist.empty:
                    return None
                return stock, hist, info

            try:
                result = retry_yfinance(fetch)
            except Exception:
                result = None

            if result is None:
                # Fallback to demo data for this ticker
                data, meta = generate_demo_history(t, period)
                close_vals = [d["close"] for d in data]
                first_price = close_vals[0]
                last_price = close_vals[-1]
                pct_change = ((last_price - first_price) / first_price) * 100
                dates = [d["date"] for d in data]
                results.append({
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
                })
                continue

            stock, hist, info = result

            close = hist["Close"]
            first_price = close.iloc[0]
            last_price = close.iloc[-1]
            pct_change = ((last_price - first_price) / first_price) * 100

            results.append({
                "ticker": t,
                "name": info.get("longName") or info.get("shortName", t),
                "currentPrice": round(float(last_price), 2),
                "change": round(float(pct_change), 2),
                "high": round(float(close.max()), 2),
                "low": round(float(close.min()), 2),
                "volume": int(hist["Volume"].iloc[-1]),
                "marketCap": info.get("marketCap"),
                "pe": info.get("trailingPE"),
                "sector": info.get("sector", ""),
                "prices": [
                    {"date": d.strftime("%Y-%m-%d"), "close": round(float(v), 2)}
                    for d, v in zip(hist.index, close)
                ],
                "normalizedPrices": [
                    {"date": d.strftime("%Y-%m-%d"), "value": round(float((v / first_price - 1) * 100), 2)}
                    for d, v in zip(hist.index, close)
                ],
            })

        return jsonify({"tickers": tickers, "period": period, "stocks": results})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─── Health Check ───────────────────────────────────────────────────────────

@app.route("/api/health")
def health():
    return jsonify({"status": "ok", "timestamp": datetime.now().isoformat()})


if __name__ == "__main__":
    app.run(debug=False, port=int(os.environ.get("PORT", 5000)), host='0.0.0.0')
