import { describe, it, expect } from 'vitest';
import { ApiError } from '../errors.js';
import { handleChatMessage } from './send.js';

const SESSION = '11111111-1111-4111-8111-111111111111';
const CLIENT = '22222222-2222-4222-8222-222222222222';
function harness({ admit = { kind: 'admitted', admissionId: 'a1' }, answer, save } = {}) {
  const calls = [];
  const chat = {
    assertSession: async () => { calls.push('assertSession'); },
    getAnswer: async (userId, id) => { calls.push(`getAnswer:${id}`); return { id, content: 'stored' }; },
    addExchange: async () => { calls.push('save'); if (save) throw save; return { message: { id: 'm1', content: 'new' } }; },
    lastSymbols: async (userId, sessionId) => { calls.push(`lastSymbols:${userId}:${sessionId}`); return ['FPT', 'HPG']; },
  };
  const quota = {
    admit: async (input) => { calls.push(`admit:${input.clientMessageId}`); return admit; },
    complete: async (id, messageId) => { calls.push(`complete:${id}:${messageId}`); },
    refund: async (id) => { calls.push(`refund:${id}`); },
  };
  const assistant = { answer: async (input) => { calls.push('answer'); assistant.input = input; if (answer) throw answer; return { content: 'a', items: [], overallStatus: 'complete' }; } };
  const run = (body = { content: 'Giá FPT', clientMessageId: CLIENT }) => handleChatMessage({ chat, quota, assistant, user: { id: 'u1' }, sessionId: SESSION, body, now: 0, requestId: 'r1', elapsed: () => 5 });
  return { calls, run, assistant };
}

describe('handleChatMessage: validate, own session, admit, answer, save, complete', () => {
  it('runs the steps in order', async () => {
    const { calls, run } = harness();
    const { message } = await run();
    expect(calls).toEqual(['assertSession', `admit:${CLIENT}`, 'answer', 'save', 'complete:a1:m1']);
    expect(message).toMatchObject({ id: 'm1', requestId: 'r1', overallStatus: 'complete', items: [] });
  });
  it('rejects a bad body before anything else (422)', async () => {
    const { calls, run } = harness();
    await expect(run({ content: 'x', clientMessageId: 'not-a-uuid' })).rejects.toMatchObject({ statusCode: 422 });
    expect(calls).toEqual([]);
  });
  it('replays the stored answer without answering again (Review Focus 3)', async () => {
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

describe('handleChatMessage: the previous answer for references', () => {
  it('send passes previousSymbols, read only when the assistant asks, for this user and session', async () => {
    const { calls, run, assistant } = harness();
    await run();
    expect(calls).not.toContain(`lastSymbols:u1:${SESSION}`);
    expect(await assistant.input.previousSymbols()).toEqual(['FPT', 'HPG']);
    expect(calls).toContain(`lastSymbols:u1:${SESSION}`);
  });
});
