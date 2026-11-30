import { describe, it, expect } from 'vitest';
import { createChatQuota, vnDayStart, DAY_LIMIT, MINUTE_LIMIT } from './quota.js';

// A pool whose client answers each statement from a script keyed by a regex, recording what ran.
function fakePool(answers = []) {
  const log = [];
  const client = {
    query: async (text, params = []) => {
      log.push({ text, params });
      const hit = answers.find(([pattern]) => pattern.test(text));
      return hit ? hit[1](params) : { rows: [], rowCount: 0 };
    },
    release() {},
  };
  return { log, connect: async () => client, query: client.query };
}
const NOW = Date.parse('2026-11-30T03:00:59.000Z');
const base = { userId: 'u1', sessionId: 's1', clientMessageId: null, payloadHash: 'h1', now: NOW };
const counts = (minute, day) => [/count\(/, () => ({ rows: [{ minute, day }] })];

describe('vnDayStart: 00:00 in Vietnam (Review Focus 4)', () => {
  it('splits the day at 17:00 UTC', () => {
    expect(vnDayStart(Date.parse('2026-11-29T16:59:59Z')).toISOString()).toBe('2026-11-28T17:00:00.000Z');
    expect(vnDayStart(Date.parse('2026-11-29T17:00:00Z')).toISOString()).toBe('2026-11-29T17:00:00.000Z');
  });
});

describe('admit: atomic check and reserve', () => {
  it('locks the account before counting and counts a sliding 60 seconds', async () => {
    const pool = fakePool([counts(0, 0), [/INSERT INTO chat_admissions/, () => ({ rows: [{ id: 'a1' }] })]]);
    expect(await createChatQuota(pool).admit(base)).toEqual({ kind: 'admitted', admissionId: 'a1' });
    const texts = pool.log.map((entry) => entry.text);
    const lock = texts.findIndex((text) => /FROM users WHERE id = \$1 FOR UPDATE/.test(text));
    const count = texts.findIndex((text) => /count\(/.test(text));
    expect(lock).toBeGreaterThan(-1);
    expect(count).toBeGreaterThan(lock);
    const params = pool.log[count].params;
    expect(params).toContainEqual(new Date(NOW - 60_000));
    expect(params).toContainEqual(vnDayStart(NOW));
    expect(texts.at(-1)).toBe('COMMIT');
  });
  it('refuses the 11th question inside 60 seconds and the 31st of the day, without COMMIT', async () => {
    for (const [minute, day, reason] of [[MINUTE_LIMIT, 3, 'minute'], [2, DAY_LIMIT, 'day']]) {
      const pool = fakePool([counts(minute, day)]);
      expect(await createChatQuota(pool).admit(base)).toEqual({ kind: 'limit', reason });
      expect(pool.log.map((entry) => entry.text)).not.toContain('COMMIT');
      expect(pool.log.some((entry) => /INSERT INTO chat_admissions/.test(entry.text))).toBe(false);
    }
  });
  const existing = (row) => [/FROM chat_admissions a/, () => ({ rows: [row] })];
  it('replays a finished answer for the same id and payload without counting', async () => {
    const pool = fakePool([existing({ id: 'a1', status: 'done', payload_hash: 'h1', accepted_at: new Date(NOW - 5000), message_id: 'm1', kept: true })]);
    expect(await createChatQuota(pool).admit({ ...base, clientMessageId: 'c1' })).toEqual({ kind: 'replay', messageId: 'm1' });
    expect(pool.log.some((entry) => /count\(/.test(entry.text))).toBe(false);
  });
  it('reports a conflict for another payload, a running duplicate and a deleted answer', async () => {
    const cases = [
      [{ id: 'a1', status: 'done', payload_hash: 'other', accepted_at: new Date(NOW - 5000), message_id: 'm1', kept: true }, 'CHAT_CLIENT_ID_CONFLICT'],
      [{ id: 'a1', status: 'running', payload_hash: 'h1', accepted_at: new Date(NOW - 5000), message_id: null, kept: false }, 'CHAT_IN_PROGRESS'],
      [{ id: 'a1', status: 'done', payload_hash: 'h1', accepted_at: new Date(NOW - 5000), message_id: null, kept: false }, 'CHAT_CLIENT_ID_USED'],
    ];
    for (const [row, code] of cases) expect(await createChatQuota(fakePool([existing(row)])).admit({ ...base, clientMessageId: 'c1' })).toEqual({ kind: 'conflict', code });
  });
  it('runs again a refunded or stuck attempt with the same id, reusing its row', async () => {
    for (const row of [{ id: 'a1', status: 'refunded', payload_hash: 'h1', accepted_at: new Date(NOW - 5000), message_id: null, kept: false },
      { id: 'a1', status: 'running', payload_hash: 'h1', accepted_at: new Date(NOW - 120_000), message_id: null, kept: false }]) {
      const pool = fakePool([existing(row), counts(0, 0), [/UPDATE chat_admissions SET status = 'running'/, () => ({ rows: [{ id: 'a1' }] })]]);
      expect(await createChatQuota(pool).admit({ ...base, clientMessageId: 'c1' })).toEqual({ kind: 'admitted', admissionId: 'a1' });
      expect(pool.log.some((entry) => /INSERT INTO chat_admissions/.test(entry.text))).toBe(false);
    }
  });
});

describe('complete and refund only move a running admission', () => {
  it('guards both on status = running', async () => {
    const pool = fakePool();
    await createChatQuota(pool).complete('a1', 'm1');
    await createChatQuota(pool).refund('a1');
    expect(pool.log[0].text).toMatch(/SET status = 'done'.*WHERE id = \$1 AND status = 'running'/s);
    expect(pool.log[1].text).toMatch(/SET status = 'refunded' WHERE id = \$1 AND status = 'running'/);
  });
});
