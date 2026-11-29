import { describe, it, expect } from 'vitest';
import { applyForecastState, bandCutoff, bandSnapshot, forecastState, planContext, priceBands } from './session-band.js';

const HOLIDAYS = ['2026-09-01', '2026-09-02', '2027-01-01'];
const calendar = { days: HOLIDAYS, names: { '2027-01-01': 'Tết Dương lịch' }, inferred: [], ranges: [{ from: '2026-01-01', to: '2026-12-31' }],
  confirmedThrough: '2026-12-31', version: 'test', exceptions: {} };
// 2026-11-19 13:45 Vietnam time (Thursday).
const NOW = Date.parse('2026-11-19T13:45:00+07:00');

const forecast = (h, extra = {}) => ({ riskLevel: 'normal', range: { lowPct: h === 't2' ? -0.0281 : -0.0437, highPct: h === 't2' ? 0.0303 : 0.0472, coverage: 0.8 },
  news: { hasNews: true, sentiment24h: 0.2, riskFlags: [] }, dataDate: '2026-11-18', baseClose: 45_700, stale: false, batchId: 7, modelVersion: 'rangecast-v1', ...extra });
const symbol = (extra = {}) => ({ symbol: 'FPT', exchange: 'HOSE', analysisEnabled: true, closePrice: 45_700, forecasts: { t2: forecast('t2'), t5: forecast('t5') }, ...extra });

describe('forecast state of a symbol (plan.md §4.3)', () => {
  const cutoff = bandCutoff(NOW, HOLIDAYS);

  it('uses the previous session as cutoff during the day', () => {
    expect(cutoff).toBe('2026-11-18');
    expect(bandCutoff(Date.parse('2026-11-19T17:30:00+07:00'), HOLIDAYS)).toBe('2026-11-19');
  });

  it('tells the five states apart', () => {
    expect(forecastState({ analysisEnabled: false, forecasts: null, hasRangeBatch: true, cutoff }).status).toBe('not_modelled');
    expect(forecastState({ analysisEnabled: true, forecasts: null, hasRangeBatch: false, cutoff }).status).toBe('no_model_data');
    expect(forecastState({ analysisEnabled: true, forecasts: null, hasRangeBatch: true, cutoff }).status).toBe('missing_symbol');
    expect(forecastState({ analysisEnabled: true, forecasts: { t2: forecast('t2', { baseClose: null }), t5: null }, hasRangeBatch: true, cutoff }))
      .toEqual({ status: 'missing_symbol', reason: 'Chưa có giá đóng cửa ngày 18/11 để quy dải ra giá.' });
    expect(forecastState({ analysisEnabled: true, forecasts: { t2: forecast('t2'), t5: forecast('t5') }, hasRangeBatch: true, cutoff }).status).toBe('ok');
  });

  it('marks a band older than the last closed session as stale, even when it is the newest batch', () => {
    const item = applyForecastState(symbol({ forecasts: { t2: forecast('t2', { dataDate: '2026-11-16' }), t5: forecast('t5', { dataDate: '2026-11-16' }) } }), { hasRangeBatch: true, cutoff });
    expect(item.forecastStatus).toBe('stale');
    expect(item.forecasts.t2.stale).toBe(true);
    expect(item.forecastReason).toBe('Dải ngày 16/11 — chưa cập nhật.');
  });
});

describe('bands in VND on their target sessions (UC-32)', () => {
  it('converts the batch row and places T+2 / T+5 on sessions counted from the data date', () => {
    const item = applyForecastState(symbol(), { hasRangeBatch: true, cutoff: '2026-11-18', calendar });
    const bands = priceBands(item, { calendar, today: '2026-11-19' });
    expect(bands.t2).toMatchObject({ low: 44_400, high: 47_100, base: 45_700, due: '2026-11-20', dataDate: '2026-11-18', riskLevel: 'normal', batchId: 7, todayOffset: 1 });
    expect(bands.t5).toMatchObject({ due: '2026-11-25' });
  });

  it('restates the band on an ex-rights day from the live reference', () => {
    const item = applyForecastState(symbol(), { hasRangeBatch: true, cutoff: '2026-11-18' });
    const quote = { reference: 44_200, ceiling: 47_250, floor: 41_150 };
    const bands = priceBands(item, { quote, calendar, today: '2026-11-19' });
    expect(bands.t2.adjusted).toMatchObject({ from: 45_700, to: 44_200 });
    expect(bands.t2.base).toBe(44_200);
  });

  it('returns no band at all without model data (no fallback band)', () => {
    const item = applyForecastState(symbol({ forecasts: null }), { hasRangeBatch: false, cutoff: '2026-11-18' });
    expect(item.forecastStatus).toBe('no_model_data');
    expect(priceBands(item, { calendar, today: '2026-11-19' })).toBeNull();
  });
});

describe('settlement and plan context (UC-34, UC-35)', () => {
  const plan = { side: 'long', entry_price: 45_500, entry_price_max: 45_700, stop_price: 44_800, target_price: 48_750, expires_on: null };

  it('builds the calendar and the statements with a band', () => {
    const item = applyForecastState(symbol(), { hasRangeBatch: true, cutoff: '2026-11-18' });
    const context = planContext({ item, calendar, now: NOW, plan });
    expect(context.settlement).toMatchObject({ trade: '2026-11-19', sell: '2026-11-23' });
    expect(context.relations).toEqual({ t2: 1, t5: -2 });
    expect(context.offsets).toEqual({ trade: 1, sell: 3, today: 1 });
    expect(context.statements.map((s) => s.code)).toEqual(['stop_in_t2', 'target_out_t5', 'stop_before_sell']);
    const snapshot = bandSnapshot(context, plan);
    expect(snapshot).toMatchObject({ batchId: 7, modelVersion: 'rangecast-v1', dataDate: '2026-11-18', stale: false });
    expect(snapshot.band.t2).toMatchObject({ low: 44_400, high: 47_100 });
    expect(snapshot.band.settlement).toEqual({ trade: '2026-11-19', sell: '2026-11-23' });
  });

  it('keeps the calendar, the limit and R:R-side statements when the model has not run yet', () => {
    const item = applyForecastState(symbol({ forecasts: null }), { hasRangeBatch: false, cutoff: '2026-11-18' });
    const context = planContext({ item, calendar, now: NOW, plan });
    expect(context.forecastStatus).toBe('no_model_data');
    expect(context.bands).toBeNull();
    expect(context.settlement.sell).toBe('2026-11-23');
    expect(context.limit.sessions).toBe(3);
    expect(context.statements.map((s) => s.code)).toEqual(['stop_before_sell']);
  });

  it('moves the trade to the next session after 14:45 and flags the year-end holiday', () => {
    const item = applyForecastState(symbol({ analysisEnabled: false, forecasts: null }), { hasRangeBatch: true, cutoff: '2026-11-18' });
    const context = planContext({ item, calendar, now: Date.parse('2026-12-30T14:50:00+07:00') });
    expect(context.forecastStatus).toBe('not_modelled');
    expect(context.settlement).toMatchObject({ trade: '2026-12-31', sell: '2027-01-05' });
    expect(context.longBreaks).toEqual([{ from: '2027-01-01', to: '2027-01-03', days: 3, names: ['Tết Dương lịch'] }]);
    expect(context.settlementStatus).toBe('calendar_incomplete');
    expect(context.calendarComplete).toBe(false);
    expect(context.calendarConfirmedThrough).toBe('2026-12-31');
    expect(context.calendarVersion).toBe('test');
  });

  it('counts the settlement over 24/11/2026 on the confirmed calendar', () => {
    const withCultureDay = { ...calendar, days: [...HOLIDAYS, '2026-11-24'] };
    const item = applyForecastState(symbol({ analysisEnabled: false, forecasts: null }), { hasRangeBatch: true, cutoff: '2026-11-20' });
    const context = planContext({ item, calendar: withCultureDay, now: Date.parse('2026-11-23T10:00:00+07:00') });
    expect(context.settlement).toMatchObject({ trade: '2026-11-23', sell: '2026-11-26' });
    expect(context.settlementStatus).toBe('ok');
    expect(context.calendarComplete).toBe(true);
  });

  it('flags the bands of a halted symbol and its settlement', () => {
    const halted = { ...calendar, exceptions: { FPT: [{ from: '2026-11-20', to: '2026-11-20', reason: 'Tạm ngừng giao dịch' }] } };
    const item = applyForecastState(symbol(), { hasRangeBatch: true, cutoff: '2026-11-18', calendar: halted });
    const context = planContext({ item, calendar: halted, now: NOW });
    expect(context.bands.t5.targetStatus).toBe('symbol_exception');
    expect(context.bands.t5.due).toBeNull();
    expect(context.bands.t5.placeAt).toBe('2026-11-25');
    expect(context.settlementStatus).toBe('symbol_exception');
    expect(context.calendarComplete).toBe(false);
  });
});

describe('an unconfirmed band target is never shown as a date (final review)', () => {
  const plan = { side: 'long', entry_price: 45_500, entry_price_max: 45_700, stop_price: 44_800, target_price: 48_750, expires_on: null };
  const uncovered = { ...calendar, ranges: [], confirmedThrough: null };
  it('keeps the chart position apart from the due date and says so in the statements and the snapshot', () => {
    const item = applyForecastState(symbol(), { hasRangeBatch: true, cutoff: '2026-11-18', calendar: uncovered });
    const context = planContext({ item, calendar: uncovered, now: NOW, plan });
    expect(context.bands.t2).toMatchObject({ due: null, placeAt: '2026-11-20', targetStatus: 'calendar_incomplete' });
    expect(context.relations).toEqual({ t2: 1, t5: -2 });
    const out = context.statements.find((st) => st.code === 'target_out_t5');
    expect(out.text).toContain('giá đóng cửa phiên T+5');
    expect(out.text).not.toMatch(/\d{2}\/\d{2} vượt/);
    expect(bandSnapshot(context, plan).band.t5).toMatchObject({ due: null, targetStatus: 'calendar_incomplete' });
  });
});
