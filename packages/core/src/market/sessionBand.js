// NV1 (UC-32, UC-33): forecast band in VND next to the live price, and the session "pulse" of a symbol.
// Bands always come from forecast_ranges (AI-Core); nothing here builds a band of its own (BR-M15-06).
import { PRICE_BAND_PERCENT, tickSize } from './priceBoard.js';

const roundTick = (exchange, price) => {
  const tick = tickSize(exchange, price);
  return Math.round(price / tick) * tick;
};

// BR-M15-02: furthest move reachable after `sessions` sessions, as fractions (up > 0, down < 0).
// `first` overrides the first session's limit (e.g. today's real ceiling/floor from the live board, ±20% for a new listing).
export function cumulativeLimit(exchange, sessions, { first = null } = {}) {
  const limit = (PRICE_BAND_PERCENT[exchange] ?? PRICE_BAND_PERCENT.HOSE) / 100;
  if (!(sessions > 0)) return { up: 0, down: 0 };
  const head = first ?? { up: limit, down: limit };
  return {
    up: (1 + head.up) * (1 + limit) ** (sessions - 1) - 1,
    down: -(1 - (1 - head.down) * (1 - limit) ** (sessions - 1)),
  };
}

// BR-M15-01 / BR-M15-02: converts a forecast_ranges row (lowPct/highPct are simple returns on the close of data_date)
// into prices. `reference` is today's reference price; when the band's data date is the previous session and the
// exchange set a reference away from that close (ex-rights day), the band is restated by reference / close.
export function bandPrices({ lowPct, highPct, baseClose, exchange, sessions, reference = null, previousSession = false, first = null }) {
  if (!(baseClose > 0) || !Number.isFinite(lowPct) || !Number.isFinite(highPct)) return null;
  let base = baseClose;
  let adjusted = null;
  if (previousSession && reference > 0 && exchange !== 'UPCOM' && Math.abs(reference - baseClose) > tickSize(exchange, baseClose)) {
    adjusted = { factor: reference / baseClose, from: baseClose, to: reference };
    base = reference;
  }
  const limit = cumulativeLimit(exchange, sessions, { first });
  const rawLow = base * (1 + lowPct);
  const rawHigh = base * (1 + highPct);
  const low = base * (1 + Math.max(lowPct, limit.down));
  const high = base * (1 + Math.min(highPct, limit.up));
  return {
    base: roundTick(exchange, base),
    low: roundTick(exchange, low),
    high: roundTick(exchange, high),
    rawLow: roundTick(exchange, rawLow),
    rawHigh: roundTick(exchange, rawHigh),
    clippedLow: lowPct < limit.down,
    clippedHigh: highPct > limit.up,
    limit,
    adjusted,
  };
}

// UC-32 step 3: where the live price sits; "near" = within `near` of the band width from an edge.
export function bandPosition(price, band, near = 0.15) {
  if (!(price > 0) || !band) return null;
  const width = band.high - band.low;
  if (price > band.high) return 'above';
  if (price < band.low) return 'below';
  if (price >= band.high - near * width) return 'near_high';
  if (price <= band.low + near * width) return 'near_low';
  return 'inside';
}

export const POSITION_TEXT = Object.freeze({
  inside: 'trong dải', near_high: 'sát cận trên', near_low: 'sát cận dưới', above: 'vượt cận trên', below: 'vượt cận dưới',
});

// Vietnam wall-clock minutes since midnight for a Date / epoch ms.
export function vnMinutes(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(now)).map((part) => [part.type, part.value]));
  return Number(parts.hour) * 60 + Number(parts.minute);
}

// Cumulative-volume marks every 15 minutes of the HOSE day (09:15 … 11:30, 13:15 … 14:45), as minutes since midnight.
export const VOLUME_MARKS = Object.freeze([
  ...Array.from({ length: 10 }, (_, i) => 9 * 60 + 15 * (i + 1)),
  ...Array.from({ length: 7 }, (_, i) => 13 * 60 + 15 * (i + 1)),
]);

// Latest mark at or before `minutes`, or null before 09:15.
export function volumeMark(minutes) {
  let mark = null;
  for (const m of VOLUME_MARKS) if (m <= minutes) mark = m;
  return mark;
}

// UC-33 step 3: volume so far against the 20-session average at the same 15-minute mark.
// `profile.volBuckets` maps mark (minutes) → average cumulative volume; without enough minute history it compares
// with the whole-day average and says so (UC-33 exception).
export function relativeVolume(volume, minutes, profile) {
  if (!(volume >= 0) || !profile) return null;
  const mark = volumeMark(minutes);
  const enough = (profile.minuteSessions ?? 0) >= 20 && profile.volBuckets;
  if (enough && mark != null) {
    const avg = profile.volBuckets[String(mark)];
    if (avg > 0) return { ratio: volume / avg, basis: 'same_time', mark };
  }
  if (profile.vol20 > 0) return { ratio: volume / profile.vol20, basis: 'whole_day', mark };
  return null;
}

// UC-33: level of today's move against the symbol's own 250-session volatility (BR-M15-03/04/05).
// Inputs are plain numbers so web (live ticks) and API (tests) share one rule.
export function pulseLevel({ price, reference, ceiling, floor, minutes, session = null, sigma250Pct, adv20Value, minAdv20Value, sessions = 250 }) {
  if (!(price > 0) || !(reference > 0)) return { key: 'no_trade' };
  // SSI also reports PRE after the close (waiting for the next day): only the morning counts as warming up.
  if (session === 'ATO' || minutes < 9 * 60 + 30) return { key: 'warming' };
  if (ceiling > 0 && price >= ceiling) return { key: 'limit_up' };
  if (floor > 0 && price <= floor) return { key: 'limit_down' };
  if (!(sigma250Pct > 0) || sessions < 250) return { key: 'no_history' };
  if (minAdv20Value > 0 && !(adv20Value >= minAdv20Value)) return { key: 'illiquid' };
  const changePct = (price / reference - 1) * 100;
  const z = Math.abs(changePct) / sigma250Pct;
  return { key: z < 1 ? 'normal' : z < 2 ? 'strong' : 'very_strong', z, changePct };
}

export const PULSE_TEXT = Object.freeze({
  no_trade: 'chưa khớp lệnh', warming: 'đang tích lũy dữ liệu', limit_up: 'chạm trần', limit_down: 'chạm sàn',
  no_history: 'chưa đủ 250 phiên', illiquid: 'thanh khoản thấp — không xếp mức', normal: 'bình thường', strong: 'mạnh', very_strong: 'rất mạnh',
});

// UC-33 step 4: the symbol's own move after removing the market part (β × VN-Index).
export function excessMove(changePct, beta, indexChangePct) {
  if (!Number.isFinite(changePct) || !Number.isFinite(beta) || !Number.isFinite(indexChangePct)) return null;
  return changePct - beta * indexChangePct;
}

// UC-33 step 5: compares the pulse with the model's risk_level for the T+2 band.
export function pulseVersusModel(pulseKey, riskLevel) {
  if (!riskLevel || !['normal', 'strong', 'very_strong'].includes(pulseKey)) return null;
  if (riskLevel === 'low' && pulseKey === 'very_strong') return 'above_model';
  if (riskLevel === 'high' && pulseKey !== 'normal') return 'as_model';
  return 'neutral';
}
