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

// Outside the board, prices and fees are shown and typed as whole đồng ("25.300"); the API stores đồng too.
// Typed separators ("25.300", "25,300", "25 300") are dropped, since đồng amounts have no fraction.
export function toVnd(input) {
  const digits = String(input ?? '').trim().replace(/[.,\s]/g, '');
  return /^\d+$/.test(digits) ? Number(digits) : null;
}
export const toInput = (vnd) => (vnd == null || vnd === '' ? '' : String(Math.round(vnd)));
export const priceVnd = (vnd) => (vnd == null ? '—' : intFmt.format(Math.round(vnd)));

// Amount in digits, e.g. "1.253.400.000 đ". The non-breaking space keeps "đ" with its number.
export function fullMoney(vnd, { signed = false } = {}) {
  if (vnd == null) return '—';
  const total = Math.round(Math.abs(vnd));
  const prefix = !total ? '' : vnd < 0 ? '−' : signed ? '+' : '';
  return `${prefix}${intFmt.format(total)}\u00a0đ`;
}
export const readBack = (input) => (toVnd(input) == null ? '' : `= ${fullMoney(toVnd(input))}`);

// Board colour of a price against the row's reference / ceiling / floor.
export const toneOf = (price, row) => (row ? priceTone(price, row) : 'none');

// Where the price sits between floor (0) and ceiling (1); null when the limits are unknown.
export function limitPosition(price, row) {
  if (!row?.ceiling || !row?.floor || !(row.ceiling > row.floor) || !(price > 0)) return null;
  return Math.min(1, Math.max(0, (price - row.floor) / (row.ceiling - row.floor)));
}
