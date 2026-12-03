import { describe, expect, it } from 'vitest';
import { createPostgresMarketRepository, forecastOf } from './repository.js';

const symbolRow = { symbol: 'KDH', name: 'x', exchange: 'HOSE', industry: null, analysis_enabled: false, indices: [], close_price: 1, price_date: '2026-11-26', price_source: 'ssi', change_percent: 0 };
async function detail(flagRow) {
  const pool = { query: async (sql) => ({ rows: sql.includes('recent_news') ? [flagRow] : [symbolRow] }) };
  return createPostgresMarketRepository(pool, { modelVersion: null }).symbol('KDH');
}

describe('news flags of a symbol', () => {
  it('does not report missing news for a symbol whose news is not followed', async () => {
    const got = await detail({ latest_session: null, recent_news: 0, news_tracked: false });
    expect(got.dataFlags).toMatchObject({ newsTracked: false, missingNews: false });
    expect(got.dataStatus).not.toBe('missing_news');
  });
  it('reports missing news for a followed symbol without recent articles', async () => {
    const got = await detail({ latest_session: null, recent_news: 0, news_tracked: true });
    expect(got.dataFlags).toMatchObject({ newsTracked: true, missingNews: true });
  });
  it('treats a symbol AI_Core has not reported yet as before', async () => {
    const got = await detail({ latest_session: null, recent_news: 0, news_tracked: null });
    expect(got.dataFlags).toMatchObject({ newsTracked: true, missingNews: true });
  });
  it('carries the news pulse for a tracked symbol and null for an untracked one', async () => {
    const tracked = await detail({ latest_session: null, recent_news: 4, news_tracked: true, count_24h: 3, count_30d: 0, sentiment_24h: null, sentiment_30d: null });
    expect(tracked.newsPulse).toMatchObject({ count24h: 3, spike: true });
    const untracked = await detail({ latest_session: null, recent_news: 0, news_tracked: false, count_24h: 3, count_30d: 0 });
    expect(untracked.newsPulse).toBeNull();
  });
});

describe('news status of a forecast', () => {
  const row = { t5_level: 'low', t5_low: '-0.01', t5_high: '0.01', t5_coverage: '0.8', t5_has_news: false, t5_date: '2026-11-26' };
  it('passes the stored status through', () => {
    expect(forecastOf({ ...row, t5_news_status: 'unsupported' }, 't5').news.status).toBe('unsupported');
  });
  it('reads rows stored before migration 027 as summarised (all of them had a snapshot)', () => {
    expect(forecastOf({ ...row, t5_news_status: null }, 't5').news.status).toBe('ok');
  });
});
