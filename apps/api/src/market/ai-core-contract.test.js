// Reader half of the AI_Core data contract: forecast_ranges rows, as ai_core.fusion.stocksense.push_ranges writes them,
// -> the repository -> the JSON of a symbol. Runs the real migrations and SQL; the values match EXPECTED in AI_Core's
// tests/fusion/test_news_contract.py (see AI_Core docs/runtime.md). Needs a database it may create a schema in.
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPostgresMarketRepository } from './repository.js';

const url = process.env.STOCKSENSE_TEST_DATABASE_URL;
const SCHEMA = 'ai_core_contract';
const MODEL = 'rangecast-v2';
const migrations = new URL('../../../../db/migrations/', import.meta.url);

// symbol -> [news_status, has_news, sentiment_24h, risk_flags]; NULL status = stored before migration 027
const STORED = {
  FPT: ['ok', true, 0.1, ['prosecution', 'sanction']],
  VNM: ['ok', false, null, []],
  KDH: ['unsupported', false, null, []],
  HPG: ['unavailable', false, null, []],
  VIC: [null, true, 0.6, []],
};

describe.skipIf(!url)('AI_Core forecast_ranges -> symbol JSON', () => {
  let pool;
  let repository;

  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.query(`CREATE SCHEMA ${SCHEMA}`);
    await admin.query(`SET search_path TO ${SCHEMA}`);
    for (const name of (await readdir(migrations)).filter((n) => n.endsWith('.sql')).sort()) {
      await admin.query(await readFile(new URL(name, migrations), 'utf8'));
    }
    await admin.end();
    pool = new pg.Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    const { rows: [batch] } = await pool.query(`INSERT INTO market_batches (data_date, batch_completed_at, model_version, state, source_status)
      VALUES ('2026-11-12', now(), $1, 'experimental', 'ai_core') RETURNING id`, [MODEL]);
    for (const [symbol, news] of Object.entries(STORED)) {
      await pool.query(`INSERT INTO symbols (symbol, name, exchange, analysis_enabled) VALUES ($1, $2, 'HOSE', true)
        ON CONFLICT (symbol) DO UPDATE SET is_enabled = true, analysis_enabled = true`, [symbol, symbol]);
      await pool.query(`INSERT INTO daily_prices (symbol, trade_date, open, high, low, close, volume, source)
        VALUES ($1, '2026-11-12', 100, 100, 100, 100, 1, 'ssi') ON CONFLICT (symbol, trade_date) DO UPDATE SET close = 100`, [symbol]);
      for (const horizon of ['t2', 't5']) {
        await pool.query(`INSERT INTO forecast_ranges (batch_id, symbol, horizon, low_pct, high_pct, coverage, risk_level,
          news_status, has_news, sentiment_24h, risk_flags) VALUES ($1, $2, $3, -0.038, 0.036, 0.8, 'high', $4, $5, $6, $7)`,
          [batch.id, symbol, horizon, ...news]);
      }
    }
    repository = createPostgresMarketRepository(pool, { modelVersion: MODEL });
  });

  afterAll(async () => {
    if (!pool) return;
    await pool.query(`DROP SCHEMA ${SCHEMA} CASCADE`);
    await pool.end();
  });

  it.each(Object.entries(STORED))('serves the range and news of %s', async (symbol, [status, hasNews, sentiment, flags]) => {
    const { forecasts } = await repository.symbol(symbol);
    for (const horizon of ['t2', 't5']) {
      const got = forecasts[horizon];
      expect(got.range).toEqual({ lowPct: -0.038, highPct: 0.036, coverage: 0.8 });
      expect(got).toMatchObject({ riskLevel: 'high', modelVersion: MODEL, dataDate: '2026-11-12', label: null, probabilities: null });
      // sentiment_24h is a float4 column
      const { sentiment24h, ...news } = got.news;
      expect(news).toEqual({ status: status ?? 'ok', hasNews, riskFlags: flags });
      if (sentiment === null) expect(sentiment24h).toBeNull();
      else expect(sentiment24h).toBeCloseTo(sentiment, 6);
    }
  });
});
