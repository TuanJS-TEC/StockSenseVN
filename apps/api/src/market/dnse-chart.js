import { inTradingHours, vnToday } from './live-board.js';
import { createTtlCache } from './ttl-cache.js';

// DNSE (Entrade) public chart API for stocks: the same provider live-board.js uses for the index lines.
// Intraday candles (1, 5, 15, 30 minutes, 1 hour) for the symbol chart, and daily candles for listed stocks the
// database does not track. Prices come in thousand VND and leave here in VND, like SSI and daily_prices.
// ponytail: public, unofficial endpoint (no SLA); a broker data feed is the upgrade if it changes or rate-limits.
const DNSE_STOCK = 'https://services.entrade.com.vn/chart-api/v2/ohlcs/stock';
// Resolution -> days of history requested: enough to reach the latest session over a long holiday (Tết), plus the
// warm-up candles of its indicators.
export const INTRADAY_RESOLUTIONS = { 1: 14, 5: 14, 15: 14, 30: 21, '1H': 45 };
// Candles before the latest session sent along so MA50, RSI and MACD are already settled at its first candle.
export const INTRADAY_WARMUP = 60;
export const SYMBOL_PATTERN = /^[A-Z0-9.-]{1,12}$/;
const DAILY_YEARS = 20;
const RANGE_MONTHS = { '1m': 1, '3m': 3, '6m': 6, '1y': 12, all: null };

const toVnd = (value) => (value == null ? null : Math.round(value * 1000));

// DNSE { t, o, h, l, c, v } columns -> bars ({ time: unix seconds, open, high, low, close, volume }) in VND.
export function parseBars(payload) {
  const { t = [], o = [], h = [], l = [], c = [], v = [] } = payload ?? {};
  return t.map((time, i) => ({ time, open: toVnd(o[i]), high: toVnd(h[i]), low: toVnd(l[i]), close: toVnd(c[i]), volume: v[i] ?? null }))
    .filter((bar) => bar.close != null);
}

// Daily bars -> the /symbols/:symbol/prices shape. DNSE daily bars are already back-adjusted, so adj* = traded.
export function dailyPriceSeries(symbol, bars, range = '3m', now = new Date()) {
  const months = Object.hasOwn(RANGE_MONTHS, range) ? RANGE_MONTHS[range] : 3; // null = whole history
  const from = new Date(now);
  if (months) from.setUTCMonth(from.getUTCMonth() - months);
  const fromDate = months ? from.toISOString().slice(0, 10) : '';
  // A few DNSE days carry two bars (stamped 00:00Z and the usual 02:00Z); the chart needs one per date, so the
  // later, regular one wins.
  const byDate = new Map();
  for (const bar of bars) {
    const date = vnToday(new Date(bar.time * 1000));
    if (date < fromDate) continue;
    byDate.delete(date);
    byDate.set(date, { date, open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume, turnover: null,
      adjOpen: bar.open, adjHigh: bar.high, adjLow: bar.low, adjClose: bar.close });
  }
  const items = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!items.length) return null;
  return { symbol, currency: 'VND', interval: '1d', sourceStatus: 'dnse', latestDate: items.at(-1).date, items };
}

// The chart shows one session (the latest trading day, Vietnam calendar): its candles plus the warm-up before it.
export function latestSession(bars, warmup = INTRADAY_WARMUP) {
  if (!bars.length) return { sessionDate: null, warmup: 0, items: [] };
  const sessionDate = vnToday(new Date(bars.at(-1).time * 1000));
  let start = bars.length - 1;
  while (start > 0 && vnToday(new Date(bars[start - 1].time * 1000)) === sessionDate) start -= 1;
  const from = Math.max(0, start - warmup);
  return { sessionDate, warmup: start - from, items: bars.slice(from) };
}

export function createDnseChart({ fetchImpl = fetch, now = Date.now, maxEntries = 500 } = {}) {
  const cache = createTtlCache({ maxEntries, now });
  // Bars move every few seconds in the session; outside it they only change at the next open.
  const ttl = () => (inTradingHours(new Date(now())) ? 20_000 : 600_000);
  const intradayTtl = () => (inTradingHours(new Date(now())) ? 5_000 : 600_000);

  async function fetchBars(symbol, resolution, days) {
    const to = Math.floor(now() / 1000);
    const url = `${DNSE_STOCK}?symbol=${encodeURIComponent(symbol)}&resolution=${resolution}&from=${to - days * 86_400}&to=${to}`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(10_000), headers: { accept: 'application/json' } });
    if (response.status === 400) return []; // DNSE answers 400 "invalid symbol" for unknown codes
    if (!response.ok) throw new Error(`DNSE chart ${response.status}`);
    return parseBars(await response.json());
  }

  return {
    async intraday(symbol, resolution) {
      const bars = await cache.get(`${symbol}:${resolution}`, () => fetchBars(symbol, resolution, INTRADAY_RESOLUTIONS[resolution]), intradayTtl);
      return { symbol, resolution, currency: 'VND', source: 'dnse', ...latestSession(bars) };
    },
    // One cached full history per symbol, cut to the requested range.
    async daily(symbol, range) {
      const bars = await cache.get(`${symbol}:1D`, () => fetchBars(symbol, '1D', DAILY_YEARS * 366), ttl);
      return dailyPriceSeries(symbol, bars, range, new Date(now()));
    },
  };
}
