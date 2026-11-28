// NV2 (UC-34, UC-35, UC-36): settlement calendar, plan levels next to the forecast band, habit statistics.
// Statements only describe where a level sits (BR-M16-04); they never suggest a level.
import { addTradingDays } from './calendar.js';
import { cumulativeLimit, vnMinutes } from './sessionBand.js';

export const DEFAULT_SETTLEMENT_DAYS = 2;
export const ORDER_CUTOFF_MINUTES = 14 * 60 + 45;
export const BAND_HORIZON_SESSIONS = 5;

const shift = (iso, days) => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export function vnDate(now) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}

export function isTradingDay(iso, holidays = []) {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return day !== 0 && day !== 6 && !holidays.includes(iso);
}

// Trading sessions strictly after `from` up to and including `to`.
export function sessionsBetween(from, to, holidays = []) {
  let count = 0;
  for (let day = shift(from, 1); day <= to; day = shift(day, 1)) if (isTradingDay(day, holidays)) count += 1;
  return count;
}

// BR-M16-02: an order placed after 14:45 or on a closed day is expected to match in the next session.
export function expectedTradeDate(now, holidays = []) {
  const today = vnDate(now);
  if (isTradingDay(today, holidays) && vnMinutes(now) < ORDER_CUTOFF_MINUTES) return today;
  return addTradingDays(today, 1, holidays);
}

// Last session whose data should exist at `now`: today once `readyMinutes` (default 15:00, the close) has passed,
// otherwise the previous trading day. Forecast bands use 17:00 because the AI-Core batch runs between 15:00 and 16:00.
export const BAND_READY_MINUTES = 17 * 60;
export function lastClosedSession(now, holidays = [], readyMinutes = 15 * 60) {
  const today = vnDate(now);
  if (isTradingDay(today, holidays) && vnMinutes(now) >= readyMinutes) return today;
  let day = shift(today, -1);
  while (!isTradingDay(day, holidays)) day = shift(day, -1);
  return day;
}

// UC-34 step 2 (BR-M16-01): shares bought on `trade` arrive, and can be sold from the afternoon of, trade + N sessions.
export function settlementDates(trade, holidays = [], days = DEFAULT_SETTLEMENT_DAYS) {
  const sell = addTradingDays(trade, days, holidays);
  const sessions = [];
  for (let day = trade; day <= sell; day = shift(day, 1)) if (isTradingDay(day, holidays)) sessions.push(day);
  return { trade, sell, days, sessions };
}

// BR-M16-03: closed stretches longer than a normal weekend between two dates (e.g. Tết).
export function longBreaks(from, to, holidays = [], names = {}) {
  const out = [];
  let prev = from;
  for (let day = shift(from, 1); day <= to; day = shift(day, 1)) {
    if (!isTradingDay(day, holidays)) continue;
    const gap = (Date.parse(day) - Date.parse(prev)) / 86_400_000;
    if (gap > 3) {
      const closed = holidays.filter((h) => h > prev && h < day);
      out.push({ from: shift(prev, 1), to: shift(day, -1), days: gap - 1, names: [...new Set(closed.map((h) => names[h]).filter(Boolean))] });
    }
    prev = day;
  }
  return out;
}

// UC-34 exception: the holiday table has nothing for the year of `iso` → the calendar may be incomplete.
export function calendarComplete(iso, holidays = []) {
  const year = iso.slice(0, 4);
  return holidays.some((h) => h.startsWith(year));
}

const fmtVnd = (value) => new Intl.NumberFormat('vi-VN').format(Math.round(value));
const fmtDm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// UC-35: plain-language position of each plan level against the T+2 / T+5 bands, the settlement date and the
// cumulative price limit. `bands.t2` / `bands.t5` are price bands ({ low, high, due, stale }) or null when the
// symbol has no band; the calendar and limit statements still apply then.
export function planStatements({ side = 'long', stop, target, reference, exchange, settlement, bands = null, expiresOn = null, holidays = [] }) {
  const out = [];
  const add = (code, level, text) => out.push({ code, level, text });
  const t2 = bands?.t2 ?? null;
  const t5 = bands?.t5 ?? null;
  if (t2 && t5) {
    if (stop > 0) {
      if (stop >= t2.low && stop <= t2.high) add('stop_in_t2', 'warn', `Cắt lỗ ${fmtVnd(stop)} nằm trong dải 80% T+2 (${fmtVnd(t2.low)} – ${fmtVnd(t2.high)}): dao động thông thường trong 2 phiên đã có thể chạm mức này.`);
      else if (stop >= t5.low && stop <= t5.high) add('stop_in_t5', 'info', `Cắt lỗ ${fmtVnd(stop)} nằm ngoài dải T+2 nhưng trong dải T+5 (${fmtVnd(t5.low)} – ${fmtVnd(t5.high)}).`);
      else add('stop_out_t5', 'info', `Cắt lỗ ${fmtVnd(stop)} nằm ngoài cả dải T+2 và dải T+5 (${fmtVnd(t5.low)} – ${fmtVnd(t5.high)}).`);
    }
    if (target > 0) {
      if (target >= t5.low && target <= t5.high) add('target_in_t5', 'info', `Mục tiêu ${fmtVnd(target)} nằm trong dải 80% T+5 (${fmtVnd(t5.low)} – ${fmtVnd(t5.high)}).`);
      else add('target_out_t5', 'info', `Mục tiêu ${fmtVnd(target)} nằm ngoài dải 80% T+5 (${fmtVnd(t5.low)} – ${fmtVnd(t5.high)}): theo mô hình, khoảng 1/10 trường hợp tương tự giá đóng cửa ${fmtDm(t5.due)} vượt ra phía này.`);
    }
    if (t2.stale) add('band_stale', 'warn', `Dải đang dùng là của ngày ${fmtDm(t2.dataDate ?? t2.due)} — chưa cập nhật.`);
  }
  if (settlement && reference > 0) {
    const sessions = settlement.sessions.length;
    const limit = cumulativeLimit(exchange, sessions);
    const floorBy = reference * (1 + limit.down);
    const ceilBy = reference * (1 + limit.up);
    if (stop > 0 && stop < floorBy) add('stop_unreachable', 'block', `Cắt lỗ ${fmtVnd(stop)} thấp hơn mức sàn lũy kế ${fmtVnd(floorBy)}: không thể đạt trong ${sessions} phiên do biên độ giá.`);
    if (target > 0 && target > ceilBy) add('target_unreachable', 'block', `Mục tiêu ${fmtVnd(target)} cao hơn mức trần lũy kế ${fmtVnd(ceilBy)}: không thể đạt trong ${sessions} phiên do biên độ giá.`);
    if (side === 'long' && stop > 0) add('stop_before_sell', 'warn', `Nếu khớp lệnh mua ${fmtDm(settlement.trade)}, cổ phiếu về chiều ${fmtDm(settlement.sell)}: mức cắt lỗ không thể thực hiện trước phiên này.`);
  }
  if (expiresOn && settlement && sessionsBetween(settlement.trade, expiresOn, holidays) > BAND_HORIZON_SESSIONS && t5) {
    add('beyond_band', 'info', 'Kế hoạch dài hơn 5 phiên: dải chỉ phủ 5 phiên tới, hệ thống không ngoại suy.');
  }
  return out;
}

// UC-36: habit statistics over the user's closed plans that carry a band snapshot (BR-M16-07: at least 10).
// Each plan: { stop, target, band: { t2: {low, high}, t5: {low, high} }, stopTouched, targetReached }.
export const HABIT_MIN_PLANS = 10;
export function habitStats(plans) {
  const withBand = plans.filter((p) => p.band?.t2 && p.band?.t5);
  const rate = (list, key) => ({ count: list.length, hits: list.filter((p) => p[key]).length });
  const stopIn = withBand.filter((p) => p.stop >= p.band.t2.low && p.stop <= p.band.t2.high);
  const stopOut = withBand.filter((p) => !(p.stop >= p.band.t2.low && p.stop <= p.band.t2.high));
  const targetOut = withBand.filter((p) => p.target > p.band.t5.high || p.target < p.band.t5.low);
  const targetIn = withBand.filter((p) => !(p.target > p.band.t5.high || p.target < p.band.t5.low));
  return {
    total: withBand.length,
    enough: withBand.length >= HABIT_MIN_PLANS,
    stopInsideT2: rate(stopIn, 'stopTouched'),
    stopOutsideT2: rate(stopOut, 'stopTouched'),
    targetOutsideT5: rate(targetOut, 'targetReached'),
    targetInsideT5: rate(targetIn, 'targetReached'),
  };
}
