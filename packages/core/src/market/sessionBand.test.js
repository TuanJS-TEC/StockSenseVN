import { describe, it, expect } from 'vitest';
import { bandPosition, bandPrices, cumulativeLimit, excessMove, pulseLevel, pulseVersusModel, relativeVolume, volumeMark } from './sessionBand.js';
import { calendarComplete, expectedTradeDate, habitStats, lastClosedSession, longBreaks, planStatements, sessionsBetween, settlementDates } from './settlement.js';

// 2026-11-19 (Thursday) at the given Vietnam time, as epoch ms.
const at = (hhmm, day = '2026-11-19') => Date.parse(`${day}T${hhmm}:00+07:00`);
const HOLIDAYS = ['2026-04-27', '2026-04-30', '2026-05-01', '2026-09-02', '2027-01-01'];

describe('NV1 band in VND (BR-M15-01, BR-M15-02)', () => {
  it('compounds the daily limit per exchange', () => {
    const hose = cumulativeLimit('HOSE', 2);
    expect(hose.up).toBeCloseTo(0.1449, 4);
    expect(hose.down).toBeCloseTo(-0.1351, 4);
    expect(cumulativeLimit('UPCOM', 1).up).toBeCloseTo(0.15, 9);
    expect(cumulativeLimit('UPCOM', 1).down).toBeCloseTo(-0.15, 9);
    expect(cumulativeLimit('HOSE', 2, { first: { up: 0.2, down: 0.2 } }).up).toBeCloseTo(1.2 * 1.07 - 1, 6);
  });

  it('turns a forecast_ranges row into tick-rounded prices and clips beyond the cumulative limit', () => {
    const band = bandPrices({ lowPct: -0.0281, highPct: 0.0303, baseClose: 45_700, exchange: 'HOSE', sessions: 2 });
    expect(band).toMatchObject({ base: 45_700, low: 44_400, high: 47_100, clippedLow: false, clippedHigh: false, adjusted: null });
    const wide = bandPrices({ lowPct: -0.2, highPct: 0.2, baseClose: 27_600, exchange: 'HOSE', sessions: 2 });
    expect(wide.clippedHigh && wide.clippedLow).toBe(true);
    expect(wide.high).toBe(31_600);
    expect(wide.rawHigh).toBe(33_100);
  });

  it('restates the band on an ex-rights day (reference away from the data-date close)', () => {
    const band = bandPrices({ lowPct: -0.02, highPct: 0.02, baseClose: 61_200, exchange: 'HOSE', sessions: 5, reference: 59_700, previousSession: true });
    expect(band.adjusted).toEqual({ factor: 59_700 / 61_200, from: 61_200, to: 59_700 });
    expect(band.base).toBe(59_700);
    // Same gap but the band is older than the previous session, or UPCoM (VWAP reference): no restatement.
    expect(bandPrices({ lowPct: -0.02, highPct: 0.02, baseClose: 61_200, exchange: 'HOSE', sessions: 5, reference: 59_700 }).adjusted).toBeNull();
    expect(bandPrices({ lowPct: -0.02, highPct: 0.02, baseClose: 61_200, exchange: 'UPCOM', sessions: 5, reference: 59_700, previousSession: true }).adjusted).toBeNull();
  });

  it('returns null without a base close (no fallback band)', () => {
    expect(bandPrices({ lowPct: -0.02, highPct: 0.02, baseClose: null, exchange: 'HOSE', sessions: 2 })).toBeNull();
  });

  it('places the live price with a 15% "near" zone', () => {
    const band = { low: 44_000, high: 48_000 };
    expect(bandPosition(46_000, band)).toBe('inside');
    expect(bandPosition(47_500, band)).toBe('near_high');
    expect(bandPosition(44_500, band)).toBe('near_low');
    expect(bandPosition(48_050, band)).toBe('above');
    expect(bandPosition(43_900, band)).toBe('below');
    expect(bandPosition(46_000, null)).toBeNull();
  });
});

describe('NV1 session pulse (BR-M15-03..05)', () => {
  const base = { reference: 45_700, ceiling: 48_850, floor: 42_550, sigmaPct: 1.6, adv20Value: 200e9, minAdv20Value: 10e9, minutes: 13 * 60 + 45 };

  it('ranks |Δ%| against σ250 and skips ATO / the first 15 minutes', () => {
    expect(pulseLevel({ ...base, price: 45_550 }).key).toBe('normal');
    expect(pulseLevel({ ...base, price: 46_950 }).key).toBe('strong');
    expect(pulseLevel({ ...base, price: 47_300 }).key).toBe('very_strong');
    expect(pulseLevel({ ...base, price: 47_300, minutes: 9 * 60 + 20 }).key).toBe('warming');
    expect(pulseLevel({ ...base, price: 47_300, session: 'ATO' }).key).toBe('warming');
    expect(pulseLevel({ ...base, price: 45_550, session: 'PRE', minutes: 16 * 60 }).key).toBe('normal'); // SSI's PRE after the close
  });

  it('reports limit hits, thin liquidity and short history instead of a level', () => {
    expect(pulseLevel({ ...base, price: 48_850 }).key).toBe('limit_up');
    expect(pulseLevel({ ...base, price: 42_550 }).key).toBe('limit_down');
    expect(pulseLevel({ ...base, price: 46_000, adv20Value: 5e9 }).key).toBe('illiquid');
    expect(pulseLevel({ ...base, price: 46_000, sessions: 120 }).key).toBe('no_history');
  });

  it('compares volume with the same 15-minute mark, or with the whole day when minute history is short', () => {
    expect(volumeMark(9 * 60 + 10)).toBeNull();
    expect(volumeMark(13 * 60 + 44)).toBe(13 * 60 + 30);
    const profile = { minuteSessions: 20, vol20: 2_000_000, volBuckets: { [13 * 60 + 30]: 1_000_000 } };
    expect(relativeVolume(1_500_000, 13 * 60 + 44, profile)).toEqual({ ratio: 1.5, basis: 'same_time', mark: 13 * 60 + 30 });
    expect(relativeVolume(1_500_000, 13 * 60 + 44, { ...profile, minuteSessions: 8 })).toMatchObject({ ratio: 0.75, basis: 'whole_day' });
  });

  it('separates the market part and compares with the model level', () => {
    expect(excessMove(2, 1.2, 1)).toBeCloseTo(0.8, 9);
    expect(excessMove(2, null, 1)).toBeNull();
    expect(pulseVersusModel('very_strong', 'low')).toBe('above_model');
    expect(pulseVersusModel('strong', 'high')).toBe('as_model');
    expect(pulseVersusModel('warming', 'low')).toBeNull();
  });
});

describe('NV2 settlement calendar (BR-M16-01..03)', () => {
  it('moves orders after 14:45 or on closed days to the next session', () => {
    expect(expectedTradeDate(at('13:45'), HOLIDAYS)).toBe('2026-11-19');
    expect(expectedTradeDate(at('14:50'), HOLIDAYS)).toBe('2026-11-20');
    expect(expectedTradeDate(at('10:00', '2026-11-21'), HOLIDAYS)).toBe('2026-11-23');
  });

  it('settles T+2 in sessions, skipping weekends and holidays', () => {
    expect(settlementDates('2026-11-19', HOLIDAYS)).toEqual({ trade: '2026-11-19', sell: '2026-11-23', days: 2, sessions: ['2026-11-19', '2026-11-20', '2026-11-23'] });
    expect(settlementDates('2026-12-30', HOLIDAYS).sell).toBe('2027-01-04');
    expect(settlementDates('2026-11-19', HOLIDAYS, 3).sell).toBe('2026-11-24');
    expect(sessionsBetween('2026-11-18', '2026-11-25', HOLIDAYS)).toBe(5);
  });

  it('knows the last closed session and flags long breaks and missing years', () => {
    expect(lastClosedSession(at('13:45'), HOLIDAYS)).toBe('2026-11-18');
    expect(lastClosedSession(at('15:30'), HOLIDAYS)).toBe('2026-11-19');
    expect(lastClosedSession(at('15:30'), HOLIDAYS, 17 * 60)).toBe('2026-11-18');
    expect(lastClosedSession(at('09:00', '2026-11-23'), HOLIDAYS)).toBe('2026-11-20');
    expect(longBreaks('2026-04-24', '2026-05-06', [...HOLIDAYS, '2026-04-28', '2026-04-29'], { '2026-04-30': 'Giải phóng miền Nam' })).toEqual([{ from: '2026-04-25', to: '2026-05-03', days: 9, names: ['Giải phóng miền Nam'] }]);
    expect(longBreaks('2026-11-19', '2026-11-25', HOLIDAYS)).toEqual([]);
    expect(calendarComplete('2027-03-01', HOLIDAYS)).toBe(true);
    expect(calendarComplete('2028-03-01', HOLIDAYS)).toBe(false);
  });
});

describe('NV2 plan next to the band (BR-M16-04, BR-M16-05)', () => {
  const settlement = settlementDates('2026-11-19', HOLIDAYS);
  const bands = { t2: { low: 44_400, high: 47_100, due: '2026-11-20' }, t5: { low: 43_650, high: 47_900, due: '2026-11-25' } };
  const codes = (list) => list.map((s) => s.code);

  it('describes positions only, never a suggested level', () => {
    const list = planStatements({ stop: 44_800, target: 48_750, reference: 45_700, exchange: 'HOSE', settlement, bands });
    expect(codes(list)).toEqual(['stop_in_t2', 'target_out_t5', 'stop_before_sell']);
    for (const s of list) expect(s.text).not.toMatch(/nên|khuyến nghị|đề xuất|hãy|mua vào|bán ra/i);
    expect(codes(planStatements({ stop: 44_000, target: 47_000, reference: 45_700, exchange: 'HOSE', settlement, bands }))).toEqual(['stop_in_t5', 'target_in_t5', 'stop_before_sell']);
  });

  it('flags levels the cumulative limit cannot reach, and plans longer than the band', () => {
    const list = planStatements({ stop: 30_000, target: 60_000, reference: 45_700, exchange: 'HOSE', settlement, bands, expiresOn: '2026-12-04', holidays: HOLIDAYS });
    expect(codes(list)).toEqual(['stop_out_t5', 'target_out_t5', 'stop_unreachable', 'target_unreachable', 'stop_before_sell', 'beyond_band']);
  });

  it('keeps calendar and limit statements without a band (no model / no batch)', () => {
    expect(codes(planStatements({ stop: 44_800, target: 48_750, reference: 45_700, exchange: 'HOSE', settlement, bands: null }))).toEqual(['stop_before_sell']);
  });
});

describe('NV2 habit statistics (BR-M16-07)', () => {
  const plan = (stop, target, stopTouched, targetReached) => ({ stop, target, stopTouched, targetReached, band: { t2: { low: 95, high: 105 }, t5: { low: 90, high: 110 } } });

  it('needs ten plans with a band snapshot and counts each habit', () => {
    const few = habitStats([plan(97, 108, true, false), { stop: 1, target: 2 }]);
    expect(few).toMatchObject({ total: 1, enough: false });
    const list = [...Array(6)].map((_, i) => plan(97, 108, i < 4, false)).concat([...Array(4)].map((_, i) => plan(92, 115, i < 1, i < 1)));
    const stats = habitStats(list);
    expect(stats).toMatchObject({ total: 10, enough: true, stopInsideT2: { count: 6, hits: 4 }, stopOutsideT2: { count: 4, hits: 1 }, targetOutsideT5: { count: 4, hits: 1 }, targetInsideT5: { count: 6, hits: 0 } });
  });
});
