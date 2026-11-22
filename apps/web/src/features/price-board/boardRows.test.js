import { describe, expect, it } from 'vitest';
import { applyUpdate, fromSnapshot, toSnapshot } from './boardRows.js';

const fpt = { symbol: 'FPT', exchange: 'HOSE', name: 'FPT', reference: 46950, ceiling: 50200, floor: 43700, price: 47050, matchedVolume: 8400,
  bids: [[47000, 100]], asks: [[47100, 200]], volume: 1000 };
const snapshot = { updatedAt: '2026-11-19T02:30:00Z', indices: [{ code: 'VNINDEX' }], vn30: ['FPT'], rows: [fpt] };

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
