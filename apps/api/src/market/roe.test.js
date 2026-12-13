import { describe, expect, it } from 'vitest';
import { annualRoe } from './roe.js';
import { createPostgresMarketRepository } from './repository.js';

// FPT, VND, as pg returns bigint (strings), newest first.
const FPT = [
  { fiscal_year: 2025, net_profit: '11232339450734', equity: '43748040747539' },
  { fiscal_year: 2024, net_profit: '9427422530444', equity: '35727540104800' },
  { fiscal_year: 2023, net_profit: '7788049739616', equity: '29933011216233' },
  { fiscal_year: 2022, net_profit: null, equity: '25356124687812' },
];

describe('annual ROE: net profit / average of opening and closing equity (knowledge entry roe)', () => {
  it('gives one figure per year whose opening equity is known', () => {
    expect(annualRoe(FPT)).toEqual([{ year: 2025, pct: 28.3 }, { year: 2024, pct: 28.7 }, { year: 2023, pct: 28.2 }]);
  });
  it('keeps a loss negative and skips a gap year, a missing profit and non-positive equity', () => {
    const row = (fiscal_year, net_profit, equity) => ({ fiscal_year, net_profit, equity });
    expect(annualRoe([row(2025, '-10', '90'), row(2024, '5', '110')])).toEqual([{ year: 2025, pct: -10 }]);
    expect(annualRoe([row(2025, '10', '100'), row(2023, '10', '100')])).toBeNull();
    expect(annualRoe([row(2025, null, '100'), row(2024, '1', '100')])).toBeNull();
    expect(annualRoe([row(2025, '10', '100'), row(2024, '10', '-5')])).toBeNull();
    expect(annualRoe([])).toBeNull();
  });
});

describe('ROE on the symbol detail', () => {
  const symbolRow = { symbol: 'FPT', name: 'x', exchange: 'HOSE', industry: null, analysis_enabled: false, indices: [], close_price: 110, price_date: '2026-12-02', price_source: 'ssi', change_percent: 0 };
  const repo = (financials, valuations = async () => ({ rows: [] })) => createPostgresMarketRepository({ query: async (sql) => {
    if (sql.includes('annual_financials')) return financials();
    if (sql.includes('symbol_valuations')) return valuations();
    if (sql.includes('recent_news')) return { rows: [{ market_date: '2026-12-02', recent_news: 0, news_tracked: false }] };
    return { rows: /flow_|rs_bars|code = 'VN30'/.test(sql) ? [] : [symbolRow] };
  } }, { modelVersion: null });
  it('attaches the yearly figures', async () => {
    const detail = await repo(async () => ({ rows: FPT })).symbol('FPT');
    expect(detail.roe[0]).toEqual({ year: 2025, pct: 28.3 });
    expect(detail.dataUnavailable).not.toContain('roe');
  });
  it('attaches the valuation, and only its date while shares are pending', async () => {
    const row = { trade_date: '2026-12-11', close: '47600', eps: '5456', pe: '8.73', pb: '2.09', fiscal_period: 'Q3 2026', shares_pending: false };
    const detail = async (one) => (await repo(async () => ({ rows: FPT }), async () => ({ rows: [one] })).symbol('FPT')).valuation;
    expect(await detail(row)).toEqual({ asOf: '2026-12-11', sharesPending: false, close: 47600, eps: 5456, pe: 8.73, pb: 2.09, period: 'Q3 2026' });
    expect((await detail({ ...row, pe: null })).pe).toBeNull();
    expect(await detail({ ...row, shares_pending: true })).toEqual({ asOf: '2026-12-11', sharesPending: true });
  });
  it('keeps the page working and says which read failed', async () => {
    const detail = await repo(async () => { throw new Error('permission denied for table annual_financials'); }).symbol('FPT');
    expect(detail).toMatchObject({ symbol: 'FPT', roe: null });
    expect(detail.dataUnavailable).toContain('roe');
  });
});
