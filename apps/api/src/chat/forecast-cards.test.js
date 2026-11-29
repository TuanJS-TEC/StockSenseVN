import { describe, it, expect } from 'vitest';
import { forecastTarget } from '@stocksense/core/calendar';
import { BAND_NOTE, buildCard, buildCards, compareCards, renderCard, cardCitation } from './forecast-cards.js';

// The served target is computed by the market repository (applyForecastState); tests attach it the same way.
const CAL = { days: ['2026-11-24', '2027-01-01'], ranges: [{ from: '2026-01-01', to: '2026-12-31' }], version: 'test' };
const SESSIONS = { t2: 2, t5: 5 };
const withTargets = (detail, calendar = CAL) => detail && ({ ...detail, forecasts: detail.forecasts && Object.fromEntries(Object.entries(detail.forecasts)
  .map(([h, f]) => [h, f && { ...f, target: forecastTarget({ dataDate: f.dataDate, sessions: SESSIONS[h], calendar }) }])) });
const band = (lowPct, highPct, extra = {}) => ({ riskLevel: 'high', range: { lowPct, highPct, coverage: 0.8 },
  dataDate: '2026-11-27', baseClose: 44600, stale: false, batchId: 205, modelVersion: 'rangecast-v2', ...extra });
const FPT = { symbol: 'FPT', analysisEnabled: true, forecasts: { t2: band(-0.046293, 0.042878), t5: band(-0.075127, 0.065002) } };
const card = (horizon, detail = FPT, calendar = CAL) => buildCard({ symbol: 'FPT', horizon, detail: withTargets(detail, calendar) });

describe('forecast card', () => {
  it('shows every field from that band', () => {
    const c = card('t2');
    expect(c).toMatchObject({ status: 'ok', dataDate: '2026-11-27', dueDate: '2026-12-01', baseClose: 44600, widthPp: 8.9, batchId: 205, modelVersion: 'rangecast-v2' });
    const text = renderCard(c);
    for (const part of ['FPT T+2: Biến động cao', 'so với lịch sử của chính mã này', '−4,6% đến +4,3%', '8,9 điểm %',
      '42.535', '46.512', '44.600', '27/11/2026', '1/12/2026']) expect(text).toContain(part);
    expect(text).not.toContain('\n\n');
    expect(cardCitation(c)).toMatchObject({ type: 'forecast', ref: 'forecast:205/FPT/t2', date: '2026-11-27', path: '/symbols/FPT' });
  });
  it('keeps an older band with its own metadata', () => {
    const old = { ...FPT, forecasts: { t2: FPT.forecasts.t2, t5: band(-0.07, 0.06, { dataDate: '2026-11-26', batchId: 153, baseClose: 44500, stale: true }) } };
    const c = card('t5', old);
    expect(c).toMatchObject({ status: 'stale', dataDate: '2026-11-26', batchId: 153, baseClose: 44500 });
    expect(renderCard(c)).toContain('dự báo cũ ngày 26/11/2026');
    expect(renderCard(c)).not.toContain('27/11/2026');
    expect(cardCitation(c).ref).toBe('forecast:153/FPT/t5');
  });
  it('reports a missing horizon without borrowing the other one', () => {
    const c = card('t5', { ...FPT, forecasts: { t2: FPT.forecasts.t2, t5: null } });
    expect(c).toMatchObject({ status: 'missing', widthPp: null });
    expect(renderCard(c)).toBe('FPT T+5: chưa có dự báo.');
    expect(cardCitation(c)).toBeNull();
  });
  it('treats an unknown detail as missing and a display-only symbol as not modelled', () => {
    expect(card('t2', null).status).toBe('missing');
    const c = card('t2', { symbol: 'FPT', analysisEnabled: false, forecasts: null });
    expect(c.status).toBe('not_modelled');
    expect(renderCard(c)).toContain('chưa hỗ trợ phân tích sâu mã này');
  });
  it('shows percentages only when the base close is missing', () => {
    const c = card('t2', { ...FPT, forecasts: { t2: band(-0.046293, 0.042878, { baseClose: null }) } });
    expect(c.prices).toBeNull();
    expect(renderCard(c)).toContain('−4,6% đến +4,3%');
    expect(renderCard(c)).not.toContain('44.600');
  });
  it('does not guess the due date past the confirmed calendar', () => {
    const c = card('t5', { ...FPT, forecasts: { t5: band(-0.07, 0.06, { dataDate: '2026-12-29' }) } });
    expect(c.dueDate).toBeNull();
    expect(renderCard(c)).toContain('chưa xác nhận lịch từ 4/1/2027');
    expect(card('t2', FPT, { days: [], ranges: [], version: 'none' }).dueDate).toBeNull();
  });
  it('uses the served target: 24/11 skipped, a halted symbol has no due date', () => {
    const c = card('t2', { ...FPT, forecasts: { t2: band(-0.04, 0.04, { dataDate: '2026-11-23' }) } });
    expect(c.dueDate).toBe('2026-11-26');
    expect(renderCard(c)).toContain('đáo hạn 26/11/2026');
    const halted = buildCard({ symbol: 'FPT', horizon: 't5', detail: { ...FPT, forecasts: { t5: { ...band(-0.07, 0.06), target: { date: null, status: 'symbol_exception', firstUnknownDate: null, calendarVersion: 'test' } } } } });
    expect(halted.dueDate).toBeNull();
    expect(renderCard(halted)).toContain('mã tạm ngừng giao dịch trong kỳ');
  });
  it('fixes the 80% sentence', () => {
    expect(BAND_NOTE).toBe('Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.');
  });
});

const HPG = { symbol: 'HPG', analysisEnabled: true, forecasts: {
  t2: band(-0.030903, 0.028195, { baseClose: 24000 }), t5: band(-0.050828, 0.042962, { baseClose: 24000, riskLevel: 'low' }) } };
const pair = (a = FPT, b = HPG, horizon = 't2') => compareCards(buildCard({ symbol: 'FPT', horizon, detail: withTargets(a) }),
  buildCard({ symbol: 'HPG', horizon, detail: withTargets(b) }));
const withT2 = (detail, extra) => ({ ...detail, forecasts: { ...detail.forecasts, t2: { ...detail.forecasts.t2, ...extra } } });

describe('compare and combine', () => {
  it('compares band width only, whatever the levels say', () => {
    const out = pair(FPT, HPG, 't5');
    expect(out.comparable).toBe(true);
    expect(out.text).toContain('dải của FPT rộng hơn dải của HPG (14,0 so với 9,4 điểm %)');
    expect(out.text).not.toMatch(/biến động (cao|thấp|bình thường)/i);
    const swapped = compareCards(buildCard({ symbol: 'HPG', horizon: 't2', detail: withTargets(HPG) }),
      buildCard({ symbol: 'FPT', horizon: 't2', detail: withTargets(FPT) }));
    expect(swapped.text).toContain('dải của FPT rộng hơn dải của HPG (8,9 so với 5,9 điểm %)');
  });
  it('calls widths equal at 0.1 point rounding', () => {
    const near = withT2(HPG, { range: { lowPct: -0.0463, highPct: 0.0429, coverage: 0.8 } });
    expect(pair(FPT, near).text).toContain('rộng bằng nhau ở mức làm tròn 0,1 điểm %');
  });
  it.each([
    ['missing', { ...HPG, forecasts: { t2: null, t5: HPG.forecasts.t5 } }, 'HPG chưa có dải'],
    ['stale', withT2(HPG, { stale: true }), 'dự báo cũ'],
    ['another date', withT2(HPG, { dataDate: '2026-11-26' }), 'khác ngày dữ liệu'],
    ['another model', withT2(HPG, { modelVersion: 'rangecast-v1' }), 'khác phiên bản mô hình'],
  ])('refuses to compare when %s', (_name, other, reason) => {
    const out = pair(FPT, other);
    expect(out.comparable).toBe(false);
    expect(out.text).toContain('Không so được T+2 giữa FPT và HPG');
    expect(out.text).toContain(reason);
    expect(out.text).not.toContain('rộng hơn');
  });
  it('never compares across horizons', () => {
    const out = compareCards(card('t2'), card('t5'));
    expect(out.comparable).toBe(false);
    expect(out.text).toContain('khác kỳ hạn');
  });
  it('returns one card per symbol and horizon, missing ones included, no duplicates', () => {
    const details = new Map([['FPT', FPT], ['HPG', { ...HPG, forecasts: { t2: HPG.forecasts.t2, t5: null } }]]);
    const cards = buildCards({ symbols: ['FPT', 'HPG', 'FPT'], horizons: ['t5', 't2'], details });
    expect(cards.map((c) => `${c.symbol}:${c.horizon}:${c.status}`)).toEqual(['FPT:t2:ok', 'FPT:t5:ok', 'HPG:t2:ok', 'HPG:t5:missing']);
  });
});
