import { describe, it, expect } from 'vitest';
import { purgeChat } from './chat-retention.js';

function fakePool(deletedPerBatch) {
  const log = [];
  let batches = [...deletedPerBatch];
  return { log, query: async (text, params) => {
    log.push({ text, params });
    if (/DELETE FROM chat_messages/.test(text)) return { rowCount: batches.shift() ?? 0 };
    if (/DELETE FROM chat_sessions/.test(text)) return { rowCount: 2 };
    if (/DELETE FROM chat_admissions/.test(text)) return { rowCount: 7 };
    return { rowCount: 0 };
  } };
}

describe('purgeChat: 90-day TTL from created_at, in batches', () => {
  it('deletes messages past the TTL until a batch comes back short', async () => {
    const pool = fakePool([3, 3, 1]);
    expect(await purgeChat(pool, { days: 90, batch: 3 })).toEqual({ messages: 7, sessions: 2, admissions: 7 });
    const messageDeletes = pool.log.filter((entry) => /DELETE FROM chat_messages/.test(entry.text));
    expect(messageDeletes).toHaveLength(3);
    expect(messageDeletes[0].text).toMatch(/created_at < now\(\) - make_interval\(days => \$1\)/);
    expect(messageDeletes[0].params).toEqual([90, 3]);
  });
  it('defaults to 90 days and also removes empty expired chats and old quota rows', async () => {
    const pool = fakePool([0]);
    await purgeChat(pool);
    expect(pool.log[0].params[0]).toBe(90);
    expect(pool.log.some((entry) => /DELETE FROM chat_sessions[\s\S]*NOT EXISTS/.test(entry.text))).toBe(true);
    expect(pool.log.some((entry) => /DELETE FROM chat_admissions WHERE accepted_at < now\(\) - interval '2 days'/.test(entry.text))).toBe(true);
  });
});
