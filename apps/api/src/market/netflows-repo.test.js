import { describe, expect, it } from 'vitest';
import { createPostgresMarketRepository, sortScreener } from './repository.js';
import { validateScreenerFilters } from '../screener/repository.js';

const symbolRow = { symbol: 'A', name: 'x', exchange: 'HOSE', industry: null, analysis_enabled: false, indices: [], close_price: 110, price_date: '2026-12-02', price_source: 'ssi', change_percent: 0 };
const days = Array.from({ length: 21 }, (_, i) => new Date(Date.UTC(2026, 11, 2 - i)).toISOString().slice(0, 10));

function fakePool({ failFlows = false } = {}) {
  const loads = { flows: 0 };
  const pool = { query: async (sql) => {
    if (sql.includes('flow_rows')) {
      loads.flows += 1;
      if (failFlows) throw new Error('statement timeout');
      return { rows: days.map((d) => ({ symbol: 'A', trade_date: d, investor: 'foreign', buy_value: '60', sell_value: '40', net_value: '20' })) };
    }
    if (sql.includes('flow_as_of')) return { rows: [{ investor: 'foreign', as_of: days[0] }, { investor: 'proprietary', as_of: days[1] }] };
    if (sql.includes('flow_closes')) return { rows: days.map((d) => ({ symbol: 'A', trade_date: d, close: '100' })) };
    if (sql.includes('rs_bars') || sql.includes("code = 'VN30'")) return { rows: [] };
    if (sql.includes('recent_news')) return { rows: [{ market_date: '2026-12-02', recent_news: 0, news_tracked: false }] };
    return { rows: [symbolRow] };
  } };
  return { pool, loads };
}

describe('net flows on the symbol detail and screener', () => {
  it('attaches flows on the detail with one load per cache window', async () => {
    const { pool, loads } = fakePool();
    const repo = createPostgresMarketRepository(pool, { modelVersion: null });
    expect((await repo.symbol('A')).flows.foreign).toMatchObject({ net5: 100, net20: 400, ratio20: 20, streak: { side: 'buy', sessions: 21 } });
    expect((await repo.screener({})).items[0].foreignNet20).toBe(400);
    expect(loads.flows).toBe(1);
  });
  it('keeps detail and screener working when the flows query fails', async () => {
    const repo = createPostgresMarketRepository(fakePool({ failFlows: true }).pool, { modelVersion: null });
    expect((await repo.symbol('A')).flows).toBeNull();
    expect((await repo.screener({})).items[0].foreignNet20).toBeNull();
  });
  it('sorts null foreignNet20 last in both directions', () => {
    const items = [{ symbol: 'A', foreignNet20: -5 }, { symbol: 'B', foreignNet20: null }, { symbol: 'C', foreignNet20: 9 }];
    expect(sortScreener(items, { sort: 'foreignNet20', direction: 'desc' }).map((i) => i.symbol)).toEqual(['C', 'A', 'B']);
    expect(sortScreener(items, { sort: 'foreignNet20', direction: 'asc' }).map((i) => i.symbol)).toEqual(['A', 'C', 'B']);
    expect(validateScreenerFilters({ sort: 'foreignNet20' }).sort).toBe('foreignNet20');
  });
});
