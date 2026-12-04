import { describe, expect, it } from 'vitest';
import { interbankLight } from './interbank.js';
import { createPostgresMarketRepository } from './repository.js';

// newest first; `history` are the earlier overnight rates
const day = (i) => new Date(Date.UTC(2026, 11, 2) - i * 86_400_000).toISOString().slice(0, 10);
const rows = (latest, history, extra = {}) => [{ trade_date: day(0), on_rate: String(latest), w1_rate: '4.65', ...extra },
  ...history.map((rate, i) => ({ trade_date: day(i + 1), on_rate: String(rate), w1_rate: '5' }))];
const hundred = Array.from({ length: 100 }, (_, i) => i + 1);   // 1..100

describe('interbankLight', () => {
  it('skips rows without an overnight rate', () => {
    const got = interbankLight([{ trade_date: '2026-12-03', on_rate: null, w1_rate: '4.7' }, ...rows(4, [3.5, ...hundred])]);
    expect(got).toMatchObject({ date: day(0), onRate: 4, w1Rate: 4.65, change: 0.5 });
  });
  it('lights tight at the 80th percentile and easy at the 40th', () => {
    expect(interbankLight(rows(80.5, hundred))).toMatchObject({ percentile: 80, light: 'tight' });
    expect(interbankLight(rows(79.5, hundred))).toMatchObject({ percentile: 79, light: 'normal' });
    expect(interbankLight(rows(40.5, hundred))).toMatchObject({ percentile: 40, light: 'easy' });
  });
  it('has no light under 60 earlier rows', () => {
    expect(interbankLight(rows(5, hundred.slice(0, 59)))).toMatchObject({ percentile: null, light: null });
  });
  it('returns null with no valid row', () => {
    expect(interbankLight([])).toBeNull();
    expect(interbankLight([{ trade_date: day(0), on_rate: null }])).toBeNull();
  });
});

describe('interbank on the market summary', () => {
  it('summary keeps working when the rates query fails', async () => {
    const pool = { query: async (sql) => {
      if (sql.includes('interbank_rates')) throw new Error('relation "interbank_rates" does not exist');
      if (sql.includes('market_index_daily')) return { rows: [{ code: 'VNINDEX', date: '2026-12-02', close: '1250', change_points: '1', change_percent: '0.1' }] };
      return { rows: [] };
    } };
    const summary = await createPostgresMarketRepository(pool, { modelVersion: null }).summary();
    expect(summary.indices.length).toBe(1);
    expect(summary.interbank).toBeNull();
    expect(summary.interbankUnavailable).toBe(true); // a failed read, not "no data" (e.g. a role without SELECT)
  });
});

describe('interbankLight history window (D6)', () => {
  it('reports how many earlier published days the percentile used, capped at 249', () => {
    expect(interbankLight(rows(50, hundred)).historyDays).toBe(100);
    expect(interbankLight(rows(50, Array.from({ length: 400 }, (_, i) => i))).historyDays).toBe(249);
    expect(interbankLight(rows(50, hundred.slice(0, 59)))).toMatchObject({ historyDays: 59, percentile: null });
  });
});
