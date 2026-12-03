import { describe, expect, it } from 'vitest';
import { percentileRank, relativeStrength } from './relative-strength.js';

const D1 = '2026-12-02', D6 = '2026-11-25', D21 = '2026-11-04';
const bar = (symbol, n, trade_date, close, adj_close = null) => ({ symbol, n, trade_date, close: String(close), adj_close: adj_close == null ? null : String(adj_close) });
const vn30 = [{ trade_date: D1, close: '1050' }, { trade_date: D6, close: '1000' }, { trade_date: D21, close: '1000' }];

describe('percentileRank', () => {
  it('spreads 1..99 and gives ties the same rank', () => {
    expect([1, 2, 3].map((v) => percentileRank(v, [1, 2, 3]))).toEqual([1, 50, 99]);
    expect([5, 5, 9].map((v) => percentileRank(v, [5, 5, 9]))).toEqual([1, 1, 99]);
    expect(percentileRank(4, [4])).toBeNull();
  });
});

describe('relativeStrength', () => {
  const bars = [
    bar('A', 1, D1, 110), bar('A', 6, D6, 100), bar('A', 21, D21, 100),
    bar('B', 1, D1, 100), bar('B', 6, D6, 100), bar('B', 21, D21, 100),
    bar('C', 1, D1, 120), bar('C', 6, D6, 100), bar('C', 21, D21, 80),
    bar('D', 1, D6, 100), bar('D', 6, '2026-11-18', 90), bar('D', 21, '2026-10-28', 90),
  ];
  it('measures excess return over VN30 and ranks it', () => {
    const rs = relativeStrength(bars, vn30);
    expect(rs.get('A')).toEqual({ asOf: D1, excess5: 5, excess20: 5, rs5: 50, rs20: 50 });
    expect(rs.get('B')).toMatchObject({ excess5: -5, excess20: -5, rs5: 1, rs20: 1 });
    expect(rs.get('C')).toMatchObject({ excess5: 15, excess20: 45, rs5: 99, rs20: 99 });
  });
  it('nulls a symbol whose newest bar is older than VN30', () => {
    expect(relativeStrength(bars, vn30).get('D')).toEqual({ asOf: D6, excess5: null, excess20: null, rs5: null, rs20: null });
  });
  it('uses adjusted closes only when both ends have them', () => {
    const rs = relativeStrength([bar('E', 1, D1, 90, 108), bar('E', 6, D6, 100, 100), bar('E', 21, D21, 100)], vn30);
    expect(rs.get('E')).toMatchObject({ excess5: 3, excess20: -15 });
  });
  it('nulls the horizon when VN30 lacks an endpoint date', () => {
    const rs = relativeStrength([bar('F', 1, D1, 110), bar('F', 6, D6, 100), bar('F', 21, '2026-11-03', 100)], vn30);
    expect(rs.get('F')).toMatchObject({ excess5: 5, excess20: null, rs20: null });
  });
  it('nulls a horizon without enough history', () => {
    expect(relativeStrength([bar('G', 1, D1, 110), bar('G', 6, D6, 100)], vn30).get('G')).toMatchObject({ excess20: null });
  });
  it('ignores rows without a bar index or date and does not throw', () => {
    const rs = relativeStrength([{ symbol: 'X', close: '1' }, bar('A', 1, D1, 110)], [{ close: '1' }, ...vn30]);
    expect(rs.has('X')).toBe(false);
    expect(rs.get('A')).toMatchObject({ excess5: null, excess20: null });
  });
});
