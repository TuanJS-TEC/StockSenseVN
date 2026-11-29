import { describe, expect, it } from 'vitest';
import { addTradingSessions, confirmedThroughFrom, dayStatus, forecastTarget, intersectRanges, mergeRanges } from './calendar.js';

const Y2026 = [{ from: '2026-01-01', to: '2026-12-31' }];
const cal = (over = {}) => ({ days: ['2026-11-24', '2027-01-01'], inferred: [], names: {}, ranges: Y2026, confirmedThrough: '2026-12-31', version: 'v1', exceptions: {}, ...over });

describe('ranges', () => {
  it('merges adjacent and overlapping ranges, keeps gaps', () => {
    expect(mergeRanges([{ from: '2027-01-01', to: '2027-01-31' }, ...Y2026, { from: '2027-03-01', to: '2027-03-31' }]))
      .toEqual([{ from: '2026-01-01', to: '2027-01-31' }, { from: '2027-03-01', to: '2027-03-31' }]);
  });
  it('the common range is the intersection; one exchange alone gives nothing', () => {
    expect(intersectRanges(Y2026, [{ from: '2026-04-01', to: '2027-06-30' }])).toEqual([{ from: '2026-04-01', to: '2026-12-31' }]);
    expect(intersectRanges(Y2026, [])).toEqual([]);
  });
  it('confirmedThrough is the end of the range holding today, or null', () => {
    expect(confirmedThroughFrom(Y2026, '2026-11-29')).toBe('2026-12-31');
    expect(confirmedThroughFrom(Y2026, '2027-01-04')).toBeNull();
  });
});

describe('dayStatus', () => {
  it('weekend and listed holidays are closed, even outside the range', () => {
    expect(dayStatus('2026-11-28', cal())).toBe('closed');
    expect(dayStatus('2026-11-24', cal())).toBe('closed');
    expect(dayStatus('2027-01-01', cal())).toBe('closed');
  });
  it('a weekday is a session only when that day is inside a range', () => {
    expect(dayStatus('2026-11-25', cal())).toBe('scheduled_session');
    expect(dayStatus('2027-01-04', cal())).toBe('unknown');
    expect(dayStatus('2026-03-31', cal({ ranges: [{ from: '2026-04-01', to: '2026-12-31' }] }))).toBe('unknown');
  });
  it('a weekday without a VN-Index session and without a notice is unknown', () => {
    expect(dayStatus('2026-11-25', cal({ inferred: ['2026-11-25'] }))).toBe('unknown');
  });
});

describe('addTradingSessions', () => {
  it('skips 24/11/2026', () => expect(addTradingSessions('2026-11-23', 2, cal())).toEqual({ status: 'ok', date: '2026-11-26' }));
  it('stops at the first unknown day, across the new year', () =>
    expect(addTradingSessions('2026-12-30', 5, cal())).toEqual({ status: 'calendar_incomplete', firstUnknownDate: '2027-01-04' }));
  it('stops before the lower bound even if the end is covered', () =>
    expect(addTradingSessions('2026-03-30', 3, cal({ ranges: [{ from: '2026-04-01', to: '2026-12-31' }] })))
      .toEqual({ status: 'calendar_incomplete', firstUnknownDate: '2026-03-31' }));
});

describe('forecastTarget', () => {
  const halt = [{ from: '2026-12-24', to: '2026-12-25', reason: 'Tạm ngừng trước khi chuyển sang HOSE' }];
  it('is confirmed for a symbol without exceptions', () =>
    expect(forecastTarget({ dataDate: '2026-12-22', sessions: 5, calendar: cal() }))
      .toEqual({ date: '2026-12-29', status: 'confirmed', firstUnknownDate: null, calendarVersion: 'v1' }));
  it('is symbol_exception when a halt falls inside the horizon', () =>
    expect(forecastTarget({ dataDate: '2026-12-22', sessions: 5, calendar: cal(), exceptions: halt }))
      .toMatchObject({ date: null, status: 'symbol_exception' }));
  it('is calendar_incomplete past the range', () =>
    expect(forecastTarget({ dataDate: '2026-12-30', sessions: 5, calendar: cal() }))
      .toMatchObject({ date: null, status: 'calendar_incomplete', firstUnknownDate: '2027-01-04' }));
});
