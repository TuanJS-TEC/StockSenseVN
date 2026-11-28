import { describe, it, expect } from 'vitest';
import { BAND_NOTE, buildCard, renderCard, cardCitation } from './forecast-cards.js';

const HOLIDAYS = ['2026-11-24'];
const band = (lowPct, highPct, extra = {}) => ({ riskLevel: 'high', range: { lowPct, highPct, coverage: 0.8 },
  dataDate: '2026-11-27', baseClose: 44600, stale: false, batchId: 205, modelVersion: 'rangecast-v2', ...extra });
const FPT = { symbol: 'FPT', analysisEnabled: true, forecasts: { t2: band(-0.046293, 0.042878), t5: band(-0.075127, 0.065002) } };
const card = (horizon, detail = FPT, holidays = HOLIDAYS) => buildCard({ symbol: 'FPT', horizon, detail, holidays });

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
  it('does not guess the due date when the calendar lacks that year', () => {
    const c = card('t5', { ...FPT, forecasts: { t5: band(-0.07, 0.06, { dataDate: '2026-12-29' }) } });
    expect(c.dueDate).toBeNull();
    expect(renderCard(c)).toContain('chưa xác định được phiên đáo hạn');
    expect(card('t2', FPT, []).dueDate).toBeNull();
  });
  it('fixes the 80% sentence', () => {
    expect(BAND_NOTE).toBe('Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.');
  });
});
