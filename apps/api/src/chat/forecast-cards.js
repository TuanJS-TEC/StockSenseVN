// Forecast cards of the chat. Every field of a card comes from the record of that one band, as market.symbol serves it
// to the symbol page: dataDate, batchId, modelVersion and baseClose are never taken from the newest batch.
import { getVolatilityLabel, rangePrices, signedPct } from '@stocksense/core/labels';
import { addTradingDays } from '@stocksense/core/calendar';
import { calendarComplete } from '@stocksense/core/settlement';

export const BAND_NOTE = 'Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.';

const SESSIONS = { t2: 2, t5: 5 };
const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' });
const points = (value) => value.toFixed(1).replace('.', ',');
const title = (card) => `${card.symbol} T+${SESSIONS[card.horizon]}`;
const hasBand = (card) => card.status === 'ok' || card.status === 'stale';

// ponytail: calendarComplete only says the holiday table has some entry for that year, not that the year is complete.
function dueDateOf(dataDate, sessions, holidays) {
  if (!dataDate || !calendarComplete(dataDate, holidays)) return null;
  const due = addTradingDays(dataDate, sessions, holidays);
  return calendarComplete(due, holidays) ? due : null;
}

export function buildCard({ symbol, horizon, detail, holidays }) {
  const empty = { symbol, horizon, dataDate: null, dueDate: null, baseClose: null, prices: null, lowPct: null, highPct: null,
    widthPp: null, coverage: null, riskLevel: null, batchId: null, modelVersion: null };
  if (detail?.analysisEnabled === false) return { ...empty, status: 'not_modelled' };
  const f = detail?.forecasts?.[horizon];
  if (!f?.riskLevel || f.range?.lowPct == null || f.range?.highPct == null) return { ...empty, status: 'missing' };
  const { lowPct, highPct, coverage } = f.range;
  const baseClose = f.baseClose ?? null;
  return { ...empty, status: f.stale ? 'stale' : 'ok', dataDate: f.dataDate, dueDate: dueDateOf(f.dataDate, SESSIONS[horizon], holidays),
    baseClose, prices: rangePrices(baseClose, f.range), lowPct, highPct,
    // Width in percentage points, from the raw bounds and only then rounded to 0.1.
    widthPp: Math.round((highPct - lowPct) * 1000) / 10,
    coverage, riskLevel: f.riskLevel, batchId: f.batchId, modelVersion: f.modelVersion };
}

const refOf = (card) => `forecast:${card.batchId}/${card.symbol}/${card.horizon}`;

// A card holds no blank line: blocks of an answer are separated by one.
export function renderCard(card) {
  if (card.status === 'not_modelled') return `${title(card)}: Hệ thống chưa hỗ trợ phân tích sâu mã này; hiện chỉ có giá cuối ngày trên Bảng giá.`;
  if (!hasBand(card)) return `${title(card)}: chưa có dự báo.`;
  const percents = `${signedPct(card.lowPct)} đến ${signedPct(card.highPct)}`;
  const band = card.prices ? `${vnd.format(card.prices.low)} – ${vnd.format(card.prices.high)} đ (${percents})`
    : `${percents} (chưa có giá đóng cửa phiên dữ liệu để quy ra giá)`;
  const base = card.prices ? `Tính trên giá đóng cửa ${vnd.format(card.baseClose)} đ. ` : '';
  const due = card.dueDate ? `đáo hạn ${day(card.dueDate)}` : 'chưa xác định được phiên đáo hạn';
  return [
    `${title(card)}: ${getVolatilityLabel(card.riskLevel).text} (so với lịch sử của chính mã này)`,
    `Dải giá ${Math.round(card.coverage * 100)}%: ${band}, rộng ${points(card.widthPp)} điểm %.`,
    `${base}Ngày dữ liệu ${day(card.dataDate)}, ${due}.`,
    ...(card.status === 'stale' ? [`Đây là dự báo cũ ngày ${day(card.dataDate)}, chưa được cập nhật.`] : []),
    `Nguồn: ${refOf(card)}, mô hình ${card.modelVersion}.`,
  ].join('\n');
}

export function cardCitation(card) {
  if (!hasBand(card)) return null;
  return { type: 'forecast', label: `Dự báo ${title(card)} ngày ${day(card.dataDate)} · mô hình ${card.modelVersion}`,
    date: card.dataDate, path: `/symbols/${card.symbol}`, ref: refOf(card) };
}

// One card per (symbol, horizon) asked, missing ones included: symbols in the order named, then T+2 before T+5.
export function buildCards({ symbols, horizons, details, holidays }) {
  const ordered = Object.keys(SESSIONS).filter((h) => horizons.includes(h));
  return [...new Set(symbols)].flatMap((symbol) => ordered.map((horizon) => buildCard({ symbol, horizon, detail: details.get(symbol), holidays })));
}

// Why two cards must not be compared, or null. Checked in this order.
function mismatch(a, b) {
  if (a.horizon !== b.horizon) return 'hai dải khác kỳ hạn';
  const lacking = [a, b].filter((card) => !hasBand(card)).map((card) => card.symbol);
  if (lacking.length) return `${lacking.join(' và ')} chưa có dải`;
  const old = [a, b].filter((card) => card.status === 'stale').map((card) => `${card.symbol} (ngày ${day(card.dataDate)})`);
  if (old.length) return `có dự báo cũ: ${old.join(', ')}`;
  if (a.dataDate !== b.dataDate) return `hai dải khác ngày dữ liệu (${day(a.dataDate)} và ${day(b.dataDate)})`;
  if (a.modelVersion !== b.modelVersion) return `hai dải khác phiên bản mô hình (${a.modelVersion} và ${b.modelVersion})`;
  return null;
}

// Only widths are compared: a volatility level is ranked against the symbol's own history, so levels of two symbols
// do not compare.
export function compareCards(a, b) {
  const name = `T+${SESSIONS[a.horizon]}`;
  const reason = mismatch(a, b);
  if (reason) return { comparable: false, text: `Không so được ${name} giữa ${a.symbol} và ${b.symbol}: ${reason}.` };
  if (a.widthPp === b.widthPp) {
    return { comparable: true, text: `${name}: hai dải của ${a.symbol} và ${b.symbol} rộng bằng nhau ở mức làm tròn 0,1 điểm % (${points(a.widthPp)} điểm %).` };
  }
  const [wide, narrow] = a.widthPp > b.widthPp ? [a, b] : [b, a];
  return { comparable: true, text: `${name}: dải của ${wide.symbol} rộng hơn dải của ${narrow.symbol} (${points(wide.widthPp)} so với ${points(narrow.widthPp)} điểm %).` };
}
