import { describe, it, expect } from 'vitest';
import { ApiError } from '../errors.js';
import { handleChatMessage } from './send.js';

const SESSION = '11111111-1111-4111-8111-111111111111';
const CLIENT = '22222222-2222-4222-8222-222222222222';
function harness({ admit = { kind: 'admitted', admissionId: 'a1' }, answer, save } = {}) {
  const calls = [];
  const saved = [];
  const chat = {
    assertSession: async () => { calls.push('assertSession'); },
    getAnswer: async (userId, id) => { calls.push(`getAnswer:${id}`); return { id, content: 'stored' }; },
    recordAnswer: async (...args) => { calls.push('save'); saved.push(args); if (save) throw save; return { message: { id: `m${saved.length}`, role: 'assistant', status: 'complete' } }; },
  };
  const quota = {
    admit: async (input) => { calls.push(`admit:${input.clientMessageId}`); return admit; },
    complete: async (id, messageId) => { calls.push(`complete:${id}:${messageId}`); },
    refund: async (id) => { calls.push(`refund:${id}`); },
  };
  const assistant = { answer: async () => { calls.push('answer'); if (answer) throw answer; return { content: 'Câu trả lời A', citations: [{ type: 'faq', label: 'L' }], items: [], overallStatus: 'complete' }; } };
  const run = (body = { content: 'Giá FPT', clientMessageId: CLIENT }, set = {}) => handleChatMessage({ chat, quota, assistant, user: { id: 'u1' }, sessionId: SESSION, body, now: 0, requestId: 'r1', elapsed: () => 5, ...set });
  return { calls, run, saved, setAdmit: (next) => { admit = next; } };
}

describe('handleChatMessage: validate, own session, admit, answer, save, complete', () => {
  it('runs the steps in order', async () => {
    const { calls, run } = harness();
    const { message } = await run();
    expect(calls).toEqual(['assertSession', `admit:${CLIENT}`, 'answer', 'save', 'complete:a1:m1']);
    expect(message).toMatchObject({ id: 'm1', requestId: 'r1', overallStatus: 'complete', items: [], content: 'Câu trả lời A' });
  });
  it('hands the repository no question text: the answer goes back to the client only', async () => {
    const { run, saved } = harness();
    await run({ content: 'Số tài khoản của tôi là 0123456789, giá FPT?', clientMessageId: CLIENT });
    expect(JSON.stringify(saved)).not.toContain('0123456789');
    expect(JSON.stringify(saved)).not.toContain('Câu trả lời A');
    expect(saved[0].length).toBe(4); // userId, sessionId, reply metadata source, meta
  });
  it('replays a resent answer from process memory, without answering again', async () => {
    const h = harness();
    const first = (await h.run()).message;
    h.setAdmit({ kind: 'replay', messageId: first.id });
    expect((await h.run()).message).toEqual(first);
    expect(h.calls.filter((call) => call === 'answer')).toHaveLength(1);
    expect(h.calls.some((call) => call.startsWith('getAnswer'))).toBe(false);
  });
  it('rejects a bad body before anything else (422)', async () => {
    const { calls, run } = harness();
    await expect(run({ content: 'x', clientMessageId: 'not-a-uuid' })).rejects.toMatchObject({ statusCode: 422 });
    expect(calls).toEqual([]);
  });
  it('replays an answer stored before migration 038 without answering again (Review Focus 3)', async () => {
    const { calls, run } = harness({ admit: { kind: 'replay', messageId: 'm0' } });
    expect((await run()).message).toEqual({ id: 'm0', content: 'stored' });
    expect(calls).not.toContain('answer');
  });
  it('maps limits to 429 and conflicts to 409, without answering', async () => {
    for (const [admit, status, code] of [[{ kind: 'limit', reason: 'minute' }, 429, 'CHAT_QUOTA_EXCEEDED'], [{ kind: 'limit', reason: 'day' }, 429, 'CHAT_QUOTA_EXCEEDED'],
      [{ kind: 'conflict', code: 'CHAT_IN_PROGRESS' }, 409, 'CHAT_IN_PROGRESS']]) {
      const { calls, run } = harness({ admit });
      await expect(run()).rejects.toMatchObject({ statusCode: status, code });
      expect(calls).not.toContain('answer');
    }
    const { run } = harness({ admit: { kind: 'limit', reason: 'minute' } });
    await expect(run()).rejects.toThrow('Bạn hỏi quá nhanh: tối đa 10 câu trong 60 giây.');
    const day = harness({ admit: { kind: 'limit', reason: 'day' } });
    await expect(day.run()).rejects.toThrow('Bạn đã dùng hết 30 câu hỏi hôm nay (giờ Việt Nam). Hạn mức đặt lại lúc 00:00.');
  });
  it('gives the question back exactly once when answering or saving fails', async () => {
    for (const failure of [{ answer: new Error('boom') }, { save: new Error('db') }, { save: new ApiError(404, 'CHAT_SESSION_NOT_FOUND', 'gone') }]) {
      const { calls, run } = harness(failure);
      await expect(run()).rejects.toBeTruthy();
      expect(calls.filter((call) => call.startsWith('refund'))).toEqual(['refund:a1']);
      expect(calls.some((call) => call.startsWith('complete'))).toBe(false);
    }
  });
});
