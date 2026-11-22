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

// Board colour of a price against the row's reference / ceiling / floor.
export const toneOf = (price, row) => (row ? priceTone(price, row) : 'none');

// Where the price sits between floor (0) and ceiling (1); null when the limits are unknown.
export function limitPosition(price, row) {
  if (!row?.ceiling || !row?.floor || !(row.ceiling > row.floor) || !(price > 0)) return null;
  return Math.min(1, Math.max(0, (price - row.floor) / (row.ceiling - row.floor)));
}
