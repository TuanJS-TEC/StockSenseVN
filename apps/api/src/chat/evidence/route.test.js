// The evidence route end to end through createChatAssistant, with the synthetic market of the planner evaluation.
import { describe, it, expect } from 'vitest';
import { createChatAssistant } from '../assistant.js';
import { PROMPT_VERSION, PROMPT_VERSION_REFS } from '../planner/plan.js';
import { fixtureMarket, noPersonalData, EVAL_NOW } from '../../../eval/chat-planner/fixture.js';

const user = { id: 'u1', role: 'trader' };
const row = (intent, symbol = null, horizon = null, extra = {}) => ({ intent, symbol, horizon, targets: [], topic: null, ref: null, ...extra });
function bot({ plan, evidence = { writer: 'off' }, complete = null }) {
  const calls = [];
  const client = {
    budgetMs: 6000, now: () => performance.now(),
    plan: async (input) => { calls.push(input); const items = input.refs ? plan : plan.map(({ ref, ...rest }) => rest); return { ok: true, raw: JSON.stringify({ items }), waitMs: 1, inferenceMs: 2 }; },
    complete: async (input) => { calls.push({ complete: input }); return complete(input); },
  };
  const logged = [];
  const assistant = createChatAssistant({ market: fixtureMarket(), ...noPersonalData, now: EVAL_NOW, planner: { mode: 'primary', client, model: 'bonsai-test' },
    evidence, plannerLog: (entry) => logged.push(entry) });
  return { assistant, calls, logged };
}

describe('evidence route: plan → bundle → draft → checks → render', () => {
  it('flag off: the planner gets the v1 request (no refs) and the template route answers', async () => {
    const { assistant, calls } = bot({ plan: [row('price', 'FPT')].map(({ ref, ...rest }) => rest), evidence: null });
    const reply = await assistant.answer({ user, question: 'Giá FPT hôm nay' });
    expect(calls[0]).not.toHaveProperty('refs');
    expect(reply.engine).toMatch(/^planner:/);
  });
  it('price+forecast via evidence', async () => {
    const { assistant, calls, logged } = bot({ plan: [row('price', 'FPT'), row('forecast', 'FPT', 'T+2')] });
    const reply = await assistant.answer({ user, question: 'Giá FPT hôm nay và dải T+2?' });
    expect(calls[0]).not.toHaveProperty('refs');
    expect(reply.engine).toBe(`evidence:bonsai-test@${PROMPT_VERSION}+composed`);
    expect(reply.items.map((i) => `${i.intent} ${i.symbol} ${i.horizon} ${i.status}`)).toEqual(['price FPT null served', 'forecast FPT t2 served']);
    expect(reply.overallStatus).toBe('complete');
    expect(reply.content).toContain('đóng cửa 52.700 đ');
    expect(reply.content).toContain('51.593 đ – 53.754 đ');
    expect(reply.unsourced).toEqual([]);
    expect(reply.content).toMatch(/^Giá|^FPT|Hôm nay/m);
    expect(Object.keys(reply.timings)).toEqual(['plannerWaitMs', 'plannerMs', 'toolsMs', 'checkRenderMs', 'totalMs']);
    expect(logged[0]).toMatchObject({ mode: 'evidence', draftSource: 'composed' });
    expect(JSON.stringify(logged)).not.toContain('Giá FPT');
  });
  it('two symbols two horizons keep their pairs', async () => {
    const { assistant } = bot({ plan: [row('forecast', 'FPT', 'T+2'), row('forecast', 'HPG', 'T+5')] });
    const reply = await assistant.answer({ user, question: 'FPT T+2, HPG T+5' });
    expect(reply.items.map((i) => `${i.symbol} ${i.horizon}`)).toEqual(['FPT t2', 'HPG t5']);
    expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t2', 'forecast:7/HPG/t5']);
  });
  it('missing band says so and serves nothing', async () => {
    const { assistant } = bot({ plan: [row('forecast', 'GAS', 'T+5')] });
    const reply = await assistant.answer({ user, question: 'Dự báo GAS T+5' });
    expect(reply.content).toBe('GAS T+5: chưa có dự báo.');
    expect(reply.overallStatus).toBe('none');
  });
  it('ref resolves FPT then HPG; without a previous answer it asks', async () => {
    const { assistant, calls } = bot({ plan: [row('forecast', null, 'T+5', { ref: 2 })] });
    const reply = await assistant.answer({ user, question: 'Còn T+5 của mã thứ hai lúc nãy?', previousSymbols: async () => ['FPT', 'HPG'] });
    expect(calls[0].refs).toBe(true);
    expect(reply.engine).toBe(`evidence:bonsai-test@${PROMPT_VERSION_REFS}+composed`);
    expect(reply.items.map((i) => `${i.symbol} ${i.horizon} ${i.status}`)).toEqual(['HPG t5 served']);
    const lost = await assistant.answer({ user, question: 'Còn T+5 của mã thứ hai lúc nãy?', previousSymbols: async () => ['FPT'] });
    expect(lost.items).toEqual([expect.objectContaining({ intent: 'clarify', status: 'clarify', reasonCode: 'unresolved_reference' })]);
    expect(lost.content).toMatch(/chưa xác định được mã/);
  });
  it('writer draft that passes the checks is used', async () => {
    const draft = { blocks: [{ type: 'text', text: 'FPT đóng cửa ở ', id: null }, { type: 'fact', text: null, id: 'price:FPT.close' }, { type: 'text', text: '.', id: null }] };
    const { assistant, calls } = bot({ plan: [row('price', 'FPT')], evidence: { writer: 'primary' }, complete: async () => ({ ok: true, raw: JSON.stringify(draft), waitMs: 0, inferenceMs: 9 }) });
    const reply = await assistant.answer({ user, question: 'Giá FPT?' });
    expect(reply.draftSource).toBe('writer');
    expect(reply.content.startsWith('FPT đóng cửa ở 52.700 đ.')).toBe(true);
    expect(calls[1].complete.deadline).toBeGreaterThan(0);
    expect(reply.timings).toHaveProperty('writerMs', 9);
  });
  it('writer reject falls back to composed', async () => {
    const draft = { blocks: [{ type: 'text', text: 'FPT đóng cửa 52.700 đ, nên mua ', id: null }, { type: 'fact', text: null, id: 'price:FPT.close' }] };
    const { assistant } = bot({ plan: [row('price', 'FPT')], evidence: { writer: 'primary' }, complete: async () => ({ ok: true, raw: JSON.stringify(draft), waitMs: 0, inferenceMs: 9 }) });
    const reply = await assistant.answer({ user, question: 'Giá FPT?' });
    expect(reply.draftSource).toBe('composed');
    expect(reply.draftReject).toEqual(['literal_in_text', 'meaning:advice']);
    expect(reply.content).not.toContain('nên mua');
  });
  it('writer timeout falls back to composed draft', async () => {
    const { assistant } = bot({ plan: [row('price', 'FPT')], evidence: { writer: 'primary' }, complete: async () => ({ ok: false, reason: 'timeout', waitMs: 0, inferenceMs: 0 }) });
    const reply = await assistant.answer({ user, question: 'Giá FPT?' });
    expect(reply).toMatchObject({ draftSource: 'composed', draftReject: ['call:timeout'] });
  });
  it('advice still blocked with evidence on, comparisons stay on the template route', async () => {
    const blocked = await bot({ plan: [row('price', 'FPT')] }).assistant.answer({ user, question: 'Giá FPT, có nên mua không?' });
    expect(blocked.status).toBe('blocked');
    const advice = await bot({ plan: [row('price', 'FPT'), row('advice', 'FPT')] }).assistant.answer({ user, question: 'Giá FPT, gom được chưa?' });
    expect(advice.status).toBe('blocked');
    const compare = await bot({ plan: [row('forecast', 'FPT', 'T+5'), row('forecast', 'HPG', 'T+5')] }).assistant.answer({ user, question: 'So sánh FPT và HPG T+5' });
    expect(compare.engine).toMatch(/^planner:/);
  });
});

describe('evidence route: a part the system cannot answer', () => {
  it('a probability part becomes an unanswered line next to the band', async () => {
    const { assistant } = bot({ plan: [row('forecast', 'FPT', 'T+5'), row('unsupported')] });
    const reply = await assistant.answer({ user, question: 'Xác suất FPT tăng trong T+5?' });
    expect(reply.engine).toMatch(/^evidence:/);
    expect(reply.items.map((i) => `${i.intent} ${i.status}`)).toEqual(['forecast served', 'unanswered unanswered']);
    expect(reply.content).toContain('Câu hỏi còn phần mình chưa xử lý được');
    expect(reply.overallStatus).toBe('partial');
  });
  it('a probability question gets the unanswered part even when the plan leaves it out', async () => {
    const reply = await bot({ plan: [row('forecast', 'FPT', 'T+5')] }).assistant.answer({ user, question: 'Xác suất FPT tăng trong T+5?' });
    expect(reply.items.map((i) => i.intent)).toEqual(['forecast', 'unanswered']);
  });
  it('a plan of only unsupported parts stays on the template route', async () => {
    const reply = await bot({ plan: [row('unsupported')] }).assistant.answer({ user, question: 'Thời tiết mai thế nào?' });
    expect(reply.engine).not.toMatch(/^evidence:/);
  });
});
