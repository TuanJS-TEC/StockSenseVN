// Receiving side of the AI_Core → StockSenseVN forecast contract (contracts/forecast-ranges/v1/schema.json). One check
// for the web and the chat, both reading through forecastOf. A row breaking a required field or its meaning is not
// shown (that symbol/horizon only); a broken optional field is dropped; unknown fields are ignored.
export const FORECAST_SCHEMA_VERSION = 'forecast-ranges/1';
const HORIZONS = new Set(['t2', 't5']);
const LEVELS = new Set(['low', 'normal', 'high']);
const NEWS = new Set(['ok', 'unavailable', 'unsupported']);
const NOMINAL_COVERAGE = 0.8;
const num = (v) => (v == null || v === '' ? null : Number(v));

// → { ok, issues: string[], dropped: string[], value } with value holding the checked fields (numbers as numbers).
// requireSymbol false: the caller already joined the row to its symbol (the web query reads it from symbols).
export function checkForecastRow(row, { requireSymbol = true } = {}) {
  const issues = [];
  const dropped = [];
  const low = num(row?.low_pct);
  const high = num(row?.high_pct);
  const coverage = num(row?.coverage);
  if (requireSymbol && !/^[A-Z0-9]{3,5}$/.test(row?.symbol ?? '')) issues.push('symbol');
  if (!HORIZONS.has(row?.horizon)) issues.push('horizon');
  if (!Number.isFinite(low) || !Number.isFinite(high)) issues.push('band missing');
  else if (Math.abs(low) > 0.5 || Math.abs(high) > 0.5) issues.push('band unit: fraction of the base close expected');
  else if (!(low < high)) issues.push('band order');
  if (coverage == null) issues.push('coverage missing');
  else if (Math.abs(coverage - NOMINAL_COVERAGE) > 1e-9) issues.push('coverage is not the nominal 0.8');
  if (!LEVELS.has(row?.risk_level)) issues.push('risk_level');
  let levelPcts = null;
  if (row?.level_pcts != null) {
    const pcts = Array.isArray(row.level_pcts) ? row.level_pcts.map(num) : [];
    const fine = pcts.length === 3 && pcts.every((v, i) => Number.isFinite(v) && v >= low && v <= high && (i === 0 || v >= pcts[i - 1]));
    if (fine) levelPcts = pcts; else dropped.push('level_pcts');
  }
  let sigmaPct = num(row?.sigma_pct);
  if (sigmaPct != null && !(sigmaPct >= 0 && sigmaPct <= 100)) { dropped.push('sigma_pct'); sigmaPct = null; }
  let newsStatus = row?.news_status ?? 'ok'; // null: stored before migration 027, when every row had a snapshot
  if (!NEWS.has(newsStatus)) { dropped.push('news_status'); newsStatus = 'unavailable'; }
  let sentiment = num(row?.sentiment_24h);
  if (sentiment != null && !(sentiment >= -1 && sentiment <= 1)) { dropped.push('sentiment_24h'); sentiment = null; }
  return { ok: !issues.length, issues, dropped,
    value: { symbol: row?.symbol, horizon: row?.horizon, lowPct: low, highPct: high, coverage, riskLevel: row?.risk_level, levelPcts, sigmaPct,
      news: { status: newsStatus, hasNews: Boolean(row?.has_news), sentiment24h: sentiment, riskFlags: Array.isArray(row?.risk_flags) ? row.risk_flags : [] } } };
}
