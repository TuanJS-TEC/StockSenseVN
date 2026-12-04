import { describe, it, expect } from 'vitest';
import { createPlannerClient } from './client.js';

const reply = (content) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) });
// A fetch that answers when told to; `respectAbort: false` models a server that keeps the request after the client aborts.
function controllableFetch({ respectAbort = true } = {}) {
  const calls = [];
  const fetch = (url, init) => new Promise((resolve, reject) => {
    const call = { url, init, resolve, reject };
    calls.push(call);
    if (respectAbort) init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  });
  return { fetch, calls };
}
const until = async (ready) => { while (!ready()) await new Promise((resolve) => setTimeout(resolve, 1)); };
const base = { baseUrl: 'http://lm:1883', model: 'prism-ml/bonsai-27b' };

describe('planner client: one structured call, no streaming, reasoning off', () => {
  it('sends the planner request', async () => {
    const { fetch, calls } = controllableFetch();
    const client = createPlannerClient({ ...base, apiKey: 'k1', fetch });
    const pending = client.plan({ question: 'Dự báo FPT T+2', contextSymbol: null });
    await until(() => calls.length === 1);
    calls[0].resolve(reply('{"items":[]}'));
    const result = await pending;
    expect(result).toMatchObject({ ok: true, raw: '{"items":[]}' });
    expect(calls[0].url).toBe('http://lm:1883/v1/chat/completions');
    const body = JSON.parse(calls[0].init.body);
    expect(body).toMatchObject({ model: 'prism-ml/bonsai-27b', stream: false, temperature: 0, reasoning_effort: 'none' });
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.name).toBe('query_plan');
    expect(calls[0].init.headers.Authorization).toBe('Bearer k1');
  });
  it('reports HTTP errors and empty answers without throwing', async () => {
    for (const [answer, reason] of [[{ ok: false, status: 500, json: async () => ({}) }, 'http'], [reply(''), 'parse']]) {
      const client = createPlannerClient({ ...base, fetch: async () => answer });
      expect(await client.plan({ question: 'x' })).toMatchObject({ ok: false, reason });
    }
    const client = createPlannerClient({ ...base, fetch: async () => { throw new Error('ECONNREFUSED'); } });
    expect(await client.plan({ question: 'x' })).toMatchObject({ ok: false, reason: 'network' });
  });
});

describe('planner client: shared queue, 6-second budget including the wait', () => {
  it('counts the wait in the budget and gives up at the deadline', async () => {
    const { fetch } = controllableFetch();
    const client = createPlannerClient({ ...base, fetch, budgetMs: 60, running: 2, waiting: 5 });
    const first = client.plan({ question: 'a' });
    const second = client.plan({ question: 'b' });
    const third = await client.plan({ question: 'c' });
    expect(third).toMatchObject({ ok: false, reason: 'timeout', inferenceMs: 0 });
    expect(third.waitMs).toBeGreaterThanOrEqual(50);
    expect(await first).toMatchObject({ ok: false, reason: 'timeout' });
    expect(await second).toMatchObject({ ok: false, reason: 'timeout' });
  });
  it('never queues shadow work and refuses when the waiting line is full', async () => {
    const { fetch } = controllableFetch();
    const client = createPlannerClient({ ...base, fetch, budgetMs: 200, running: 1, waiting: 1 });
    const running = client.plan({ question: 'a' });
    expect(await client.plan({ question: 's', priority: 'shadow' })).toMatchObject({ ok: false, reason: 'busy' });
    const queued = client.plan({ question: 'b' });
    expect(await client.plan({ question: 'c' })).toMatchObject({ ok: false, reason: 'busy' });
    expect(client.stats()).toMatchObject({ running: 1, waiting: 1 });
    await Promise.all([running, queued]);
  });
  it('gives a slot back only when the request has really ended', async () => {
    const { fetch, calls } = controllableFetch({ respectAbort: false });
    const client = createPlannerClient({ ...base, fetch, budgetMs: 30, running: 1, waiting: 0 });
    expect(await client.plan({ question: 'a' })).toMatchObject({ ok: false, reason: 'timeout' });
    expect(await client.plan({ question: 's', priority: 'shadow' })).toMatchObject({ ok: false, reason: 'busy' });
    calls[0].resolve(reply('{"items":[]}')); // the late answer is dropped, the slot returns
    await new Promise((resolve) => setTimeout(resolve, 5));
    const next = client.plan({ question: 's', priority: 'shadow' });
    await until(() => calls.length === 2);
    calls[1].resolve(reply('{"items":[]}'));
    expect(await next).toMatchObject({ ok: true });
  });
});

describe('complete: any structured call on the shared queue and budget', () => {
  it('complete honours caller deadline', async () => {
    let fetched = 0;
    let clock = 1000;
    const client = createPlannerClient({ ...base, fetch: async () => { fetched += 1; return reply('{}'); }, now: () => clock });
    const result = await client.complete({ messages: [], schema: { name: 's', schema: {} }, deadline: 999 });
    expect(result).toMatchObject({ ok: false, reason: 'timeout' });
    expect(fetched).toBe(0);
    clock = 0;
  });
  it('sends the given schema, messages and token limit', async () => {
    const { fetch, calls } = controllableFetch();
    const client = createPlannerClient({ ...base, fetch });
    const pending = client.complete({ messages: [{ role: 'user', content: 'hi' }], schema: { name: 'answer_draft', schema: {} }, maxTokens: 900 });
    await until(() => calls.length === 1);
    calls[0].resolve(reply('{"blocks":[]}'));
    expect(await pending).toMatchObject({ ok: true, raw: '{"blocks":[]}' });
    const body = JSON.parse(calls[0].init.body);
    expect(body.response_format.json_schema.name).toBe('answer_draft');
    expect(body.max_tokens).toBe(900);
    expect(body.messages).toEqual([{ role: 'user', content: 'hi' }]);
  });
  it('plan still sends PLAN_SCHEMA and exposes the budget', async () => {
    const { fetch, calls } = controllableFetch();
    const client = createPlannerClient({ ...base, fetch, budgetMs: 4321 });
    expect(client.budgetMs).toBe(4321);
    const pending = client.plan({ question: 'x' });
    await until(() => calls.length === 1);
    calls[0].resolve(reply('{"items":[]}'));
    await pending;
    expect(JSON.parse(calls[0].init.body).response_format.json_schema.name).toBe('query_plan');
  });
});
