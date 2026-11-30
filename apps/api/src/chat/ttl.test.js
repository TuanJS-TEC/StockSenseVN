import { describe, it, expect } from 'vitest';
import { createChatRepository, CHAT_TTL_DAYS } from './repository.js';
import { createChatQuota } from './quota.js';

// Spec 2026-11-30 §10.5: a message past 90 days from created_at is no longer shown or returned, even before the purge runs.
const TTL = new RegExp(`created_at > now\\(\\) - interval '${CHAT_TTL_DAYS} days'`);
function fakePool() {
  const sql = [];
  const query = async (text) => { sql.push(text); return { rows: [], rowCount: 1 }; };
  return { sql, query, connect: async () => ({ query, release() {} }) };
}

describe('chat reads hide messages past the TTL', () => {
  it('is 90 days', () => expect(CHAT_TTL_DAYS).toBe(90));
  it.each([
    ['listMessages', (repo) => repo.listMessages('u', 's')],
    ['listSessions', (repo) => repo.listSessions('u')],
    ['listLog', (repo) => repo.listLog({})],
    ['getAnswer', (repo) => repo.getAnswer('u', 'm')],
  ])('%s filters on created_at', async (name, run) => {
    const pool = fakePool();
    await run(createChatRepository(pool));
    expect(pool.sql.some((text) => TTL.test(text)), name).toBe(true);
  });
  it('a resend only replays an answer still inside the TTL', async () => {
    const sql = [];
    const query = async (text) => { sql.push(text); return { rows: [{ minute: 0, day: 0, id: 'a1' }] }; };
    await createChatQuota({ connect: async () => ({ query, release() {} }) }).admit({ userId: 'u', sessionId: 's', clientMessageId: 'c', payloadHash: 'x', now: 0 });
    const pool = { sql };
    expect(pool.sql.some((text) => TTL.test(text))).toBe(true);
  });
});
