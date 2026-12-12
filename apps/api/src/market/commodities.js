import { createTtlCache } from './ttl-cache.js';

// Gold (SJC, PNJ, world) and retail fuel prices for the header ticker, from the JSON behind VnExpress's own price pages.
// shortcut: internal, undocumented endpoint (no SLA); a licensed feed is the upgrade if it changes or gets blocked.
const VNEXPRESS_PRICES = 'https://gw.vnexpress.net/cr/?name=tygia_vangv202206';
const TTL = 600_000; // failures wait this long too, so an outage is not hit on every page load

const GOLD = [['tphcm_sjc', 'Vàng SJC', 'VND/lượng', 1000], ['tphcm_pnj', 'Vàng PNJ', 'VND/lượng', 1000], ['thegioi', 'Vàng thế giới', 'USD/oz', 1]];
const FUEL = [['ron_95', 'VND/lít'], ['e5_ron_92', 'VND/lít'], ['dau_diesel', 'VND/lít'], ['dau_hoa', 'VND/lít'], ['dau_madut', 'VND/kg']];

const positive = (value) => (Number.isFinite(value) && value > 0 ? value : null); // the source writes 0 for "no price"
// "12/12/2026" or "15:00 10/12/2026" -> "2026-12-12"
const isoDate = (label) => {
  const [, day, month, year] = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(label) ?? [];
  return year ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : null;
};

// -> { source, updatedAt, items: [{ key, label, unit, buy, price, change, date }] }; price = what a buyer pays.
// An item without a price or a date is left out: the ticker must never show an undated number as today's.
export function parseCommodities(payload) {
  const { gold, gas_oil: fuel } = payload?.data?.data ?? {};
  const items = [];
  for (const [key, label, unit, scale] of GOLD) {
    const quote = gold?.new?.[key];
    const price = positive(quote?.sell);
    const previous = positive(gold?.old?.[key]?.sell);
    const buy = positive(quote?.buy);
    items.push({ key, label, unit, buy: buy && buy * scale, price: price && price * scale,
      change: price && previous ? Math.round((price - previous) * scale * 100) / 100 : null, date: isoDate(quote?.date_label) });
  }
  for (const [key, unit] of FUEL) {
    const quote = fuel?.[key];
    items.push({ key, label: quote?.label, unit, buy: null, price: positive(quote?.price),
      change: Number.isFinite(quote?.diff) ? quote.diff : null, date: isoDate(fuel?.date_label) });
  }
  const valid = items.filter((item) => item.price && item.date && item.label);
  if (!valid.length) throw new Error('VnExpress prices: no usable item');
  return { source: 'VnExpress', updatedAt: payload.data.updated_at ?? null, items: valid };
}

export function createCommodities({ fetchImpl = fetch, now = Date.now } = {}) {
  const cache = createTtlCache({ maxEntries: 1, now });
  let last = { source: 'VnExpress', updatedAt: null, items: [] };
  // Fail-soft: the last good prices (each carries its date), or no items before the first good answer.
  return () => cache.get('prices', async () => {
    try {
      const response = await fetchImpl(VNEXPRESS_PRICES, { signal: AbortSignal.timeout(10_000), headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(`VnExpress prices ${response.status}`);
      last = parseCommodities(await response.json());
    } catch (error) {
      console.error('[StockSense API] commodity prices unavailable', error.message);
    }
    return last;
  }, TTL);
}
