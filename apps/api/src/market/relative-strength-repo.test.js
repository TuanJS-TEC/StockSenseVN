import { describe, expect, it } from 'vitest';
import { createPostgresMarketRepository, sortScreener } from './repository.js';
import { validateScreenerFilters } from '../screener/repository.js';

describe('rs20 in the screener', () => {
  const items = [{ symbol: 'A', rs20: 40 }, { symbol: 'B', rs20: null }, { symbol: 'C', rs20: 90 }];
  it('sorts null rs20 last in both directions', () => {
    expect(sortScreener(items, { sort: 'rs20', direction: 'desc' }).map((i) => i.symbol)).toEqual(['C', 'A', 'B']);
    expect(sortScreener(items, { sort: 'rs20', direction: 'asc' }).map((i) => i.symbol)).toEqual(['A', 'C', 'B']);
  });
  it('accepts rs20 as a sort key', () => {
    expect(validateScreenerFilters({ sort: 'rs20' }).sort).toBe('rs20');
  });
});

describe('relativeStrength on the symbol detail', () => {
  it('attaches the symbol entry and loads the price rows once per cache window', async () => {
    let rsLoads = 0;
    const symbolRow = { symbol: 'A', name: 'x', exchange: 'HOSE', industry: null, analysis_enabled: false, indices: [], close_price: 110, price_date: '2026-12-02', price_source: 'ssi', change_percent: 0 };
    const pool = { query: async (sql) => {
      if (sql.includes('rs_bars')) { rsLoads += 1; return { rows: [
        { symbol: 'A', n: 1, trade_date: '2026-12-02', close: '110', adj_close: null },
        { symbol: 'A', n: 6, trade_date: '2026-11-25', close: '100', adj_close: null }] }; }
      if (sql.includes("code = 'VN30'")) return { rows: [{ trade_date: '2026-12-02', close: '1050' }, { trade_date: '2026-11-25', close: '1000' }] };
      if (sql.includes('recent_news')) return { rows: [{ market_date: '2026-12-02', recent_news: 0, news_tracked: false }] };
      return { rows: [symbolRow] };
    } };
    const repo = createPostgresMarketRepository(pool, { modelVersion: null });
    expect((await repo.symbol('A')).relativeStrength).toMatchObject({ excess5: 5, rs5: null });
    await repo.symbol('A');
    expect(rsLoads).toBe(1);
  });
});

describe('relativeStrength when its query fails', () => {
  it('keeps the symbol detail and the screener working, with no rank', async () => {
    const symbolRow = { symbol: 'A', name: 'x', exchange: 'HOSE', industry: null, analysis_enabled: false, indices: [], close_price: 110, price_date: '2026-12-02', price_source: 'ssi', change_percent: 0 };
    const pool = { query: async (sql) => {
      if (sql.includes('rs_bars')) throw new Error('statement timeout');
      if (sql.includes('recent_news')) return { rows: [{ market_date: '2026-12-02', recent_news: 0, news_tracked: false }] };
      return { rows: [symbolRow] };
    } };
    const repo = createPostgresMarketRepository(pool, { modelVersion: null });
    expect((await repo.symbol('A')).relativeStrength).toBeNull();
    expect((await repo.screener({})).items[0].rs20).toBeNull();
  });
});
