import { priceTone } from '@stocksense/core/price-board';

// Price-board units used by the focus layout (same as the board page): prices in thousand đồng, volumes in lots of
// 10 shares. Values come in đồng and shares.
const priceFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intFmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const pctFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const px = (value) => (value ? priceFmt.format(value / 1000) : '—');
export const lots = (value) => (value ? intFmt.format(value / 10) : '—');
export const int = (value) => (value == null ? '—' : intFmt.format(value));
const sign = (value) => (value > 0 ? '+' : value < 0 ? '−' : '');
export const signedPx = (value) => (value == null ? '' : `${sign(value)}${priceFmt.format(Math.abs(value) / 1000)}`);
export const signedPct = (value) => (value == null ? '' : `${sign(value)}${pctFmt.format(Math.abs(value))}%`);

// Price fields are typed in thousand đồng; the API and database stay in đồng.
export function toVnd(input) {
  if (String(input ?? '').trim() === '') return null;
  const value = Number(input);
  return Number.isFinite(value) ? Math.round(value * 1000) : null;
}
export const toThousand = (vnd) => (vnd == null || vnd === '' ? '' : String(Math.round(vnd) / 1000));

const shareFmt = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
export const priceK = (vnd) => (vnd == null ? '—' : shareFmt.format(vnd / 1000));

// Full reading of an amount, e.g. "1 tỉ 253 triệu 400 nghìn đồng". Non-breaking spaces keep each number with its
// unit, so a long amount only wraps between groups (or before a trailing "đồng").
const NBSP = ' ';
export function fullMoney(vnd, { signed = false } = {}) {
  if (vnd == null) return '—';
  const total = Math.round(Math.abs(vnd));
  const groups = [[Math.floor(total / 1e9), 'tỉ'], [Math.floor(total / 1e6) % 1000, 'triệu'], [Math.floor(total / 1e3) % 1000, 'nghìn'], [total % 1000, '']];
  const parts = groups.filter(([count]) => count > 0).map(([count, unit]) => (unit ? `${intFmt.format(count)}${NBSP}${unit}` : String(count)));
  const prefix = !total ? '' : vnd < 0 ? '−' : signed ? '+' : '';
  // "đồng" sticks to a bare number ("550 đồng") but may wrap after a unit, which keeps half-width cards from overflowing.
  const glue = total % 1000 || !total ? NBSP : ' ';
  return `${prefix}${parts.join(' ') || '0'}${glue}đồng`;
}
export const readBack = (input) => (toVnd(input) == null ? '' : `= ${fullMoney(toVnd(input))}`);

// Board colour of a price against the row's reference / ceiling / floor.
export const toneOf = (price, row) => (row ? priceTone(price, row) : 'none');

// Where the price sits between floor (0) and ceiling (1); null when the limits are unknown.
export function limitPosition(price, row) {
  if (!row?.ceiling || !row?.floor || !(row.ceiling > row.floor) || !(price > 0)) return null;
  return Math.min(1, Math.max(0, (price - row.floor) / (row.ceiling - row.floor)));
}
