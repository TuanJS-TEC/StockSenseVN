import { describe, expect, it } from 'vitest';
import { forecastOf, historyItem } from './repository.js';

const row = { t5_level: 'high', t5_low: '-0.038000', t5_high: '0.036000', t5_coverage: '0.800', t5_has_news: true,
  t5_sentiment: -0.31, t5_flags: ['sanction'], t5_date: '2026-11-12', t5_stale: false, t5_base_close: '46950.00', t5_batch: '12', t5_model: 'rangecast-v1', t2_level: null };

describe('forecastOf (price range, migration 025)', () => {
  it('maps a forecast_ranges row to level, range and news context', () => {
    expect(forecastOf(row, 't5')).toEqual({
      riskLevel: 'high', range: { lowPct: -0.038, highPct: 0.036, coverage: 0.8, levelPcts: null }, sigmaPct: null,
      news: { status: 'ok', hasNews: true, sentiment24h: -0.31, riskFlags: ['sanction'] },
      dataDate: '2026-11-12', baseClose: 46950, stale: false, batchId: 12, modelVersion: 'rangecast-v1', label: null, probabilities: null, confidence: null,
    });
  });
  it('is null when the symbol has no range for that horizon', () => {
    expect(forecastOf(row, 't2')).toBeNull();
    expect(forecastOf({}, 't5')).toBeNull();
  });
  it('keeps a missing sentiment null and a missing flag list empty', () => {
    const f = forecastOf({ ...row, t5_sentiment: null, t5_flags: null, t5_has_news: false, t5_stale: true }, 't5');
    expect(f.news).toEqual({ status: 'ok', hasNews: false, sentiment24h: null, riskFlags: [] });
    expect(f.stale).toBe(true);
  });
  it('passes the 20/50/80% levels (AI_Core R16) when there are three, ascending, inside the band', () => {
    expect(forecastOf({ ...row, t5_levels: [-0.02, -0.002, 0.018] }, 't5').range.levelPcts).toEqual([-0.02, -0.002, 0.018]);
  });
  it('drops levels that are not three ascending numbers inside the band', () => {
    for (const bad of [[-0.02, 0.018], [0.01, -0.01, 0.02], [-0.05, 0, 0.01], [-0.01, null, 0.01], 'x']) {
      expect(forecastOf({ ...row, t5_levels: bad }, 't5').range.levelPcts).toBeNull();
    }
  });
  it('passes the sigma percentile (migration 035) as a number', () => {
    expect(forecastOf({ ...row, t5_sigma_pct: '12.5' }, 't5').sigmaPct).toBe(12.5);
    expect(forecastOf(row, 't5').sigmaPct).toBeNull();
  });
  it('leaves baseClose null while the forecast session has no stored close', () => {
    expect(forecastOf({ ...row, t5_base_close: null }, 't5').baseClose).toBeNull();
  });
});

describe('historyItem (forecast history in the symbol pop-up)', () => {
  const row = { data_date: '2026-11-28', horizon: 't2', low_pct: '-0.050000', high_pct: '0.040000', base_close: '20000', due_date: '2026-12-02', due_close: '20500' };
  it('prices the band on its own session close and marks a close inside it a hit', () => {
    expect(historyItem(row)).toEqual({ dataDate: '2026-11-28', horizon: 't2', lowPct: -0.05, highPct: 0.04, baseClose: 20000,
      low: 19000, high: 20800, dueDate: '2026-12-02', dueClose: 20500, status: 'hit' });
  });
  it('counts the band edges as inside', () => {
    expect(historyItem({ ...row, due_close: '20800' }).status).toBe('hit');
    expect(historyItem({ ...row, due_close: '19000' }).status).toBe('hit');
  });
  it('marks a close outside the band a miss', () => {
    expect(historyItem({ ...row, due_close: '20900' }).status).toBe('miss');
    expect(historyItem({ ...row, due_close: '18900' }).status).toBe('miss');
  });
  it('is pending until the target session has a close', () => {
    expect(historyItem({ ...row, due_date: null, due_close: null })).toMatchObject({ status: 'pending', dueDate: null, dueClose: null });
  });
  it('cannot be scored without the close of its own session', () => {
    expect(historyItem({ ...row, base_close: null })).toMatchObject({ status: 'no_base', low: null, high: null });
  });
});
