// SBV interbank liquidity light (interbank_rates, migration 037; Finhay via AI_Core), pure, no DB: the overnight rate's
// percentile against its own previous year of published days.

const HISTORY = 249;   // with the latest day: the last ~250 sessions
const MIN_HISTORY = 60;
const round2 = (value) => Math.round(value * 100) / 100;

// rows: { trade_date, on_rate, w1_rate }, newest first. A day whose overnight rate is not published yet is skipped.
export function interbankLight(rows) {
  const valid = rows.filter((row) => row.on_rate != null && Number.isFinite(Number(row.on_rate)));
  if (!valid.length) return null;
  const [latest, ...earlier] = valid;
  const onRate = Number(latest.on_rate);
  const history = earlier.slice(0, HISTORY).map((row) => Number(row.on_rate));
  const percentile = history.length < MIN_HISTORY ? null : Math.round((100 * history.filter((rate) => rate < onRate).length) / history.length);
  // historyDays: how many earlier published days the percentile is taken over (60 to 249), so the copy can say it.
  return { date: latest.trade_date, onRate, historyDays: history.length, w1Rate: latest.w1_rate == null ? null : Number(latest.w1_rate),
    change: earlier.length ? round2(onRate - Number(earlier[0].on_rate)) : null, percentile,
    light: percentile == null ? null : percentile >= 80 ? 'tight' : percentile <= 40 ? 'easy' : 'normal' };
}
