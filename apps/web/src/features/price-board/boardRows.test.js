import { describe, expect, it } from 'vitest';
import { applyUpdate, fromSnapshot, groupItems, toSnapshot } from './boardRows.js';

const fpt = { symbol: 'FPT', exchange: 'HOSE', name: 'FPT', reference: 46950, ceiling: 50200, floor: 43700, price: 47050, matchedVolume: 8400,
  bids: [[47000, 100]], asks: [[47100, 200]], volume: 1000 };
const snapshot = { updatedAt: '2026-11-19T02:30:00Z', indices: [{ code: 'VNINDEX' }], vn30: ['FPT'], vn100: [], hnx30: [], rows: [fpt] };

describe('board rows', () => {
  it('round-trips a snapshot through the in-memory board (what sessionStorage keeps)', () => {
    const board = fromSnapshot(snapshot);
    expect(board.vn30.has('FPT')).toBe(true);
    expect(board.rows.get('FPT').cells).toMatchObject({ price: 47050, bp0: 47000, bv0: 100, ap0: 47100, ap1: undefined });
    expect(toSnapshot(board)).toEqual(snapshot);
  });

  it('flashes only the cells a stream update changed', () => {
    const board = fromSnapshot(snapshot);
    const next = applyUpdate(board, { updatedAt: '2026-11-19T02:30:03Z', rows: [{ ...fpt, price: 47100, volume: 1300 }] });
    expect(next.rows.get('FPT').flash).toEqual({ price: 1, volume: 1 });
    expect(next.updatedAt).toBe('2026-11-19T02:30:03Z');
    expect(next.indices).toBe(board.indices);
    expect(board.rows.get('FPT').price).toBe(47050); // the previous board is untouched
    expect(applyUpdate(null, { rows: [] })).toBeNull();
  });
});

describe('overview group items', () => {
  const tracked = [{ symbol: 'FPT', exchange: 'HOSE', indices: ['VN30', 'VN100'], closePrice: 47050 }];
  const aaa = { ...fpt, symbol: 'AAA', name: 'AAA', price: 0, reference: 8000 };
  const shs = { ...fpt, symbol: 'SHS', exchange: 'HNX' };
  const board = fromSnapshot({ ...snapshot, vn100: ['FPT', 'AAA'], rows: [fpt, aaa, shs] });
  const symbols = (items) => items.map((item) => item.symbol);

  it('lists every listed stock of an exchange or live basket, keeping tracked data', () => {
    const hose = groupItems(tracked, board, 'HOSE');
    expect(symbols(hose)).toEqual(['FPT', 'AAA']);
    expect(hose[0]).toBe(tracked[0]);
    expect(hose[1]).toMatchObject({ closePrice: 8000, changePercent: 0, analysisEnabled: false, tracked: false });
    expect(symbols(groupItems(tracked, board, 'VN100'))).toEqual(['FPT', 'AAA']);
    expect(symbols(groupItems(tracked, board, 'HNX'))).toEqual(['SHS']);
  });

  it('falls back to the tracked symbols for "all", without a board, or without that basket', () => {
    expect(groupItems(tracked, board, 'all')).toEqual(tracked);
    expect(groupItems(tracked, null, 'HOSE')).toEqual(tracked);
    expect(groupItems(tracked, board, 'HNX30')).toEqual([]);
    expect(groupItems(tracked, fromSnapshot({ ...snapshot, vn30: [] }), 'VN30')).toEqual(tracked);
  });
});
