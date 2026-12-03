import { describe, expect, it } from 'vitest';
import { flowSignals } from './netflows.js';

// 25 sessions, newest first: 2026-12-25 back to 2026-12-01 (calendar days stand in for sessions here).
const days = Array.from({ length: 25 }, (_, i) => `2026-12-${String(25 - i).padStart(2, '0')}`);
const AS_OF = { foreign: days[0], proprietary: days[0] };
const closes = (first = 100, last = 100) => days.map((d, i) => ({ trade_date: d, close: String(i === 0 ? last : i === 20 ? first : 100) }));
const flow = (investor, nets, { gross = 100, from = 0 } = {}) => nets.map((net, i) => ({ trade_date: days[from + i], investor,
  buy_value: String((gross + net) / 2), sell_value: String((gross - net) / 2), net_value: String(net) }));

describe('flowSignals', () => {
  it('sums net5/net20 and the 20-session ratio', () => {
    const s = flowSignals(flow('foreign', Array(20).fill(10)), closes(), AS_OF);
    expect(s.foreign).toMatchObject({ net5: 50, net20: 200, ratio20: 10 });   // 200 / (20 × 100)
    expect(s.asOf).toBe(days[0]);
    expect(s.foreign.asOf).toBe(days[0]);
  });
  it('counts a buy streak and stops at the first sign change', () => {
    expect(flowSignals(flow('foreign', [5, 3, 1, -2, 4]), closes(), AS_OF).foreign.streak).toEqual({ side: 'buy', sessions: 3 });
    expect(flowSignals(flow('proprietary', [-5, -1, 2]), closes(), AS_OF).proprietary.streak).toEqual({ side: 'sell', sessions: 2 });
  });
  it('ends the streak at a zero net, and has none when the newest net is zero', () => {
    expect(flowSignals(flow('foreign', [5, 0, 3]), closes(), AS_OF).foreign.streak).toEqual({ side: 'buy', sessions: 1 });
    expect(flowSignals(flow('foreign', [0, 3]), closes(), AS_OF).foreign.streak).toBeNull();
  });
  it('ends the streak at a session without a row', () => {
    const rows = [...flow('proprietary', [5, 4]), ...flow('proprietary', [3], { from: 3 })];   // days[2] missing
    expect(flowSignals(rows, closes(), AS_OF).proprietary.streak).toEqual({ side: 'buy', sessions: 2 });
  });
  it('nulls an investor whose newest row is stale', () => {
    const s = flowSignals([...flow('foreign', [5, 5]), ...flow('proprietary', [5, 5], { from: 1 })], closes(), AS_OF);
    expect(s.foreign).not.toBeNull();
    expect(s.proprietary).toBeNull();
  });
  it('nulls net20 and the ratio with fewer than 20 sessions of history', () => {
    const s = flowSignals(flow('foreign', Array(5).fill(10)), closes().slice(0, 10), AS_OF);
    expect(s.foreign).toMatchObject({ net5: 50, net20: null, ratio20: null });
  });
  it('flags price up with foreign net selling only past 2% and a 5% ratio', () => {
    const sell = (ratio) => flow('foreign', Array(20).fill(-ratio));            // gross 100 a session → ratio20 = -ratio %
    expect(flowSignals(sell(5), closes(100, 101.9), AS_OF).divergence).toBeNull();
    expect(flowSignals(sell(5), closes(100, 102), AS_OF)).toMatchObject({ divergence: 'price_up_foreign_net_sell', priceChange20: 2 });
    expect(flowSignals(sell(4.9), closes(100, 102), AS_OF).divergence).toBeNull();
    expect(flowSignals(flow('foreign', Array(20).fill(6)), closes(100, 97), AS_OF).divergence).toBe('price_down_foreign_net_buy');
  });
  it('judges each investor against its own newest date (proprietary is published a day later)', () => {
    const s = flowSignals([...flow('foreign', [5, 5]), ...flow('proprietary', [-3, -2], { from: 1 })], closes(),
      { foreign: days[0], proprietary: days[1] });
    expect(s.asOf).toBe(days[0]);
    expect(s.proprietary).toMatchObject({ asOf: days[1], streak: { side: 'sell', sessions: 2 } });
  });
  it('keeps today\'s flows before today\'s close is stored (price catch-up after the Finhay push)', () => {
    const s = flowSignals(flow('foreign', Array(20).fill(10)), closes().slice(1), AS_OF);   // no close on days[0] yet
    expect(s.foreign).toMatchObject({ asOf: days[0], net5: 50, net20: 200, streak: { side: 'buy', sessions: 20 } });
  });
  it('returns null without an as-of date or any row', () => {
    expect(flowSignals([], closes(), AS_OF)).toBeNull();
    expect(flowSignals(flow('foreign', [1]), closes(), {})).toBeNull();
  });
});
