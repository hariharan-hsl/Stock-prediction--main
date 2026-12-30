import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

/* ---------------------------------------------------------------------------
 * Client-side efficiency layer:
 *  1. TTL memory cache       -> instant revisits, fewer network calls
 *  2. In-flight dedup        -> StrictMode / rapid clicks never double-fire
 *  3. Concurrency limiter    -> max 4 simultaneous requests smooths backend load
 * ------------------------------------------------------------------------- */
const cache = new Map();
const inflight = new Map();
const queue = [];
let activeCount = 0;
const MAX_CONCURRENT = 4;
const MAX_CACHE_ENTRIES = 120;

function pumpQueue() {
  while (activeCount < MAX_CONCURRENT && queue.length > 0) {
    const task = queue.shift();
    activeCount += 1;
    Promise.resolve()
      .then(task.run)
      .then(task.resolve, task.reject)
      .finally(() => {
        activeCount -= 1;
        pumpQueue();
      });
  }
}

function enqueue(run) {
  return new Promise((resolve, reject) => {
    queue.push({ run, resolve, reject });
    pumpQueue();
  });
}

function cacheKey(url, params) {
  const clean = Object.entries(params || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return `${url}?${JSON.stringify(clean)}`;
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function setCached(key, value, ttlMs) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of cache) {
      if (v.expiresAt <= now) cache.delete(k);
    }
    while (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
  }
  // Demo fallback payloads expire quickly so real data recovers without stale mocks
  const ttl = value?.demo ? Math.min(ttlMs, 20000) : ttlMs;
  cache.set(key, { value, expiresAt: Date.now() + ttl });
}

function cachedGet(url, params, ttlMs) {
  const key = cacheKey(url, params);
  const hit = getCached(key);
  if (hit !== undefined) return Promise.resolve(hit);

  if (inflight.has(key)) return inflight.get(key);

  const promise = enqueue(() => api.get(url, { params }).then((r) => r.data))
    .then((data) => {
      setCached(key, data, ttlMs);
      return data;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

export function invalidateApiCache(prefix = null) {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

export const searchTicker = (query) =>
  cachedGet('/search', { q: query }, 5 * 60_000);

export const getStockData = (ticker, period = '1y', interval = '1d') =>
  cachedGet(`/stock/${ticker}`, { period, interval }, 90_000);

export const getIndicators = (ticker, period = '1y', indicators = 'sma,ema,rsi,macd,bollinger') =>
  cachedGet(`/indicators/${ticker}`, { period, indicators }, 90_000);

export const getPredictions = (ticker, days = 30) =>
  cachedGet(`/predict/${ticker}`, { days }, 4 * 60_000);

export const getSentiment = (ticker) =>
  cachedGet(`/sentiment/${ticker}`, undefined, 4 * 60_000);

export const getRecommendation = (ticker) =>
  cachedGet(`/recommend/${ticker}`, undefined, 2 * 60_000);

export const compareStocks = (tickers, period = '1y') =>
  cachedGet('/compare', { tickers: tickers.join(','), period }, 90_000);

export const getMarketPulse = () =>
  cachedGet('/market/pulse', undefined, 35_000);

export const healthCheck = () =>
  api.get('/health').then((r) => r.data);

export default api;
