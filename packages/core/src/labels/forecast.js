export const FORECAST_LABELS = Object.freeze({
  up: { text: 'Tăng', symbol: '▲', tone: 'up' },
  hold: { text: 'Đi ngang', symbol: '●', tone: 'hold' },
  down: { text: 'Giảm', symbol: '▼', tone: 'down' },
});

export function getForecastLabel(label) {
  return FORECAST_LABELS[label] ?? {
    text: 'Chưa có dữ liệu',
    symbol: '—',
    tone: 'neutral',
  };
}

// Since AI_Core's rangecast model (2026-11-13) a forecast is a volatility level and an 80% price range, not a direction.
export const VOLATILITY_LABELS = Object.freeze({
  low: { text: 'Biến động thấp', short: 'Thấp', symbol: '◔', tone: 'neutral' },
  normal: { text: 'Biến động bình thường', short: 'Bình thường', symbol: '◑', tone: 'hold' },
  high: { text: 'Biến động cao', short: 'Cao', symbol: '◕', tone: 'acc' },
});

export function getVolatilityLabel(level) {
  return VOLATILITY_LABELS[level] ?? { text: 'Chưa có dự báo', short: '—', symbol: '—', tone: 'neutral' };
}

// sigma_pct (AI_Core rangecast.sigma_percentile): the model's volatility against the symbol's own last 250 sessions. Only
// the extremes get a name; the low/normal/high level (cuts 30/70) already covers the rest.
export function volatilityRegime(pct) {
  if (pct == null) return null;
  if (pct <= 15) return { key: 'squeeze', text: 'Biến động đang nén' };
  if (pct >= 85) return { key: 'expansion', text: 'Biến động giãn mạnh' };
  return null;
}

export const RANGE_CAPTION = 'Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.';

// A band bound as the web writes it: signed percent of a fraction, one decimal, Vietnamese comma.
export const signedPct = (pct) => `${pct < 0 ? '−' : '+'}${Math.abs(pct * 100).toFixed(1).replace('.', ',')}%`;

// The band is stored as returns on the close of the forecast session; the caller supplies its own close (same unit out).
// AI_Core R16 levels: closes at probability 20/50/80% ("at or below"), stored like the band as returns on the same close.
export function levelPrices(close, range) {
  if (close == null || !Array.isArray(range?.levelPcts)) return null;
  return range.levelPcts.map((pct) => Math.round(close * (1 + pct) * 1000) / 1000);
}

// R16 passed pooled over 6 folds only; single quarters missed by up to 14 points, so the copy says "long run".
export const LEVELS_CAPTION = 'Mức 20% / 50% / 80%: về lâu dài, khoảng 20%, 50%, 80% số phiên đích đóng cửa bằng hoặc thấp hơn mức tương ứng (kiểm trên dữ liệu quá khứ, gộp nhiều giai đoạn); trong từng quý có thể lệch hơn 10 điểm %. Đây không phải giá mục tiêu hay tín hiệu tăng/giảm.';

export function rangePrices(close, range) {
  if (close == null || !range || range.lowPct == null || range.highPct == null) return null;
  const at = (pct) => Math.round(close * (1 + pct) * 1000) / 1000;
  return { low: at(range.lowPct), high: at(range.highPct) };
}

const NEUTRAL = 0.1; // |sentiment| below this reads as neutral (AI_Core fusion.live SENT_BAND)

// One line of context beside a forecast. It only says whether the tone of the news and the day's move point the same
// way: news did not predict direction in AI_Core's tests, so the wording never claims a cause.
export function newsContext(news, changePercent) {
  // news.status (migration 027): only 'ok' (or none, from an older API) may say anything about the news itself.
  if (news?.status === 'unsupported') return 'Chưa tổng hợp tin cho dự báo của mã này';
  if (news?.status === 'unavailable') return 'Chưa có dữ liệu tin cho phiên dự báo này';
  if (!news?.hasNews) return 'Không có tin trong 72 giờ';
  const s = news.sentiment24h;
  if (s == null) return 'Có tin trong 72 giờ, không có tin trong 24 giờ';
  const tone = s >= NEUTRAL ? 1 : s <= -NEUTRAL ? -1 : 0;
  const score = `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(2)}`;
  const head = `Tin 24h: ${['tiêu cực', 'trung tính', 'tích cực'][tone + 1]} (${score})`;
  const move = Math.sign(changePercent ?? 0);
  return tone && move ? `${head}, ${tone === move ? 'cùng chiều' : 'trái chiều'} với biến động giá hôm nay` : head;
}

// A symbol whose news is not collected has an empty list for that reason alone: reported by the API for database
// symbols (dataFlags.newsTracked), and always true of a symbol outside the database, which has no news rows at all.
export const newsUntracked = (detail) => Boolean(detail?.external || detail?.dataFlags?.newsTracked === false);
export const untrackedNewsText = (symbol) => `Hệ thống chưa theo dõi tin của mã ${symbol}.`;

// Trade Plan hint: the edge of the T+5 band on the losing side of the plan, as a whole price; the user may overwrite it.
export function stopFromRange(side, close, forecast) {
  const band = rangePrices(close, forecast?.range);
  return band ? Math.round(side === 'long' ? band.low : band.high) : null;
}
export { dueLabel } from './due.js';

// Net flows (investor_netflows) and the interbank light: wording describes past data, never an action.
const viDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const viPct = (value) => `${String(Math.abs(value)).replace('.', ',')}%`;
export const flowCaption = (asOf) => `Nguồn: Finhay, đến phiên ${viDate(asOf)}. Tỷ lệ ròng = giá trị ròng / tổng giá trị mua và bán 20 phiên. Chỉ mô tả dòng tiền đã qua.`;
export function streakText(streak) {
  if (!streak) return '—';
  return `${streak.side === 'buy' ? 'mua ròng' : 'bán ròng'} ${streak.sessions} phiên${streak.sessions > 1 ? ' liên tiếp' : ''}`;
}
export function divergenceText(flows) {
  if (!flows?.divergence) return null;
  return flows.divergence === 'price_up_foreign_net_sell'
    ? `Giá tăng ${viPct(flows.priceChange20)} trong 20 phiên trong khi khối ngoại bán ròng`
    : `Giá giảm ${viPct(flows.priceChange20)} trong 20 phiên trong khi khối ngoại mua ròng`;
}
// The window is the number of earlier published days actually compared (interbankLight.historyDays), not always a year.
// The 40/80 cuts are the current display rule, not a tested signal.
export function liquidityText(light, historyDays) {
  const days = `${historyDays} ngày công bố trước đó`;
  return { easy: `Thấp so với ${days} — thanh khoản hệ thống dồi dào`, normal: `Ở mức thường gặp trong ${days}`,
    tight: `Cao so với ${days} — thanh khoản hệ thống đang căng` }[light] ?? 'Chưa đủ lịch sử để so sánh (cần ít nhất 60 ngày công bố)';
}
// Deprecated: says "1 năm" whatever the history; kept for older clients. Use liquidityText.
export const LIQUIDITY_TEXT = Object.freeze({
  easy: 'Thấp so với 1 năm qua — thanh khoản hệ thống dồi dào',
  normal: 'Ở mức thường gặp trong 1 năm qua',
  tight: 'Cao so với 1 năm qua — thanh khoản hệ thống đang căng',
  none: 'Chưa đủ lịch sử để so sánh',
});
