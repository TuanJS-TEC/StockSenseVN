import { describe, expect, it } from 'vitest';
import { createPostgresMarketRepository } from './repository.js';

const batch = { id: 7, data_date: '2026-11-25', model_version: 'rangecast-v1', batch_completed_at: new Date(0), state: 'experimental', source_status: 'ai_core' };

// every SQL text that picks "the newest batch", from every repository method that does it
async function newestBatchQueries(options) {
  const seen = [];
  const pool = { query: async (sql) => { seen.push(sql); return { rows: /FROM market_batches b /.test(sql) && /^SELECT id/.test(sql) ? [batch] : [] }; } };
  const repo = createPostgresMarketRepository(pool, options);
  for (const call of [() => repo.status(), () => repo.summary(), () => repo.symbols(), () => repo.board(),
    () => repo.screener?.({}), () => repo.symbol('FPT'), () => repo.industries?.()]) {
    try { await call(); } catch { /* empty fake rows: only the SQL matters here */ }
  }
  return seen.filter((sql) => sql.includes('FROM market_batches'));
}

describe('served forecast version', () => {
  it('without a setting picks the newest batch of any version, as before', async () => {
    const queries = await newestBatchQueries({ modelVersion: null });
    expect(queries.length).toBeGreaterThan(2);
    for (const sql of queries) {
      expect(sql).toMatch(/FROM market_batches b\s+(WHERE EXISTS|ORDER BY has_ranges)/);
      expect(sql).not.toMatch(/model_version = '/);
    }
  });
  it('with a setting every such query only sees batches of that version', async () => {
    const queries = await newestBatchQueries({ modelVersion: 'rangecast-v1' });
    expect(queries.length).toBeGreaterThan(2);
    for (const sql of queries) expect(sql).toMatch(/(WHERE|AND) model_version = 'rangecast-v1' ORDER BY (has_ranges DESC, |b\.)?data_date DESC/);
  });
  it('refuses to start on a value that is not a model version', () => {
    for (const bad of ["x' OR '1'='1", 'rangecast v1', 'Rangecast-v1;']) {
      expect(() => createPostgresMarketRepository({}, { modelVersion: bad })).toThrow(/FORECAST_MODEL_VERSION/);
    }
  });
});
