// Consumer contract tests on the shared, versioned fixtures (contracts/forecast-ranges/v1). AI_Core runs the producer side
// on byte-identical copies (its tests/contracts/forecast_ranges_v1, same SHA256SUMS).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { FORECAST_SCHEMA_VERSION, checkForecastRow } from './forecast-contract.js';
import { forecastOf } from './repository.js';
import { buildCard, renderCard } from '../chat/forecast-cards.js';
import { LEVELS_CAPTION, RANGE_CAPTION, volatilityRegime } from '@stocksense/core/labels';

const dir = new URL('../../../../contracts/forecast-ranges/v1/', import.meta.url);
const fixture = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, dir), 'utf8'));
// One web/chat row as the market query returns it, from a contract row.
const asQueryRow = (r, h = r.horizon) => ({ symbol: r.symbol, [`${h}_level`]: r.risk_level, [`${h}_low`]: r.low_pct, [`${h}_high`]: r.high_pct, [`${h}_coverage`]: r.coverage,
  [`${h}_levels`]: r.level_pcts, [`${h}_sigma_pct`]: r.sigma_pct, [`${h}_news_status`]: r.news_status, [`${h}_has_news`]: r.has_news, [`${h}_sentiment`]: r.sentiment_24h,
  [`${h}_flags`]: r.risk_flags, [`${h}_date`]: '2026-11-28', [`${h}_base_close`]: 100_000, [`${h}_stale`]: false, [`${h}_batch`]: 1, [`${h}_model`]: 'any-model' });

describe(`forecast contract ${FORECAST_SCHEMA_VERSION}: consumer`, () => {
  it('fixtures are the ones recorded in SHA256SUMS (same bytes as the AI_Core copy)', () => {
    const sums = readFileSync(new URL('SHA256SUMS', dir), 'utf8').trim().split('\n').map((l) => l.split(/\s+/));
    for (const [hash, file] of sums) expect(createHash('sha256').update(readFileSync(new URL(file, dir))).digest('hex'), file).toBe(hash);
    expect(sums.map(([, f]) => f).sort()).toEqual(['schema.json', ...readdirSync(new URL('fixtures/', dir)).map((f) => `fixtures/${f}`)].sort());
  });
  for (const name of ['current', 'compatible-new-model', 'missing-required', 'wrong-unit']) {
    it(`${name}: valid/dropped as the fixture says, and web/chat mapping agrees`, () => {
      const f = fixture(name);
      expect(f.schemaVersion).toBe(FORECAST_SCHEMA_VERSION);
      f.rows.forEach((row, i) => {
        const checked = checkForecastRow(row);
        expect(checked.ok, `${name} row ${i}: ${checked.issues}`).toBe(f.expect.valid[i]);
        if (f.expect.dropped) expect(checked.dropped).toEqual(f.expect.dropped[i]);
        const mapped = forecastOf(asQueryRow(row), row.horizon ?? 't2');
        expect(Boolean(mapped)).toBe(f.expect.valid[i]);
      });
    });
  }
  it('a newer model version keeps the shown meaning: same card text apart from the model name', () => {
    const now = fixture('current').rows[0];
    const next = fixture('compatible-new-model').rows[0];
    const card = (r) => renderCard(buildCard({ symbol: r.symbol, horizon: 't2', detail: { forecasts: { t2: { ...forecastOf(asQueryRow(r), 't2'), target: { date: '2026-12-02', status: 'confirmed' } } } } }));
    expect(card(next).replace(/mô hình .*/, '')).toBe(card(now).replace(/mô hình .*/, ''));
  });
  it('semantics locked: 80% band = nominal Q10–Q90; Q20–Q80 is not that band; sigma_pct is a percentile', () => {
    expect(RANGE_CAPTION).toMatch(/mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm/);
    expect(LEVELS_CAPTION).toMatch(/Mức 20% \/ 50% \/ 80%: về lâu dài.*bằng hoặc thấp hơn mức tương ứng/);
    expect(LEVELS_CAPTION).toMatch(/không phải giá mục tiêu/);
    const schema = JSON.parse(readFileSync(new URL('schema.json', dir), 'utf8'));
    expect(schema.row.optional.level_pcts.meaning).toMatch(/NOT the 80% band/);
    expect(schema.row.optional.sigma_pct.meaning).toMatch(/NOT sigma in percent/);
    expect(schema.row.optional.has_news.meaning).toMatch(/72 h/);
    expect(volatilityRegime(10)?.key).toBe('squeeze'); // percentile cut, not a sigma level
    expect(checkForecastRow({ ...fixture('current').rows[0], sigma_pct: 140 }).dropped).toEqual(['sigma_pct']);
  });
});
