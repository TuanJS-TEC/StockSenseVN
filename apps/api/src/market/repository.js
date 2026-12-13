import { createHash } from 'node:crypto';
import { marketMock } from '../../../../mocks/market.js';
import { confirmedThroughFrom, intersectRanges, mergeRanges } from '@stocksense/core/calendar';
import { vnDate } from '@stocksense/core/settlement';
import { buildBoardQuote } from '@stocksense/core/price-board';
import { defaultWindow, mapNlpNews, newsPulse, vnDayRange } from './nlp-news.js';
import { applyForecastState, bandCutoff } from './session-band.js';
import { relativeStrength } from './relative-strength.js';
import { annualRoe } from './roe.js';
import { flowSignals } from './netflows.js';
import { interbankLight } from './interbank.js';
import { createTtlCache } from './ttl-cache.js';

const number = (value) => value === null || value === undefined ? null : Number(value);
// Months of daily bars returned for each chart range.
const RANGE_MONTHS = { '1m': 1, '3m': 3, '6m': 6, '1y': 12, all: 600 };
export const PRICE_RANGES = Object.keys(RANGE_MONTHS);
// SSI index code -> code and label used by the web overview strip.
// Index baskets of a symbol, VN30 first (fixed lists in index_memberships).
const INDICES_SQL = `ARRAY(SELECT m.index_code FROM index_memberships m WHERE m.symbol = s.symbol
  ORDER BY array_position(ARRAY['VN30','VN100','HNX30'], m.index_code)) AS indices`;
const INDEX_CODES = { VNINDEX: ['VNINDEX', 'VN-Index'], HNXINDEX: ['HNX', 'HNX-Index'], VN30: ['VN30', 'VN30'] };

// Calendar from its table rows (spec 2026-11-29-market-calendar-coverage, section 3). A day is confirmed only inside the
// overlap of the HOSE ranges and the HNX ranges.
// shortcut: one calendar for every symbol (plus per-symbol halts); split per exchange when a symbol needs its own sessions.
export function buildCalendar({ holidayRows, inferredRows, coverageRows, exceptionRows, today }) {
  const byExchange = (code) => mergeRanges(coverageRows.filter((row) => row.exchange === code).map(({ from, to }) => ({ from, to })));
  const ranges = intersectRanges(byExchange('HOSE'), byExchange('HNX'));
  const days = holidayRows.map((row) => row.day);
  const exceptions = {};
  for (const row of exceptionRows) (exceptions[row.symbol] ??= []).push({ from: row.from, to: row.to, reason: row.reason });
  const version = createHash('sha1').update(JSON.stringify({ days, ranges, exceptions })).digest('hex').slice(0, 12);
  return { days, inferred: inferredRows.map((row) => row.day), names: Object.fromEntries([...holidayRows, ...inferredRows].map((row) => [row.day, row.name])),
    ranges, confirmedThrough: confirmedThroughFrom(ranges, today), version, exceptions };
}

export function createFixtureMarketRepository() {
  const bySymbol = (symbol) => marketMock.symbols.items.find((item) => item.symbol === symbol.toUpperCase());
  // Fixture data is a fixed sample day: its forecasts count as current for that day.
  // Fixtures carry no confirmed range, so every due date is "chưa xác nhận" there.
  const fixtureCalendar = () => buildCalendar({ holidayRows: (marketMock.status.holidays ?? []).map((day) => ({ day, name: null })), inferredRows: [],
    coverageRows: [], exceptionRows: [], today: vnDate(Date.now()) });
  const fixtureState = () => ({ hasRangeBatch: marketMock.symbols.items.some((item) => item.forecasts?.t2?.range), cutoff: marketMock.status.dataDate,
    calendar: fixtureCalendar() });
  return {
    async status() { return structuredClone(marketMock.status); },
    async summary() { return structuredClone(marketMock.summary); },
    async symbols({ q = '', exchange = '' } = {}) {
      const needle = q.trim().toUpperCase();
      const items = marketMock.symbols.items.filter((item) =>
        (!needle || item.symbol.includes(needle) || item.name.toUpperCase().includes(needle)) &&
        (!exchange || item.exchange === exchange));
      return { total: items.length, items: structuredClone(items) };
    },
    async screener(filters = {}) {
      const { items } = await this.symbols({ exchange: filters.exchange ?? '' });
      const matches = items.filter((item) =>
        (!filters.index || item.indices.includes(filters.index)) &&
        (!filters.industry || item.industry === filters.industry) &&
        (filters.minPrice == null || item.closePrice >= filters.minPrice) &&
        (filters.maxPrice == null || item.closePrice <= filters.maxPrice) &&
        (filters.minChange == null || item.changePercent >= filters.minChange) &&
        (filters.maxChange == null || item.changePercent <= filters.maxChange) &&
        (filters.minTurnover == null || item.averageTurnover20d >= filters.minTurnover));
      return { total: matches.length, items: sortScreener(matches, filters) };
    },
    async industries() { return { items: [...new Set(marketMock.symbols.items.map((item) => item.industry).filter(Boolean))].sort() }; },
    async symbol(symbol) {
      const item = bySymbol(symbol);
      return item ? applyForecastState(structuredClone(item), fixtureState()) : null;
    },
    async calendar() { return fixtureCalendar(); },
    async sessionProfile() { return null; },
    async sessionProfiles() { return []; },
    // End-of-day board built from the fixture close and change (no previous bar in fixtures).
    async board() {
      const items = marketMock.symbols.items.map((item) => {
        const previousClose = Math.round(item.closePrice / (1 + item.changePercent / 100));
        const latest = { date: marketMock.status.dataDate, open: previousClose, high: Math.max(previousClose, item.closePrice),
          low: Math.min(previousClose, item.closePrice), close: item.closePrice, volume: null, turnover: null };
        return { symbol: item.symbol, name: item.name, exchange: item.exchange, industry: item.industry,
          indices: item.indices, analysisEnabled: item.analysisEnabled,
          ...buildBoardQuote(item.exchange, latest, { close: previousClose }),
          forecasts: { t2: item.forecasts?.t2 ?? null, t5: item.forecasts?.t5 ?? null }, priceDataStatus: 'demo' };
      }).map((item) => applyForecastState(item, fixtureState()));
      return { date: marketMock.status.dataDate, items };
    },
    async prices(symbol, range = '3m') {
      const item = bySymbol(symbol);
      if (!item) return null;
      const count = Math.min(RANGE_MONTHS[range] ?? 3, 12) * 20;
      const seed = [...symbol].reduce((sum, char) => sum + char.charCodeAt(0), 0);
      const items = Array.from({ length: count }, (_, index) => {
        const drift = ((index * (seed % 7 + 3)) % 17 - 8) / 100;
        const wave = Math.sin((index + seed) / 3) * 0.012;
        const close = Math.round(item.closePrice * (0.91 + index * 0.003 + drift * 0.01 + wave));
        return { date: new Date(Date.UTC(2026, 9, 7 - (count - 1 - index))).toISOString().slice(0, 10), close, volume: 1_000_000 + index * 127 };
      });
      items.at(-1).close = item.closePrice;
      items.forEach((bar, index) => {
        bar.open = index ? items[index - 1].close : bar.close;
        bar.high = Math.max(bar.open, bar.close);
        bar.low = Math.min(bar.open, bar.close);
        bar.turnover = bar.close * bar.volume;
        Object.assign(bar, { adjOpen: bar.open, adjHigh: bar.high, adjLow: bar.low, adjClose: bar.close });
      });
        return { symbol: symbol.toUpperCase(), currency: 'VND', interval: '1d', sourceStatus: 'demo', latestDate: items.at(-1).date, items };
    },
    async nlpNews(symbol, { from, to }) { return bySymbol(symbol) ? { from, to, items: [] } : null; },
    async nlpNewsTimes(symbol) { return bySymbol(symbol) ? { items: [] } : null; },
    async forecastHistory(symbol) { return bySymbol(symbol) ? { modelVersion: null, items: [] } : null; },
    async news(symbol) {
      const item = bySymbol(symbol);
      if (!item) return null;
      return { items: [
        { id: `${item.symbol}-news-1`, title: `${item.name}: cập nhật hoạt động kinh doanh`, summary: 'Tin mẫu để hoàn thiện luồng giao diện. Nội dung thực tế cần được cấp phép và xác minh nguồn.', source: 'StockSense Demo', publishedAt: '2026-10-07T09:30:00+07:00', sentiment: 'neutral', url: null },
        { id: `${item.symbol}-news-2`, title: `Diễn biến đáng chú ý quanh cổ phiếu ${item.symbol}`, summary: 'Bản tin minh họa; chưa phải dữ liệu tin tức thực tế.', source: 'StockSense Demo', publishedAt: '2026-10-06T14:15:00+07:00', sentiment: 'positive', url: null },
      ] };
    },
  };
}

// FORECAST_MODEL_VERSION pins the model version the app reads (unset: the newest batch of any version). It is the
// way back after a model switch: stored batches are immutable and the newest one wins otherwise.
export function createPostgresMarketRepository(pool, { modelVersion = process.env.FORECAST_MODEL_VERSION || null } = {}) {
  if (modelVersion && !/^[a-z0-9][a-z0-9.-]*$/.test(modelVersion)) {
    throw new Error(`FORECAST_MODEL_VERSION is not a model version: ${modelVersion}`);
  }
  const served = modelVersion ? `WHERE model_version = '${modelVersion}' ` : '';
  const latestCte = latestBatchCte(served);
  const symbolSelect = symbolSelectSql(latestCte);
  // Relative strength ranks every enabled symbol at once; daily bars change once a session, so keep it 5 minutes.
  const rsCache = createTtlCache({ maxEntries: 1 });
  const rsMap = () => rsCache.get('rs', async () => {
    const [{ rows: bars }, { rows: vn30 }] = await Promise.all([
      // 90 calendar days covers 21 sessions across Tết.
      pool.query(`WITH rs_bars AS (SELECT p.symbol, p.trade_date::text AS trade_date, p.close, p.adj_close,
          row_number() OVER (PARTITION BY p.symbol ORDER BY p.trade_date DESC)::int AS n
        FROM daily_prices p JOIN symbols s ON s.symbol = p.symbol AND s.is_enabled
        WHERE p.trade_date > timezone('Asia/Ho_Chi_Minh', now())::date - 90)
        SELECT * FROM rs_bars WHERE n IN (1, 6, 21)`),
      pool.query(`SELECT trade_date::text AS trade_date, close FROM market_index_daily
        WHERE code = 'VN30' AND trade_date > timezone('Asia/Ho_Chi_Minh', now())::date - 90`),
    ]);
    return relativeStrength(bars, vn30);
  }, 300_000).catch((error) => {
    // RS is extra context: a failed scan must not take the pop-up, screener or chat down. Not cached, so the next call retries.
    console.error('[StockSense API] relative strength unavailable', error.message);
    return Object.assign(new Map(), { unavailable: true }); // tells "could not read" from "no data" (chat)
  });
  // Net flows (migration 036) of every enabled symbol, refreshed once a day by AI_Core: same 5-minute cache, same fail-soft.
  const flowCache = createTtlCache({ maxEntries: 1 });
  const flowMap = () => flowCache.get('flows', async () => {
    const [{ rows }, { rows: asOfRows }, { rows: closes }] = await Promise.all([
      pool.query(`WITH flow_rows AS (SELECT f.symbol, f.trade_date::text AS trade_date, f.investor, f.buy_value, f.sell_value, f.net_value,
          row_number() OVER (PARTITION BY f.symbol, f.investor ORDER BY f.trade_date DESC) AS n
        FROM investor_netflows f WHERE f.trade_date > timezone('Asia/Ho_Chi_Minh', now())::date - 90)
        SELECT * FROM flow_rows WHERE n <= 25`),
      pool.query('SELECT investor, max(trade_date)::text AS as_of FROM investor_netflows GROUP BY investor /* flow_as_of */'),
      // 90 calendar days covers the 21 sessions of the window across Tết, as for relative strength.
      pool.query(`WITH flow_closes AS (SELECT p.symbol, p.trade_date::text AS trade_date, p.close,
          row_number() OVER (PARTITION BY p.symbol ORDER BY p.trade_date DESC) AS n
        FROM daily_prices p JOIN symbols s ON s.symbol = p.symbol AND s.is_enabled
        WHERE p.trade_date > timezone('Asia/Ho_Chi_Minh', now())::date - 90)
        SELECT * FROM flow_closes WHERE n <= 30`),
    ]);
    const group = (list) => list.reduce((map, row) => map.set(row.symbol, [...(map.get(row.symbol) ?? []), row]), new Map());
    const bySymbol = group(rows); const closesBySymbol = group(closes);
    const out = new Map();
    const asOf = Object.fromEntries(asOfRows.map((row) => [row.investor, row.as_of]));
    for (const [symbol, list] of bySymbol) out.set(symbol, flowSignals(list, closesBySymbol.get(symbol) ?? [], asOf));
    return out;
  }, 300_000).catch((error) => {
    console.error('[StockSense API] net flows unavailable', error.message);
    return Object.assign(new Map(), { unavailable: true });
  });
  // Interbank rates (migration 037) change once a day; fail-soft like the flows.
  const rateCache = createTtlCache({ maxEntries: 1 });
  const interbank = () => rateCache.get('rates', async () => {
    const { rows } = await pool.query(`SELECT trade_date::text AS trade_date, on_rate, w1_rate FROM interbank_rates
      ORDER BY trade_date DESC LIMIT 300`);
    return interbankLight(rows);
  }, 300_000).catch((error) => {
    console.error('[StockSense API] interbank rates unavailable', error.message);
    return { unavailable: true }; // summary() turns this into interbank: null, interbankUnavailable: true
  });
  async function latestBatch(client = pool) {
    const { rows } = await client.query(`SELECT id, to_char(data_date, 'YYYY-MM-DD') AS data_date,
      batch_completed_at, model_version, state, source_status,
      EXISTS (SELECT 1 FROM forecast_ranges r WHERE r.batch_id = b.id) AS has_ranges
      FROM market_batches b ${served}ORDER BY has_ranges DESC, data_date DESC, id DESC LIMIT 1`);
    return rows[0] ?? null;
  }

  // Exchange holidays, confirmed ranges and symbol halts, cached: they change only when an admin or the sync adds some.
  let holidayCache = null;
  async function calendar() {
    if (holidayCache && Date.now() - holidayCache.at < 600_000) return holidayCache.value;
    // Weekdays of the last 120 days between two VN-Index sessions without a session of their own (an exchange holiday
    // nobody entered yet) are kept apart as `inferred`: the band cut-off skips them, but they never count as confirmed.
    const [{ rows: holidayRows }, { rows: inferredRows }, { rows: coverageRows }, { rows: exceptionRows }] = await Promise.all([
      pool.query('SELECT holiday::text AS day, name FROM market_holidays ORDER BY 1'),
      pool.query(`SELECT d::date::text AS day, 'Không có phiên (theo dữ liệu VN-Index)' AS name FROM generate_series(
          (SELECT min(trade_date) FROM market_index_daily WHERE code = 'VNINDEX' AND trade_date > timezone('Asia/Ho_Chi_Minh', now())::date - 120),
          (SELECT max(trade_date) FROM market_index_daily WHERE code = 'VNINDEX'), interval '1 day') d
        WHERE extract(isodow FROM d) < 6
          AND NOT EXISTS (SELECT 1 FROM market_index_daily m WHERE m.code = 'VNINDEX' AND m.trade_date = d::date)
          AND NOT EXISTS (SELECT 1 FROM market_holidays h WHERE h.holiday = d::date)
      ORDER BY 1`),
      pool.query(`SELECT exchange, covers_from::text AS "from", covers_to::text AS "to" FROM market_calendar_coverage`),
      pool.query(`SELECT symbol, halt_from::text AS "from", halt_to::text AS "to", reason FROM symbol_session_exceptions ORDER BY symbol, halt_from`),
    ]);
    const value = buildCalendar({ holidayRows, inferredRows, coverageRows, exceptionRows, today: vnDate(Date.now()) });
    holidayCache = { at: Date.now(), value };
    return value;
  }
  async function forecastContext() {
    const cal = await calendar();
    return { cutoff: bandCutoff(Date.now(), [...cal.days, ...cal.inferred]), calendar: cal };
  }

  // FR-M2-07: a symbol's data is "stale" when its last bar is older than the market's last session,
  // and "missing news" when the default news list (VN days today-7..today) is empty although its news is followed.
  async function readSymbol(symbol) {
    const rs = rsMap(); // in parallel with the reads below
    const flows = flowMap();
    const roe = pool.query('SELECT fiscal_year, net_profit, equity FROM annual_financials WHERE symbol = $1', [symbol.toUpperCase()])
      .then((read) => ({ value: annualRoe(read.rows) })).catch((error) => {
        console.error('[StockSense API] annual financials unavailable', error.message);
        return { value: null, unavailable: true };
      });
    const valuation = pool.query(`SELECT trade_date::text AS trade_date, close, eps, pe, pb, fiscal_period, shares_pending
        FROM symbol_valuations WHERE symbol = $1`, [symbol.toUpperCase()])
      .then((read) => ({ value: mapValuation(read.rows[0]) })).catch((error) => {
        console.error('[StockSense API] valuations unavailable', error.message);
        return { value: null, unavailable: true };
      });
    const { rows } = await pool.query(`${symbolSelect}
      WHERE price.close_price IS NOT NULL AND s.symbol = $1 AND s.is_enabled = true LIMIT 1`, [symbol.toUpperCase()]);
    if (!rows[0]) return null;
    const item = applyForecastState(mapSymbol(rows[0]), { hasRangeBatch: rows[0].batch_id != null, ...(await forecastContext()) });
    const window = defaultWindow(new Date());
    const { rows: flags } = await pool.query(`SELECT
        (SELECT max(trade_date)::text FROM daily_prices WHERE source = 'ssi') AS market_date,
        (SELECT count(*)::integer FROM nlp_news WHERE symbol = $1 AND published_at >= $2 AND published_at < $3) AS recent_news,
        (SELECT news_tracked FROM symbols WHERE symbol = $1) AS news_tracked, pulse.*
      FROM (SELECT count(*) FILTER (WHERE published_at >= now() - interval '24 hours')::int AS count_24h,
          count(*) FILTER (WHERE published_at < now() - interval '24 hours')::int AS count_30d,
          avg(p_pos - p_neg) FILTER (WHERE published_at >= now() - interval '24 hours' AND NOT uncertain) AS sentiment_24h,
          avg(p_pos - p_neg) FILTER (WHERE published_at < now() - interval '24 hours' AND NOT uncertain) AS sentiment_30d
        FROM nlp_news WHERE symbol = $1 AND relation = 'direct' AND published_at >= now() - interval '31 days') pulse`, [item.symbol, window.start, window.end]);
    const stalePrice = Boolean(flags[0].market_date && item.priceDate && item.priceDate < flags[0].market_date);
    const recentNews = flags[0].recent_news;
    const newsTracked = flags[0].news_tracked !== false;
    const missingNews = newsTracked && recentNews === 0;
    const [rsRead, flowRead, roeRead, valuationRead] = [await rs, await flows, await roe, await valuation];
    // dataUnavailable: reads that failed (as opposed to "no data"), so the chat can say which one it is.
    const dataUnavailable = [...(rsRead.unavailable ? ['relativeStrength'] : []), ...(flowRead.unavailable ? ['flows'] : []), ...(roeRead.unavailable ? ['roe'] : []),
      ...(valuationRead.unavailable ? ['valuation'] : [])];
    return { ...item, relativeStrength: rsRead.get(item.symbol) ?? null, flows: flowRead.get(item.symbol) ?? null, roe: roeRead.value, valuation: valuationRead.value, dataUnavailable,
      newsPulse: newsTracked ? newsPulse(flags[0]) : null, dataFlags: { stalePrice, newsTracked, missingNews, recentNews }, dataStatus: stalePrice ? 'stale' : missingNews ? 'missing_news' : 'complete' };
  }

  async function enabledSymbol(code) {
    const { rowCount } = await pool.query('SELECT 1 FROM symbols WHERE symbol = $1 AND is_enabled = true', [code]);
    return rowCount > 0;
  }

  return {
    async status() {
      const batch = await latestBatch();
      if (!batch) return null;
      // Daily prices are synced from SSI independently of the forecast batch, so report both dates.
      const [{ rows }, holidays] = await Promise.all([
        pool.query(`SELECT max(trade_date)::text AS latest_price_date,
          (timezone('Asia/Ho_Chi_Minh', now())::date - 60)::text AS window_from, (timezone('Asia/Ho_Chi_Minh', now())::date + 90)::text AS window_to
          FROM daily_prices WHERE source='ssi'`),
        calendar(),
      ]);
      return {
        dataDate: batch.data_date,
        latestPriceDate: rows[0]?.latest_price_date ?? null,
        batchCompletedAt: batch.batch_completed_at?.toISOString() ?? null,
        modelVersion: batch.model_version,
        state: batch.state,
        sourceStatus: batch.source_status,
        // Same calendar as the bands (entered holidays plus weekdays the market data shows had no session).
        holidays: [...holidays.days, ...holidays.inferred].sort().filter((day) => day >= rows[0].window_from && day <= rows[0].window_to),
        calendarConfirmedThrough: holidays.confirmedThrough,
        calendarVersion: holidays.version,
        // NV1/NV2: whether price bands exist and are current (no_model_data / stale / ok).
        forecastStatus: !batch.has_ranges ? 'no_model_data' : batch.data_date < (await forecastContext()).cutoff ? 'stale' : 'ok',
      };
    },
    calendar,
    // UC-33 on the board: the newest profile of every enabled symbol.
    async sessionProfiles() {
      const { rows } = await pool.query(`SELECT DISTINCT ON (p.symbol) p.symbol, p.trade_date::text AS trade_date, p.sessions, p.sigma250_pct,
          p.beta250, p.beta_sessions, p.adv20_value, p.vol20, p.vol_buckets, p.minute_sessions, p.computed_at
        FROM symbol_session_profile p JOIN symbols s ON s.symbol = p.symbol AND s.is_enabled ORDER BY p.symbol, p.trade_date DESC`);
      return rows.map(mapProfile);
    },
    // UC-33: the newest pulse profile of a symbol (built after each close by the worker job session.profile).
    async sessionProfile(symbol) {
      const { rows } = await pool.query(`SELECT p.symbol, p.trade_date::text AS trade_date, p.sessions, p.sigma250_pct, p.beta250, p.beta_sessions,
          p.adv20_value, p.vol20, p.vol_buckets, p.minute_sessions, p.computed_at
        FROM symbol_session_profile p JOIN symbols s ON s.symbol = p.symbol AND s.is_enabled
        WHERE p.symbol = $1 ORDER BY p.trade_date DESC LIMIT 1`, [symbol.toUpperCase()]);
      return rows[0] ? mapProfile(rows[0]) : null;
    },
    // FR-M1-06: real SSI indices and breadth of the tracked symbols; label shares still come from the forecast batch.
    async summary() {
      const liquidity = interbank(); // in parallel with the reads below
      const batch = await latestBatch();
      const [indexResult, summaryResult, board] = await Promise.all([
        pool.query(`SELECT DISTINCT ON (code) code, trade_date::text AS date, close, change_points, change_percent
          FROM market_index_daily ORDER BY code, trade_date DESC`),
        batch ? pool.query(`SELECT advances, nochanges, declines, labels_up, labels_hold, labels_down, vol_low, vol_normal, vol_high FROM market_summary WHERE batch_id = $1`, [batch.id]) : { rows: [] },
        this.board(),
      ]);
      const summary = summaryResult.rows[0];
      let indices;
      if (indexResult.rows.length) {
        indices = indexResult.rows.map((row) => ({ code: INDEX_CODES[row.code]?.[0] ?? row.code, label: INDEX_CODES[row.code]?.[1] ?? row.code,
          value: number(row.close), changePoints: number(row.change_points), changePercent: number(row.change_percent), date: row.date, source: 'ssi' }));
      } else if (batch) {
        const { rows } = await pool.query(`SELECT code, label, value, change_points, change_percent FROM market_indices WHERE batch_id = $1 ORDER BY code`, [batch.id]);
        indices = rows.map((row) => ({ code: row.code, label: row.label, value: number(row.value), changePoints: number(row.change_points), changePercent: number(row.change_percent), source: 'demo' }));
      } else return null;
      const tone = (item) => item.tones.close;
      const breadth = board.items.length
        ? { advances: board.items.filter((item) => ['up', 'ceiling'].includes(tone(item))).length,
          nochanges: board.items.filter((item) => tone(item) === 'ref').length,
          declines: board.items.filter((item) => ['down', 'floor'].includes(tone(item))).length,
          scope: 'tracked', total: board.items.length, date: board.date }
        : { advances: summary?.advances ?? 0, nochanges: summary?.nochanges ?? 0, declines: summary?.declines ?? 0, scope: 'demo' };
      return {
        indices,
        breadth,
        labelDistribution: summary ? { up: summary.labels_up, hold: summary.labels_hold, down: summary.labels_down } : null,
        volatilityLevels: summary ? { low: summary.vol_low, normal: summary.vol_normal, high: summary.vol_high } : null,
        ...(await liquidity.then((r) => ({ interbank: r?.unavailable ? null : r, interbankUnavailable: Boolean(r?.unavailable) }))),
      };
    },
    async symbols({ q = '', exchange = '' } = {}) {
      const { rows } = await pool.query(`${symbolSelect}
        WHERE price.close_price IS NOT NULL AND s.is_enabled = true AND ($1 = '' OR s.exchange = $1)
          AND ($2 = '' OR position($2 in upper(s.symbol)) > 0 OR position($2 in upper(s.name)) > 0)
        ORDER BY s.symbol`, [exchange, q.trim().toUpperCase()]);
      const context = await forecastContext();
      const items = rows.map((row) => applyForecastState(mapSymbol(row), { hasRangeBatch: row.batch_id != null, ...context }));
      return { total: items.length, items };
    },
    async screener(filters = {}) {
      const [rs, flows] = await Promise.all([rsMap(), flowMap()]);
      const { rows } = await pool.query(`SELECT s.symbol, s.name, s.exchange, s.industry, s.analysis_enabled, ${INDICES_SQL},
          price.close_price, price.change_percent, price.average_turnover_20d,
          price.trade_date::text AS price_date, price.source AS price_source
        FROM symbols s
        LEFT JOIN LATERAL (
          SELECT p.close AS close_price, p.trade_date, p.source,
            CASE WHEN previous.close IS NULL OR previous.close=0 THEN 0
              ELSE round(((p.close-previous.close)/previous.close*100)::numeric, 4) END AS change_percent,
            turnover.average_turnover_20d
          FROM daily_prices p
          LEFT JOIN LATERAL (SELECT close FROM daily_prices WHERE symbol=p.symbol AND trade_date<p.trade_date ORDER BY trade_date DESC LIMIT 1) previous ON true
          LEFT JOIN LATERAL (SELECT avg(turnover) AS average_turnover_20d FROM (
            SELECT turnover FROM daily_prices WHERE symbol=p.symbol AND turnover IS NOT NULL AND trade_date<=p.trade_date ORDER BY trade_date DESC LIMIT 20
          ) recent) turnover ON true
          WHERE p.symbol=s.symbol ORDER BY p.trade_date DESC LIMIT 1
        ) price ON true
        WHERE s.is_enabled=true AND price.close_price IS NOT NULL
          AND ($1 = '' OR s.exchange = $1)
          AND ($2::numeric IS NULL OR price.close_price >= $2)
          AND ($3::numeric IS NULL OR price.close_price <= $3)
          AND ($4::numeric IS NULL OR price.change_percent >= $4)
          AND ($5::numeric IS NULL OR price.change_percent <= $5)
          AND ($6::numeric IS NULL OR price.average_turnover_20d >= $6)
          AND ($7 = '' OR s.industry = $7)
          AND ($8 = '' OR EXISTS (SELECT 1 FROM index_memberships m WHERE m.symbol = s.symbol AND m.index_code = $8))
        ORDER BY s.symbol LIMIT 1000`, [filters.exchange ?? '', filters.minPrice ?? null,
        filters.maxPrice ?? null, filters.minChange ?? null, filters.maxChange ?? null,
        filters.minTurnover ?? null, filters.industry ?? '', filters.index ?? '']);
      const items = rows.map((row) => ({
        symbol: row.symbol, name: row.name, exchange: row.exchange, industry: row.industry,
        indices: row.indices, analysisEnabled: row.analysis_enabled,
        closePrice: number(row.close_price), changePercent: number(row.change_percent) ?? 0,
        averageTurnover20d: number(row.average_turnover_20d) ?? 0,
        priceDate: row.price_date, priceDataStatus: row.price_source === 'ssi' ? 'live' : 'demo',
        rs20: rs.get(row.symbol)?.rs20 ?? null,
        foreignNet20: flows.get(row.symbol)?.foreign?.net20 ?? null,
      }));
      return { total: items.length, items: sortScreener(items, filters) };
    },
    async industries() {
      const { rows } = await pool.query('SELECT DISTINCT industry FROM symbols WHERE is_enabled=true AND industry IS NOT NULL ORDER BY industry');
      return { items: rows.map((row) => row.industry) };
    },
    symbol: readSymbol,
    // End-of-day price board: last two bars per enabled symbol give reference, ceiling and floor.
    async board() {
      const { rows } = await pool.query(`WITH ${latestCte}
        SELECT s.symbol, s.name, s.exchange, s.industry, s.analysis_enabled, ${INDICES_SQL}, bars.items AS bars, latest.id AS batch_id,
          ${FORECAST_COLS}
        FROM symbols s
        LEFT JOIN latest ON true
        ${FORECAST_JOINS}
        LEFT JOIN LATERAL (
          SELECT json_agg(bar ORDER BY bar.date DESC) AS items FROM (
            SELECT p.trade_date::text AS date, p.open, p.high, p.low, p.close, p.volume, p.turnover, p.adj_close, p.source
            FROM daily_prices p
            WHERE p.symbol = s.symbol
              AND (p.source = 'ssi' OR NOT EXISTS (SELECT 1 FROM daily_prices real WHERE real.symbol = p.symbol AND real.source = 'ssi'))
            ORDER BY p.trade_date DESC LIMIT 2
          ) bar
        ) bars ON true
        WHERE s.is_enabled = true AND bars.items IS NOT NULL
        ORDER BY s.symbol`);
      const context = await forecastContext();
      const toBar = (bar) => bar && { date: bar.date, open: number(bar.open), high: number(bar.high), low: number(bar.low),
        close: number(bar.close), volume: number(bar.volume), turnover: number(bar.turnover), adjClose: number(bar.adj_close) };
      const items = rows.map((row) => ({
        symbol: row.symbol, name: row.name, exchange: row.exchange, industry: row.industry,
        indices: row.indices, analysisEnabled: row.analysis_enabled,
        ...buildBoardQuote(row.exchange, toBar(row.bars[0]), toBar(row.bars[1])),
        forecasts: row.analysis_enabled ? { t2: forecastOf(row, 't2'), t5: forecastOf(row, 't5') } : { t2: null, t5: null },
        priceDataStatus: row.bars[0].source === 'ssi' ? 'live' : 'demo',
      })).map((item, index) => applyForecastState(item, { hasRangeBatch: rows[index].batch_id != null, ...context }));
      const date = items.reduce((max, item) => (item.date && item.date > max ? item.date : max), '');
      return { date: date || null, items };
    },
    async prices(symbol, range = '3m') {
      const monthCount = RANGE_MONTHS[range] ?? 3;
      const { rows } = await pool.query(`SELECT p.symbol, p.trade_date::text AS date, p.open, p.high, p.low, p.close, p.volume, p.turnover, p.source,
          p.adj_open, p.adj_high, p.adj_low, p.adj_close
        FROM daily_prices p JOIN symbols s ON s.symbol = p.symbol AND s.is_enabled = true
        WHERE p.symbol = $1 AND p.trade_date >= (timezone('Asia/Ho_Chi_Minh', now())::date - ($2::integer * interval '1 month'))::date
          -- Once real SSI bars exist for a symbol, seeded demo bars are hidden so the chart never mixes price scales.
          AND (p.source = 'ssi' OR NOT EXISTS (SELECT 1 FROM daily_prices real WHERE real.symbol = p.symbol AND real.source = 'ssi'))
        ORDER BY p.trade_date`, [symbol.toUpperCase(), monthCount]);
      if (!rows.length) return null;
      const sources = new Set(rows.map((row) => row.source));
      const sourceStatus = sources.size > 1 ? 'mixed' : sources.has('ssi') ? 'live' : 'demo';
      return {
        symbol: rows[0].symbol, currency: 'VND', interval: '1d', sourceStatus,
        latestDate: rows.at(-1).date,
        // Traded prices plus back-adjusted prices (falling back to traded prices for bars without adjustment data).
        items: rows.map((row) => ({ date: row.date, open: number(row.open), high: number(row.high), low: number(row.low),
          close: number(row.close), volume: number(row.volume), turnover: number(row.turnover),
          adjOpen: number(row.adj_open ?? row.open), adjHigh: number(row.adj_high ?? row.high),
          adjLow: number(row.adj_low ?? row.low), adjClose: number(row.adj_close ?? row.close) })),
      };
    },
    async news(symbol) {
      const { rows } = await pool.query(`SELECT n.id::text, n.title, n.summary, n.source,
        n.published_at, n.sentiment, n.url
        FROM news_items n JOIN news_item_symbols link ON link.news_item_id = n.id
        JOIN symbols s ON s.symbol = link.symbol
        WHERE link.symbol = $1 AND s.is_enabled = true ORDER BY n.published_at DESC LIMIT 50`, [symbol.toUpperCase()]);
      if (!rows.length) {
        const { rowCount } = await pool.query('SELECT 1 FROM symbols WHERE symbol = $1 AND is_enabled = true', [symbol.toUpperCase()]);
        return rowCount ? { items: [] } : null;
      }
      return { items: rows.map((row) => ({ id: row.id, title: row.title, summary: row.summary, source: row.source, publishedAt: row.published_at.toISOString(), sentiment: row.sentiment, url: row.url })) };
    },
    async nlpNews(symbol, { from, to }) {
      const code = symbol.toUpperCase();
      if (!(await enabledSymbol(code))) return null;
      const { start, end } = vnDayRange(from, to);
      const { rows } = await pool.query(`SELECT document_id, title, url, source, published_at, relation, p_pos, p_neu, p_neg,
        uncertain, risk_flags, passage, model_version FROM nlp_news
        WHERE symbol = $1 AND published_at >= $2 AND published_at < $3 ORDER BY published_at DESC LIMIT 500`, [code, start, end]);
      return { from, to, items: rows.map(mapNlpNews) };
    },
    async nlpNewsTimes(symbol) {
      const code = symbol.toUpperCase();
      if (!(await enabledSymbol(code))) return null;
      const { rows } = await pool.query('SELECT published_at FROM nlp_news WHERE symbol = $1 ORDER BY published_at DESC', [code]);
      return { items: rows.map((row) => row.published_at.toISOString()) };
    },
    // Past bands of the served model version, newest first, each scored by historyItem.
    async forecastHistory(symbol) {
      const code = symbol.toUpperCase();
      if (!(await enabledSymbol(code))) return null;
      const { rows } = await pool.query(`WITH ${latestCte}
        SELECT latest.model_version, b.data_date::text AS data_date, r.horizon, r.low_pct, r.high_pct, base.close AS base_close,
          due.trade_date::text AS due_date, due.close AS due_close
        FROM forecast_ranges r JOIN market_batches b ON b.id = r.batch_id JOIN latest ON b.model_version = latest.model_version
        LEFT JOIN daily_prices base ON base.symbol = r.symbol AND base.trade_date = b.data_date
        LEFT JOIN LATERAL (SELECT p.trade_date, p.close FROM daily_prices p WHERE p.symbol = r.symbol AND p.trade_date > b.data_date
          ORDER BY p.trade_date OFFSET CASE r.horizon WHEN 't2' THEN 1 ELSE 4 END LIMIT 1) due ON true
        WHERE r.symbol = $1 ORDER BY b.data_date DESC, r.horizon LIMIT 120`, [code]);
      return { modelVersion: rows[0]?.model_version ?? null, items: rows.map(historyItem) };
    },
  };
}

// Forecasts come from the newest batch that carries price ranges (rangecast). A newer batch of another kind (the demo
// seed, an up/hold/down model) must not hide the bands, and no batch at all must not hide the symbols (NV1/NV2 §4.3).
const latestBatchCte = (served) => `latest AS (SELECT b.id, b.data_date, b.model_version FROM market_batches b
  WHERE EXISTS (SELECT 1 FROM forecast_ranges r WHERE r.batch_id = b.id) ${served.replace('WHERE', 'AND')}ORDER BY b.data_date DESC, b.id DESC LIMIT 1)`;
// SDD AC-06/28: a symbol missing from the newest batch (its price sync failed, or the model skipped it) keeps its newest
// forecast of the same model version from the last 7 days, tagged stale, instead of showing nothing.
// Since migration 025 a forecast is the model's 80% price range and volatility level (forecast_ranges), not an
// up/hold/down label: the old fields stay in the response as null so older clients (mobile, PDF) read "no forecast".
// The band is a return on the close of the forecast's own session, so that close travels with it as base_close; it is
// null while the price sync has not stored that session yet (clients then show the band in % only, never on another close).
const forecastJoin = (h) => `LEFT JOIN LATERAL (
    SELECT r.risk_level, r.low_pct, r.high_pct, r.coverage, r.level_pcts, r.sigma_pct, r.news_status, r.has_news, r.sentiment_24h, r.risk_flags,
      b.data_date::text AS data_date, b.data_date < latest.data_date AS stale, b.id AS batch_id, b.model_version,
      (SELECT p.close FROM daily_prices p WHERE p.symbol = r.symbol AND p.trade_date = b.data_date) AS base_close
    FROM forecast_ranges r JOIN market_batches b ON b.id = r.batch_id
    WHERE r.symbol = s.symbol AND r.horizon = '${h}' AND b.model_version = latest.model_version
      AND b.data_date BETWEEN latest.data_date - 7 AND latest.data_date
    ORDER BY b.data_date DESC, b.id DESC LIMIT 1
  ) f${h.slice(1)} ON true`;
const FORECAST_JOINS = `${forecastJoin('t2')}\n  ${forecastJoin('t5')}`;
const FORECAST_COLS = ['t2', 't5'].map((h) => { const f = `f${h.slice(1)}`;
  return `${f}.risk_level AS ${h}_level, ${f}.low_pct AS ${h}_low, ${f}.high_pct AS ${h}_high, ${f}.coverage AS ${h}_coverage, ${f}.level_pcts AS ${h}_levels, ${f}.sigma_pct AS ${h}_sigma_pct, `
    + `${f}.news_status AS ${h}_news_status, ${f}.has_news AS ${h}_has_news, ${f}.sentiment_24h AS ${h}_sentiment, ${f}.risk_flags AS ${h}_flags, `
    + `${f}.data_date AS ${h}_date, ${f}.stale AS ${h}_stale, ${f}.base_close AS ${h}_base_close, `
    + `${f}.batch_id AS ${h}_batch, ${f}.model_version AS ${h}_model`; }).join(',\n    ');
// level_pcts (migration 034, AI_Core R16): the 20/50/80% closes, kept only as three ascending returns inside the band.
function levelsOf(value, low, high) {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const pcts = value.map((v) => (v == null ? NaN : Number(v)));
  return pcts.every((v, i) => Number.isFinite(v) && v >= low && v <= high && (i === 0 || v >= pcts[i - 1])) ? pcts : null;
}

// dataDate is the session the forecast was made on; due dates count from it, not from the newest batch.
export const forecastOf = (row, h) => (row[`${h}_level`] ? { riskLevel: row[`${h}_level`],
  range: { lowPct: number(row[`${h}_low`]), highPct: number(row[`${h}_high`]), coverage: number(row[`${h}_coverage`]),
    levelPcts: levelsOf(row[`${h}_levels`], number(row[`${h}_low`]), number(row[`${h}_high`])) },
  // A percentile 0–100 of the model's σ̂ within the symbol's last 250 (AI_Core rangecast.sigma_percentile), not a σ in %:
  // the session pulse's σ in % is profile.sigma250Pct. Public field, kept as is (docs/reports/2026-12-04-knowledge-candidate.md, D4).
  sigmaPct: number(row[`${h}_sigma_pct`]),
  // news_status NULL: stored before migration 027, when every pushed row had a news snapshot.
  news: { status: row[`${h}_news_status`] ?? 'ok', hasNews: Boolean(row[`${h}_has_news`]), sentiment24h: number(row[`${h}_sentiment`]), riskFlags: row[`${h}_flags`] ?? [] },
  dataDate: row[`${h}_date`], baseClose: number(row[`${h}_base_close`]), stale: Boolean(row[`${h}_stale`]),
  batchId: number(row[`${h}_batch`]), modelVersion: row[`${h}_model`] ?? null,
  label: null, probabilities: null, confidence: null } : null);

// A past band scored on the close of its target session (the 2nd / 5th session of the symbol after the forecast's own).
// shortcut: traded closes, not adjusted ones; a split or dividend inside the window can turn a hit into a miss. Use
// adj_close on both ends if corporate actions start to show up in the history.
export function historyItem(row) {
  const baseClose = number(row.base_close);
  const lowPct = number(row.low_pct);
  const highPct = number(row.high_pct);
  const dueClose = number(row.due_close);
  const low = baseClose == null ? null : Math.round(baseClose * (1 + lowPct));
  const high = baseClose == null ? null : Math.round(baseClose * (1 + highPct));
  const status = dueClose == null ? 'pending' : baseClose == null ? 'no_base' : dueClose >= low && dueClose <= high ? 'hit' : 'miss';
  return { dataDate: row.data_date, horizon: row.horizon, lowPct, highPct, baseClose, low, high,
    dueDate: row.due_date ?? null, dueClose, status };
}

const symbolSelectSql = (latestCte) => `WITH ${latestCte}
  SELECT s.symbol, s.name, s.exchange, s.industry, s.analysis_enabled, ${INDICES_SQL}, latest.id AS batch_id,
    ${FORECAST_COLS},
    price.close_price, price.price_date, price.price_source, price.change_percent, price.average_turnover_20d
  FROM symbols s LEFT JOIN latest ON true
  -- Display-only symbols have no forecasts, so these joins are optional.
  ${FORECAST_JOINS}
  LEFT JOIN LATERAL (
    SELECT p.close AS close_price, p.trade_date::text AS price_date, p.source AS price_source,
      CASE WHEN previous.close IS NULL OR previous.close = 0 THEN 0
        ELSE round(((p.close - previous.close) / previous.close * 100)::numeric, 4) END AS change_percent,
      turnover.average_turnover_20d
    FROM daily_prices p
    LEFT JOIN LATERAL (SELECT close FROM daily_prices WHERE symbol = p.symbol AND trade_date < p.trade_date ORDER BY trade_date DESC LIMIT 1) previous ON true
    LEFT JOIN LATERAL (SELECT avg(turnover) AS average_turnover_20d FROM (
      SELECT turnover FROM daily_prices WHERE symbol = p.symbol AND turnover IS NOT NULL AND trade_date <= p.trade_date ORDER BY trade_date DESC LIMIT 20
    ) last_twenty) turnover ON true
    WHERE p.symbol = s.symbol ORDER BY p.trade_date DESC LIMIT 1
  ) price ON true`;

function mapProfile(row) {
  return { symbol: row.symbol, tradeDate: row.trade_date, sessions: row.sessions, sigma250Pct: number(row.sigma250_pct),
    beta250: number(row.beta250), betaSessions: row.beta_sessions, adv20Value: number(row.adv20_value), vol20: number(row.vol20),
    volBuckets: row.vol_buckets ?? {}, minuteSessions: row.minute_sessions, computedAt: row.computed_at.toISOString() };
}

function mapSymbol(row) {
  return {
    symbol: row.symbol, name: row.name, exchange: row.exchange, industry: row.industry,
    indices: row.indices ?? [], analysisEnabled: row.analysis_enabled,
    closePrice: number(row.close_price) ?? 0,
    priceDate: row.price_date ?? null,
    priceDataStatus: row.price_source === 'ssi' ? 'live' : row.price_source ? 'demo' : 'unavailable',
    changePercent: number(row.change_percent) ?? 0,
    averageTurnover20d: number(row.average_turnover_20d) ?? 0,
    dataStatus: 'complete',
    forecasts: !row.analysis_enabled || (!row.t2_level && !row.t5_level) ? null
      : { t2: forecastOf(row, 't2'), t5: forecastOf(row, 't5') },
  };
}

// FR-M8-02: screener results can be ordered by price change, liquidity or price.
const SCREENER_SORTS = { changePercent: 'changePercent', turnover: 'averageTurnover20d', price: 'closePrice', symbol: 'symbol', rs20: 'rs20', foreignNet20: 'foreignNet20' };
const NULLS_LAST = new Set(['rs20', 'foreignNet20']);
export function sortScreener(items, { sort = 'symbol', direction = 'asc' } = {}) {
  const key = SCREENER_SORTS[sort] ?? 'symbol';
  const factor = direction === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    if (key === 'symbol') return factor * a.symbol.localeCompare(b.symbol);
    // A missing rank goes last whichever way the list is sorted; the other columns keep treating null as 0.
    if (NULLS_LAST.has(key) && (a[key] == null || b[key] == null)) return (a[key] == null) - (b[key] == null);
    return factor * ((a[key] ?? 0) - (b[key] ?? 0));
  });
}

// symbol_valuations (migration 045). While the share count lags a price adjustment the figures are withheld, not sent.
function mapValuation(row) {
  if (!row?.fiscal_period) return null;
  const at = { asOf: row.trade_date, sharesPending: row.shares_pending };
  return row.shares_pending ? at : { ...at, close: number(row.close), eps: number(row.eps), pe: number(row.pe), pb: number(row.pb), period: row.fiscal_period };
}
