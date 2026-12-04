// 2026-12-04 product requirement: the server persists no chat question or answer text (migration 038).
import { describe, it, expect } from 'vitest';
import { createChatRepository } from './repository.js';

function fakePool() {
  const queries = [];
  const client = { query: async (sql, params = []) => { queries.push({ sql, params }); return sql.includes('FOR UPDATE') ? { rows: [{ title: 'Cuộc trò chuyện mới' }], rowCount: 1 } : { rows: [{ id: 'm1' }], rowCount: 1 }; }, release() {} };
  return { queries, pool: { connect: async () => client, query: client.query } };
}

describe('chat repository stores metadata only', () => {
  it('writes one answer row with content NULL, no question row, no citations, and leaves the session title alone', async () => {
    const { pool, queries } = fakePool();
    const reply = { status: 'complete', engine: 'rule-based-1', intent: 'price', filterResult: 'pass', personal: false, plannerFallback: null,
      items: [{ intent: 'price', symbol: 'FPT', horizon: null, status: 'served', reasonCode: null, freshness: null, sources: ['price:FPT/2026-12-03'] }] };
    await createChatRepository(pool).recordAnswer('u1', 's1', reply, { requestId: 'r1', latencyMs: 12 });
    const inserts = queries.filter((q) => /INSERT INTO chat_messages/.test(q.sql));
    expect(inserts).toHaveLength(1);
    expect(inserts[0].sql).toMatch(/'assistant',NULL,\$3,'\[\]'::jsonb/);
    expect(queries.some((q) => /'user'/.test(q.sql))).toBe(false);
    const title = queries.find((q) => /UPDATE chat_sessions/.test(q.sql));
    expect(title.sql).not.toMatch(/title/);
    expect(queries.map((q) => q.sql).join()).toMatch(/COMMIT/);
  });
  it('reads back only rows that still hold content (written before migration 038)', async () => {
    const { pool, queries } = fakePool();
    const repo = createChatRepository(pool);
    await repo.listMessages('u1', 's1').catch(() => {});
    await repo.getAnswer('u1', 'm1').catch(() => {});
    const reads = queries.filter((x) => /FROM chat_messages/.test(x.sql));
    expect(reads).toHaveLength(2);
    for (const q of reads) expect(q.sql).toMatch(/content IS NOT NULL/);
  });
});
