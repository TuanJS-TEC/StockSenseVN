// NV1 / UC-33: builds symbol_session_profile after the close, for use during the next session.
// σ and β come from daily_prices (adjusted closes) and market_index_daily (VNINDEX); the 15-minute volume marks come
// from DNSE 1-minute candles of the last 20 sessions. Nothing is estimated: a missing input leaves its field empty.
import { VOLUME_MARKS } from '@stocksense/core/session-band';

const DNSE_STOCK = 'https://services.entrade.com.vn/chart-api/v2/ohlcs/stock';
export const SIGMA_SESSIONS = 250;
export const VOLUME_SESSIONS = 20;
// 20 sessions reach back about 4 weeks; 45 days also covers Tết.
const MINUTE_DAYS = 45;

const vnDate = (unixSeconds) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(unixSeconds * 1000));
const vnMinute = (unixSeconds) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(unixSeconds * 1000)).map((part) => [part.type, part.value]));
  return Number(parts.hour) * 60 + Number(parts.minute);
};
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
const round = (value, digits) => (value == null || !Number.isFinite(value) ? null : Number(value.toFixed(digits)));

// daily: [{ date, close, adjClose, volume, turnover }] ascending; index: Map date -> VNINDEX close;
// minuteBars: [{ time, volume }] (DNSE 1-minute, any order).
export function buildProfile({ daily, index, minuteBars = [] }) {
  const closes = daily.map((row) => ({ date: row.date, close: row.adjClose ?? row.close })).filter((row) => row.close > 0);
  const returns = [];
  for (let i = 1; i < closes.length; i += 1) returns.push({ date: closes[i].date, r: closes[i].close / closes[i - 1].close - 1 });
  const last = returns.slice(-SIGMA_SESSIONS);
  let sigma = null;
  if (last.length >= 2) {
    const m = mean(last.map((x) => x.r));
    sigma = Math.sqrt(mean(last.map((x) => (x.r - m) ** 2))) * 100;
  }

  // β against VN-Index over the same sessions, only on dates both series have.
  const indexReturns = new Map();
  const indexDates = [...index.keys()].sort();
  for (let i = 1; i < indexDates.length; i += 1) indexReturns.set(indexDates[i], index.get(indexDates[i]) / index.get(indexDates[i - 1]) - 1);
  const paired = last.filter((x) => indexReturns.has(x.date)).map((x) => [x.r, indexReturns.get(x.date)]);
  let beta = null;
  if (paired.length >= 20) {
    const ms = mean(paired.map((p) => p[0]));
    const mm = mean(paired.map((p) => p[1]));
    const cov = mean(paired.map(([s, m]) => (s - ms) * (m - mm)));
    const varM = mean(paired.map(([, m]) => (m - mm) ** 2));
    beta = varM > 0 ? cov / varM : null;
  }

  const recent = daily.slice(-VOLUME_SESSIONS);
  const vol20 = recent.length ? mean(recent.map((row) => Number(row.volume) || 0)) : null;
  const adv20 = recent.length ? mean(recent.map((row) => Number(row.turnover) || (Number(row.volume) || 0) * (row.close || 0))) : null;

  // Cumulative volume at each 15-minute mark, averaged over the last 20 sessions that have minute candles.
  const sessionDates = new Set(recent.map((row) => row.date));
  const bySession = new Map();
  for (const bar of minuteBars) {
    const date = vnDate(bar.time);
    if (!sessionDates.has(date) || !(bar.volume >= 0)) continue;
    if (!bySession.has(date)) bySession.set(date, []);
    bySession.get(date).push({ minute: vnMinute(bar.time), volume: bar.volume });
  }
  const buckets = {};
  if (bySession.size) {
    for (const mark of VOLUME_MARKS) {
      const totals = [...bySession.values()].map((bars) => bars.filter((b) => b.minute < mark).reduce((sum, b) => sum + b.volume, 0));
      buckets[String(mark)] = Math.round(mean(totals));
    }
  }

  return {
    sessions: last.length,
    sigma250Pct: round(sigma, 4),
    beta250: round(beta, 4),
    betaSessions: paired.length,
    adv20Value: round(adv20, 2),
    vol20: round(vol20, 2),
    volBuckets: buckets,
    minuteSessions: bySession.size,
  };
}

export async function fetchMinuteBars(symbol, { fetchImpl = fetch, now = Date.now() } = {}) {
  const to = Math.floor(now / 1000);
  const url = `${DNSE_STOCK}?symbol=${encodeURIComponent(symbol)}&resolution=1&from=${to - MINUTE_DAYS * 86_400}&to=${to}`;
  const response = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`DNSE ${symbol}: HTTP ${response.status}`);
  const { t = [], v = [] } = await response.json();
  return t.map((time, i) => ({ time, volume: v[i] ?? null }));
}

export async function runSessionProfile({ pool, fetchImpl = fetch, logger = console, now = Date.now() }) {
  const { rows: symbols } = await pool.query(`SELECT symbol FROM symbols WHERE is_enabled ORDER BY symbol`);
  const { rows: indexRows } = await pool.query(`SELECT trade_date::text AS date, close FROM market_index_daily
    WHERE code='VNINDEX' ORDER BY trade_date DESC LIMIT $1`, [SIGMA_SESSIONS + 30]);
  const index = new Map(indexRows.map((row) => [row.date, Number(row.close)]));
  let written = 0;
  let minuteFailures = 0;
  for (const { symbol } of symbols) {
    const { rows } = await pool.query(`SELECT trade_date::text AS date, close, adj_close, volume, turnover FROM (
        SELECT * FROM daily_prices WHERE symbol=$1 ORDER BY trade_date DESC LIMIT $2) recent ORDER BY trade_date`, [symbol, SIGMA_SESSIONS + 1]);
    if (rows.length < 2) continue;
    const daily = rows.map((row) => ({ date: row.date, close: Number(row.close), adjClose: row.adj_close == null ? null : Number(row.adj_close),
      volume: row.volume == null ? null : Number(row.volume), turnover: row.turnover == null ? null : Number(row.turnover) }));
    let minuteBars = [];
    try {
      minuteBars = await fetchMinuteBars(symbol, { fetchImpl, now });
    } catch (error) {
      minuteFailures += 1;
      logger.warn(`[StockSense session profile] ${symbol}: no minute candles (${error.message}); volume compares with the whole day.`);
    }
    const p = buildProfile({ daily, index, minuteBars });
    await pool.query(`INSERT INTO symbol_session_profile
      (symbol, trade_date, sessions, sigma250_pct, beta250, beta_sessions, adv20_value, vol20, vol_buckets, minute_sessions, computed_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,now())
      ON CONFLICT (symbol, trade_date) DO UPDATE SET sessions=EXCLUDED.sessions, sigma250_pct=EXCLUDED.sigma250_pct,
        beta250=EXCLUDED.beta250, beta_sessions=EXCLUDED.beta_sessions, adv20_value=EXCLUDED.adv20_value, vol20=EXCLUDED.vol20,
        vol_buckets=EXCLUDED.vol_buckets, minute_sessions=EXCLUDED.minute_sessions, computed_at=now()`,
    [symbol, daily.at(-1).date, p.sessions, p.sigma250Pct, p.beta250, p.betaSessions, p.adv20Value, p.vol20, JSON.stringify(p.volBuckets), p.minuteSessions]);
    written += 1;
  }
  return { symbols: symbols.length, written, minuteFailures, indexSessions: index.size };
}
