import { describe, it, expect } from 'vitest';
import { createChatRepository } from './repository.js';

// Staff chat log (spec 2026-11-30 §10.2): approved metadata only, never the content field.
const KEYS = ['request_id', 'created_at', 'user_role', 'intent', 'engine', 'status', 'filter_result', 'personal', 'latency_ms', 'planner_fallback', 'parts'].sort();

function fakePool(rows) {
  const sql = [];
  return { sql, query: async (text) => { sql.push(text); return { rows }; } };
}

describe('listLog returns approved metadata only', () => {
  const row = { request_id: 'req-1', created_at: new Date('2026-11-30T03:00:00Z'), user_role: 'investor', intent: 'forecast', engine: 'rules-v1',
    status: 'complete', filter_result: 'pass', personal: false, latency_ms: 42,
    parts: [{ intent: 'forecast', status: 'served', reason_code: null }] };

  it('never selects content or the user e-mail', async () => {
    const pool = fakePool([row]);
    await createChatRepository(pool).listLog({ limit: 10, status: '' });
    expect(pool.sql[0]).not.toMatch(/\bcontent\b/);
    expect(pool.sql[0]).not.toMatch(/\bemail\b/);
    expect(pool.sql[0]).toMatch(/role\s*=\s*'assistant'/);
  });
  it('returns exactly the approved keys', async () => {
    const { items } = await createChatRepository(fakePool([{ ...row, content: 'leak', email: 'a@b.vn', session_id: 's' }])).listLog({ limit: 10, status: '' });
    expect(Object.keys(items[0]).sort()).toEqual(KEYS);
    expect(items[0].parts).toEqual([{ intent: 'forecast', status: 'served', reason_code: null }]);
  });
});
