import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

export const searchTicker = (query) =>
  api.get('/search', { params: { q: query } }).then(r => r.data);

export const getStockData = (ticker, period = '1y', interval = '1d') =>
  api.get(`/stock/${ticker}`, { params: { period, interval } }).then(r => r.data);

export const getIndicators = (ticker, period = '1y', indicators = 'sma,ema,rsi,macd,bollinger') =>
  api.get(`/indicators/${ticker}`, { params: { period, indicators } }).then(r => r.data);

export const getPredictions = (ticker, days = 30) =>
  api.get(`/predict/${ticker}`, { params: { days } }).then(r => r.data);

export const getSentiment = (ticker) =>
  api.get(`/sentiment/${ticker}`).then(r => r.data);

export const getRecommendation = (ticker) =>
  api.get(`/recommend/${ticker}`).then(r => r.data);

export const compareStocks = (tickers, period = '1y') =>
  api.get('/compare', { params: { tickers: tickers.join(','), period } }).then(r => r.data);

export const healthCheck = () =>
  api.get('/health').then(r => r.data);

export default api;
