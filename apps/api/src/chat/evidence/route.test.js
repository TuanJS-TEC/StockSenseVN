// The evidence route end to end through createChatAssistant, with the synthetic market of the planner evaluation.
import { describe, it, expect } from 'vitest';
import { createChatAssistant } from '../assistant.js';
import { PROMPT_VERSION, PROMPT_VERSION_REFS } from '../planner/plan.js';
import { fixtureMarket, noPersonalData, EVAL_NOW } from '../../../eval/chat-planner/fixture.js';

const user = { id: 'u1', role: 'trader' };
const row = (intent, symbol = null, horizon = null, extra = {}) => ({ intent, symbol, horizon, targets: [], topic: null, ref: null, ...extra });
function bot({ plan, evidence = { writer: 'off' }, complete = null, now = EVAL_NOW, market = fixtureMarket() }) {
  const calls = [];
  const client = {
    budgetMs: 6000, now: () => performance.now(),
    plan: async (input) => { calls.push(input); const items = input.refs ? plan : plan.map(({ ref, ...rest }) => rest); return { ok: true, raw: JSON.stringify({ items }), waitMs: 1, inferenceMs: 2 }; },
    complete: async (input) => { calls.push({ complete: input }); return complete(input); },
  };
  const logged = [];
  const assistant = createChatAssistant({ market, ...noPersonalData, now, planner: { mode: 'primary', client, model: 'bonsai-test' },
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

describe('beta: only allowed accounts take the evidence route', () => {
  it('an account outside the allowlist keeps the current route and the v1 planner request', async () => {
    const { assistant, calls } = bot({ plan: [row('price', 'FPT')], evidence: { writer: 'off', allows: (u) => u.id === 'beta-1' } });
    const outside = await assistant.answer({ user: { id: 'u2', role: 'trader' }, question: 'Giá FPT mã thứ hai lúc nãy' });
    expect(outside.engine).toMatch(/^planner:/);
    expect(calls[0]).not.toHaveProperty('refs');
    const inside = await assistant.answer({ user: { id: 'beta-1', role: 'trader' }, question: 'Giá FPT hôm nay' });
    expect(inside.engine).toMatch(/^evidence:/);
  });
});

describe('"Vì sao HPG hôm nay giảm sàn?": premise checked against today only', () => {
  // The fixture's newest session is 2026-10-01 (a Thursday); HPG closes 24.000 đ, +100 đ on the reference.
  const AFTER_CLOSE_0110 = () => Date.parse('2026-10-01T09:00:00Z');
  const ask = (question, now) => bot({ plan: [], now }).assistant.answer({ user, question });
  it('false premise: today\'s data shows no floor; no cause given', async () => {
    const reply = await ask('Vì sao HPG hôm nay giảm sàn?', AFTER_CLOSE_0110);
    expect(reply.engine).toBe('evidence:rules+composed');
    expect(reply.items.map((i) => `${i.intent} ${i.status} ${i.reasonCode}`)).toEqual(['price served null', 'premise unanswered premise_false']);
    expect(reply.content).toContain('Dữ liệu phiên 1/10/2026 không cho thấy HPG giảm sàn: HPG đóng cửa 24.000 đ');
    expect(reply.content).toMatch(/giá sàn 22\.\d{3} đ/);
    expect(reply.content).not.toMatch(/\bvì (tin|thông tin)/);
    expect(reply.unsourced).toEqual([]);
  });
  it('real move without cause data', async () => {
    const reply = await ask('Tại sao HPG hôm nay tăng?', AFTER_CLOSE_0110);
    expect(reply.items[1]).toMatchObject({ intent: 'premise', reasonCode: 'no_cause_data' });
    expect(reply.content).toContain('Hệ thống không có căn cứ về nguyên nhân');
  });
  it('no session data for today: does not judge today from an older session', async () => {
    const reply = await ask('Vì sao HPG hôm nay giảm sàn?', () => Date.parse('2026-10-02T04:00:00Z'));
    expect(reply.items[1]).toMatchObject({ reasonCode: 'premise_unverifiable' });
    expect(reply.content).toContain('không dùng để kết luận về hôm nay');
    expect(reply.content).not.toContain('không cho thấy');
  });
  it('no trading today', async () => {
    const reply = await ask('Vì sao HPG hôm nay giảm sàn?', () => Date.parse('2026-10-04T04:00:00Z'));
    expect(reply.items[1]).toMatchObject({ reasonCode: 'premise_false' });
    expect(reply.content).toContain('không có phiên giao dịch');
  });
});

describe('"chỉ T+5" / "đừng hiện T+2": no T+2, no added explanation', () => {
  it('drops the T+2 part and an explanation nobody asked for', async () => {
    const reply = await bot({ plan: [row('forecast', 'HPG', 'T+5'), row('forecast', 'HPG', 'T+2'), row('forecast_explanation', null, null, { targets: [0] })] })
      .assistant.answer({ user, question: 'Dự báo HPG T+5, đừng hiện T+2' });
    expect(reply.engine).toMatch(/^evidence:/);
    expect(reply.items.map((i) => `${i.intent} ${i.horizon}`)).toEqual(['forecast t5']);
    expect(reply.content).not.toContain('T+2');
  });
  it('a horizon-less plan becomes T+5 only for "chỉ T+5"', async () => {
    const reply = await bot({ plan: [row('forecast', 'SSI')] }).assistant.answer({ user, question: 'Chỉ cần dải T+5 của SSI' });
    expect(reply.items.map((i) => i.horizon)).toEqual(['t5']);
    expect(reply.content).not.toContain('Bạn không nêu kỳ hạn');
  });
  it('band wording: "Dải giá dự báo" and the 80% target coverage on its own', async () => {
    const reply = await bot({ plan: [row('forecast', 'FPT', 'T+2')] }).assistant.answer({ user, question: 'Dự báo FPT T+2' });
    expect(reply.content).toContain('Dải giá dự báo: 51.593 đ – 53.754 đ (−2,1% đến +2,0%), rộng 4,1 điểm %; mức bao phủ mục tiêu 80%.');
    expect(reply.content).not.toMatch(/xác suất|chắc chắn/);
    expect(reply.content).toContain('không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này');
  });
});

describe('a band without the close of its data session', () => {
  it('shows the percents only, says why, and no price is made up', async () => {
    const market = fixtureMarket();
    const symbol = market.symbol;
    market.symbol = async (s) => { const d = await symbol(s); return { ...d, forecasts: { ...d.forecasts, t2: { ...d.forecasts.t2, baseClose: null } } }; };
    const reply = await bot({ plan: [row('forecast', 'FPT', 'T+2')], market }).assistant.answer({ user, question: 'Dự báo FPT T+2' });
    expect(reply.content).toContain('Dải giá dự báo: −2,1% đến +2,0% (chưa có giá đóng cửa phiên dữ liệu để quy ra giá)');
    expect(reply.content).not.toMatch(/\d{2}\.\d{3} đ/);
    expect(reply.unsourced).toEqual([]);
  });
});
