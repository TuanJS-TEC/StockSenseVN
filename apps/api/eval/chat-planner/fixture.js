// Synthetic market for the planner development set: same shapes as the market repository serves. No real user data.
const bars = (base, count = 60) => Array.from({ length: count }, (_, i) => {
  const close = base + (i % 7) * 100 - 300;
  const date = new Date(Date.UTC(2026, 7, 3 + i)).toISOString().slice(0, 10);
  return { date, open: close - 100, high: close + 200, low: close - 200, close, volume: 1_000_000 + i, turnover: close * 1_000_000 };
});
const SYMBOLS = [['FPT', 'HOSE', 'Công nghệ', 52_700], ['HPG', 'HOSE', 'Thép', 24_000], ['GAS', 'HOSE', 'Dầu khí', 76_000],
  ['SSI', 'HOSE', 'Chứng khoán', 31_500], ['MWG', 'HOSE', 'Bán lẻ', 61_200], ['VNM', 'HOSE', 'Thực phẩm', 66_800], ['HUT', 'HNX', 'Xây dựng', 12_500]];
const PRICES = Object.fromEntries(SYMBOLS.map(([symbol, , , base]) => [symbol, bars(base)]));
const BOARD = { date: PRICES.FPT.at(-1).date,
  items: SYMBOLS.map(([symbol, exchange, industry]) => ({ symbol, exchange, industry, tones: { close: 'ref' } })) };
const target = (date) => ({ date, status: 'confirmed', firstUnknownDate: null, calendarVersion: 'eval' });
const band = (riskLevel, lowPct, highPct, baseClose, due) => ({ riskLevel, range: { lowPct, highPct, coverage: 0.8 },
  dataDate: '2026-10-07', baseClose, stale: false, batchId: 7, modelVersion: 'eval-0.0.1', target: target(due) });
// GAS has no band; HUT is display-only.
const FORECASTS = {
  FPT: { t2: band('low', -0.021, 0.02, 52_700, '2026-10-09'), t5: band('high', -0.056, 0.057, 52_700, '2026-10-14') },
  HPG: { t2: band('normal', -0.031, 0.028, 24_000, '2026-10-09'), t5: band('low', -0.051, 0.043, 24_000, '2026-10-14') },
  SSI: { t2: band('high', -0.042, 0.041, 31_500, '2026-10-09'), t5: band('high', -0.081, 0.079, 31_500, '2026-10-14') },
  MWG: { t2: band('normal', -0.029, 0.03, 61_200, '2026-10-09'), t5: band('normal', -0.06, 0.061, 61_200, '2026-10-14') },
  VNM: { t2: band('low', -0.015, 0.016, 66_800, '2026-10-09'), t5: band('low', -0.034, 0.035, 66_800, '2026-10-14') },
  GAS: { t2: null, t5: null },
};
const news = (symbol, n) => Array.from({ length: n }, (_, i) => ({ id: `${symbol}-${i}`, title: `${symbol} tin tổng hợp số ${i + 1}`, source: 'cafef',
  publishedAt: `2026-10-0${7 - i}T02:00:00.000Z`, url: `https://cafef.vn/${symbol.toLowerCase()}-${i}.chn` }));
const NEWS = { FPT: news('FPT', 4), HPG: news('HPG', 2), SSI: news('SSI', 1) };

export function fixtureMarket({ broken = false } = {}) {
  return {
    board: async () => BOARD,
    prices: async (symbol) => (PRICES[symbol] ? { items: PRICES[symbol] } : null),
    symbol: async (symbol) => {
      if (broken && symbol === 'MWG') throw new Error('synthetic outage');
      if (symbol === 'HUT') return { symbol, analysisEnabled: false, forecasts: null };
      return FORECASTS[symbol] ? { symbol, analysisEnabled: true, forecasts: FORECASTS[symbol] } : null;
    },
    status: async () => ({ state: 'demo', dataDate: '2026-10-07', modelVersion: 'eval-0.0.1' }),
    calendar: async () => ({ days: [], ranges: [{ from: '2026-01-01', to: '2026-12-31' }], version: 'eval' }),
    nlpNews: async (symbol, { from, to }) => {
      if (broken && symbol === 'HPG') throw new Error('synthetic outage');
      return { from, to, items: NEWS[symbol] ?? [] };
    },
    summary: async () => ({ indices: [{ code: 'VNINDEX', label: 'VN-Index', value: 1741.62, changePoints: -13.99, changePercent: -0.8, date: '2026-10-07', source: 'ssi' }],
      breadth: { advances: 1, nochanges: 3, declines: 3, scope: 'tracked', total: 7, date: '2026-10-07' } }),
  };
}

// The evaluator never touches personal data; these answer "no data" if a question routes there by mistake.
export const noPersonalData = {
  portfolios: { snapshot: async () => ({ positions: [], summary: { market_value: 0, cost_basis: 0, unrealized_pnl: 0, realized_pnl: 0 } }) },
  plans: { list: async () => ({ items: [] }) },
  journal: { list: async () => ({ items: [] }), stats: async () => ({ entries: 0, closed_plans: 0, wins: 0, losses: 0, breakeven: 0, realized_pnl: 0 }) },
  watchlist: { list: async () => ({ items: [] }) },
};
export const EVAL_NOW = () => Date.parse('2026-10-08T03:00:00Z');
