// Synthetic market for the evidence set: the planner set's market plus a stale band (MWG T+5) and a symbol whose last
// price is older than the board's newest session (VCB, with an adjusted close that differs from the traded one).
import { fixtureMarket as plannerMarket } from '../chat-planner/fixture.js';

const VCB = Array.from({ length: 55 }, (_, i) => {
  const close = 61_000 + (i % 5) * 200;
  const date = new Date(Date.UTC(2026, 7, 3 + i)).toISOString().slice(0, 10);
  return { date, open: close - 100, high: close + 300, low: close - 300, close, adjClose: i < 40 ? Math.round(close * 0.95) : close, volume: 2_000_000 + i, turnover: close * 2_000_000 };
});

export function fixtureMarket(options = {}) {
  const base = plannerMarket(options);
  return {
    ...base,
    board: async () => { const board = await base.board(); return { ...board, items: [...board.items, { symbol: 'VCB', exchange: 'HOSE', industry: 'Ngân hàng', tones: { close: 'ref' } }] }; },
    prices: async (symbol, range) => (symbol === 'VCB' ? { items: VCB } : base.prices(symbol, range)),
    symbol: async (symbol) => {
      if (symbol === 'VCB') return { symbol, analysisEnabled: true, forecasts: { t2: null, t5: null } };
      const detail = await base.symbol(symbol);
      if (symbol !== 'MWG' || !detail) return detail;
      return { ...detail, forecasts: { ...detail.forecasts, t5: { ...detail.forecasts.t5, stale: true, dataDate: '2026-10-02' } } };
    },
  };
}
