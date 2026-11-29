import { describe, expect, it } from 'vitest';
import { buildCalendar } from './repository.js';
import { applyForecastState } from './session-band.js';

const holidayRows = [{ day: '2026-11-24', name: 'Ngày Văn hóa Việt Nam' }];
const year = (exchange) => ({ exchange, from: '2026-01-01', to: '2026-12-31' });
const halt = { symbol: 'SHS', from: '2026-12-24', to: '2026-12-25', reason: 'Tạm ngừng giao dịch trước khi chuyển sang HOSE' };
const build = (over = {}) => buildCalendar({ holidayRows, inferredRows: [], coverageRows: [year('HOSE'), year('HNX')], exceptionRows: [], today: '2026-11-29', ...over });

describe('buildCalendar', () => {
  it('confirms the range both exchanges cover', () => {
    const calendar = build();
    expect(calendar.ranges).toEqual([{ from: '2026-01-01', to: '2026-12-31' }]);
    expect(calendar.confirmedThrough).toBe('2026-12-31');
    expect(calendar.days).toEqual(['2026-11-24']);
    expect(calendar.names['2026-11-24']).toBe('Ngày Văn hóa Việt Nam');
  });
  it('confirms nothing when only one exchange has a range', () => {
    const calendar = build({ coverageRows: [year('HOSE')] });
    expect(calendar.ranges).toEqual([]);
    expect(calendar.confirmedThrough).toBeNull();
  });
  it('keeps weekdays without a VN-Index session apart from noticed closures', () => {
    const calendar = build({ inferredRows: [{ day: '2026-11-25', name: 'Không có phiên (theo dữ liệu VN-Index)' }] });
    expect(calendar.inferred).toEqual(['2026-11-25']);
    expect(calendar.days).not.toContain('2026-11-25');
  });
  it('groups symbol exceptions and changes the version with them', () => {
    const calendar = build({ exceptionRows: [halt] });
    expect(calendar.exceptions.SHS).toEqual([{ from: '2026-12-24', to: '2026-12-25', reason: halt.reason }]);
    expect(calendar.version).toMatch(/^[0-9a-f]{12}$/);
    expect(calendar.version).not.toBe(build().version);
  });
});

describe('applyForecastState attaches the served target', () => {
  const band = (dataDate) => ({ dataDate, baseClose: 10000, riskLevel: 'normal', range: { lowPct: -0.03, highPct: 0.03, coverage: 0.8 } });
  const item = (symbol, dataDate) => ({ symbol, analysisEnabled: true, forecasts: { t2: band(dataDate), t5: band(dataDate) } });

  it('skips 24/11 and flags a halted symbol', () => {
    const calendar = build({ exceptionRows: [halt] });
    const fpt = applyForecastState(item('FPT', '2026-11-23'), { hasRangeBatch: true, cutoff: '2026-11-23', calendar });
    expect(fpt.forecasts.t2.target).toEqual({ date: '2026-11-26', status: 'confirmed', firstUnknownDate: null, calendarVersion: calendar.version });
    const shs = applyForecastState(item('SHS', '2026-12-22'), { hasRangeBatch: true, cutoff: '2026-12-22', calendar });
    expect(shs.forecasts.t5.target.status).toBe('symbol_exception');
    expect(shs.forecasts.t5.target.date).toBeNull();
  });
  it('leaves forecasts untouched without a calendar', () => {
    const plain = applyForecastState(item('FPT', '2026-11-23'), { hasRangeBatch: true, cutoff: '2026-11-23' });
    expect(plain.forecasts.t2.target).toBeUndefined();
  });
});
