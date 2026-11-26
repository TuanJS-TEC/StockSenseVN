import { describe, it, expect } from 'vitest';
import { applyTick, bucketStart, inTradingSession, isIntraday, sessionStartIndex } from './intraday.js';

// 2026-11-19 09:15:00 and 09:17:30 Vietnam time.
const T0915 = 1795054500;
const T0917 = T0915 + 150;

describe('intraday candles', () => {
  it('recognises intraday resolutions and aligns buckets on Vietnam clock times', () => {
    expect(['1', '5', '15', '30', '1H'].every(isIntraday)).toBe(true);
    expect(isIntraday('day')).toBe(false);
    expect(bucketStart(T0917, '5')).toBe(T0915);
    expect(bucketStart(T0917, '1')).toBe(T0917 - 30);
    expect(bucketStart(T0917, '1H')).toBe(T0915 - 15 * 60); // 09:00 VN
  });

  it('folds trades into the current candle and opens a new one in the next bucket', () => {
    const bars = [{ time: T0915, open: 47000, high: 47100, low: 46900, close: 47050, volume: 1000 }];
    let state = applyTick(bars, { time: T0917, price: 47200, totalVolume: 50_000 }, '5');
    expect(state).toEqual({ bars, lastTotal: 50_000 }); // first quote only sets the baseline
    state = applyTick(state.bars, { time: T0917, price: 47200, totalVolume: 50_300 }, '5', state.lastTotal);
    expect(state.bars).toEqual([{ time: T0915, open: 47000, high: 47200, low: 46900, close: 47200, volume: 1300 }]);
    state = applyTick(state.bars, { time: T0915 + 300, price: 46800, totalVolume: 50_500 }, '5', state.lastTotal);
    expect(state.bars.at(-1)).toEqual({ time: T0915 + 300, open: 46800, high: 46800, low: 46800, close: 46800, volume: 200 });
    expect(state.lastTotal).toBe(50_500);
  });

  it('ignores quotes without a trade and quotes older than the newest candle', () => {
    const bars = [{ time: T0915, open: 1, high: 1, low: 1, close: 1, volume: 1 }];
    expect(applyTick(bars, { time: T0915 + 600, price: 2, totalVolume: 10 }, '5', 10).bars).toBe(bars); // bid/ask change only
    expect(applyTick(bars, { time: T0915 - 600, price: 2, totalVolume: 20 }, '5', 10).bars).toBe(bars);
    expect(applyTick(bars, { time: T0915, price: null, totalVolume: 20 }, '5', 10).bars).toBe(bars);
  });

  it('finds where the latest session starts, also after a new day\'s first trade', () => {
    const day = 86_400;
    const bars = [T0915 - day, T0915 - day + 300, T0915, T0915 + 300].map((time) => ({ time }));
    expect(sessionStartIndex(bars)).toBe(2);
    expect(sessionStartIndex(bars.slice(0, 2))).toBe(0);
    expect(sessionStartIndex([])).toBe(0);
    // Yesterday's candles, then the first trade of today: today alone is the session.
    const rolled = applyTick(bars.slice(0, 2), { time: T0915, price: 5, totalVolume: 20 }, '5', 10).bars;
    expect(sessionStartIndex(rolled)).toBe(2);
  });

  it('knows the trading window in Vietnam time', () => {
    expect(inTradingSession(new Date('2026-11-19T02:30:00Z'))).toBe(true); // Thu 09:30
    expect(inTradingSession(new Date('2026-11-19T05:00:00Z'))).toBe(true); // lunch break still streams quotes
    expect(inTradingSession(new Date('2026-11-19T09:00:00Z'))).toBe(false); // Thu 16:00
    expect(inTradingSession(new Date('2026-11-21T02:30:00Z'))).toBe(false); // Sat
  });
});
