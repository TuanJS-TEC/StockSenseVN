// Knowledge beta end to end through createChatAssistant (fake planner, synthetic market, repo knowledge store).
import { describe, it, expect } from 'vitest';
import { createChatAssistant } from '../assistant.js';
import { PROMPT_VERSION_KNOWLEDGE } from '../planner/plan.js';
import { contentHash, createKnowledge, loadKnowledge } from './retriever.js';
import { readFileSync } from 'node:fs';
import { fixtureMarket, noPersonalData, EVAL_NOW } from '../../../eval/chat-planner/fixture.js';

const user = { id: 'beta-1', role: 'trader' };
const row = (intent, symbol = null, horizon = null, topic = null) => ({ intent, symbol, horizon, targets: [], topic });
function bot(plan, { drafts = false, market = fixtureMarket(), betaOnly = true, knowledge = loadKnowledge() } = {}) {
  const calls = [];
  const client = { budgetMs: 6000, now: () => performance.now(), plan: async (input) => { calls.push(input); return { ok: true, raw: JSON.stringify({ items: plan }), waitMs: 0, inferenceMs: 1 }; } };
  const assistant = createChatAssistant({ market, ...noPersonalData, now: EVAL_NOW, planner: { mode: 'primary', client, model: 'bonsai-test' },
    evidence: { writer: 'off', allows: () => true, betaOnly }, knowledge, knowledgeDrafts: drafts });
  return { ask: (question, extra = {}) => assistant.answer({ user, question, beta: true, ...extra }), calls };
}
const parts = (reply) => reply.items.map((i) => `${i.intent}|${i.symbol ?? ''}|${i.horizon ?? ''}|${i.status}|${i.reasonCode ?? ''}`);

describe('knowledge beta: one result per part, store text only when approved', () => {
  it('"HPG làm gì, ROE là gì, cho xem dải T+5": three parts with source or status', async () => {
    const { ask, calls } = bot([row('company', 'HPG'), row('term', null, null, 'term-roe'), row('forecast', 'HPG', 'T+5')]);
    const reply = await ask('HPG làm gì, ROE là gì, cho xem dải T+5');
    expect(calls[0].termIds).toContain('term-roe');
    expect(reply.engine).toBe(`evidence:bonsai-test@${PROMPT_VERSION_KNOWLEDGE}+composed`);
    expect(parts(reply)).toEqual(['company|HPG||missing|not_approved', 'term|||missing|not_approved', 'forecast|HPG|t5|served|']);
    expect(reply.content).toContain('Hồ sơ Hòa Phát đang chờ duyệt nên chưa hiển thị.');
    expect(reply.content).toContain('Mục "ROE" đang chờ duyệt nên chưa hiển thị.');
    expect(reply.content).toContain('HPG T+5:');
  });
  it('drafts (staging only) are shown labelled, with the sources cited', async () => {
    const { ask } = bot([row('company', 'FPT'), row('term', null, null, 'term-pe')], { drafts: true });
    const reply = await ask('FPT làm gì, P/E là gì');
    expect(reply.content).toContain('Hồ sơ FPT (Công ty cổ phần FPT, sàn HOSE, mã FPT) [BẢN NHÁP chưa duyệt');
    expect(reply.content).toContain('P/E [BẢN NHÁP chưa duyệt — chỉ hiện trên staging]: Hệ số P/E (Price-to-Earnings Ratio)');
    expect(reply.citations.filter((c) => c.type === 'knowledge').map((c) => c.url)).toContain('https://fpt.com/vi/ve-fpt');
  });
  it('a published term (approved, hash pinned) is served from the store; the same entry unapproved is not', async () => {
    const store = JSON.parse(readFileSync(new URL('./kb.json', import.meta.url), 'utf8'));
    const roe = store.entries.find((e) => e.id === 'term-roe');
    Object.assign(roe, { status: 'approved', approvedBy: 'test owner', approvedAt: '2026-12-05' });
    roe.approvedHash = contentHash(roe);
    const reply = await bot([row('term', null, null, 'term-roe')], { knowledge: createKnowledge(store) }).ask('ROE là gì?');
    expect(parts(reply)).toEqual(['term|||served|']);
    expect(reply.content).toContain('ROE: ROE (Return on Equity – Tỷ suất sinh lời trên vốn chủ sở hữu)');
    expect(reply.content).toContain('Ví dụ minh họa (số giả định');
    const unapproved = await bot([row('term', null, null, 'term-roe')]).ask('ROE là gì?');
    expect(parts(unapproved)).toEqual(['term|||missing|not_approved']);
  });
  it('"P/E của FPT hiện tại?" → no verified number, never a profile or old report number', async () => {
    const reply = await bot([row('metric', 'FPT', null, 'pe')]).ask('P/E của FPT hiện tại?');
    expect(parts(reply)).toEqual(['metric|FPT||missing|no_verified_source']);
    expect(reply.content).toMatch(/^Chưa có số P\/E đã xác minh cho FPT/);
    expect(reply.content).not.toMatch(/\d[\d.,]*\s*(đ|lần)(?![\p{L}])/u);
  });
  it('"VN-Index hôm nay bao nhiêu?" → market adapter with its session, not the store', async () => {
    const reply = await bot([row('market', null, null, 'VNINDEX')]).ask('VN-Index hôm nay bao nhiêu?');
    expect(parts(reply)).toEqual(['market|||served|']);
    expect(reply.content).toContain('VN-Index phiên 7/10/2026: 1.741,62 điểm (−13,99 điểm, −0,8%).');
    expect(reply.unsourced).toEqual([]);
  });
  it('a failing market adapter only loses its own part', async () => {
    const market = fixtureMarket();
    market.summary = async () => { throw new Error('down'); };
    const reply = await bot([row('market', null, null, 'VNINDEX'), row('forecast', 'FPT', 'T+2')], { market }).ask('VN-Index hôm nay và dải T+2 FPT');
    expect(parts(reply)).toEqual(['market|||unavailable|error', 'forecast|FPT|t2|served|']);
  });
  it('a near company name is not replaced: the plan is refused and no profile is shown', async () => {
    const reply = await bot([row('company', 'HPG')], { drafts: true }).ask('Hoàng Phát làm gì?');
    expect(reply.plannerFallback).toBe('unfounded_symbol');
    expect(reply.content).not.toContain('Hòa Phát');
  });
  it('a VN30 company the system does not track (LPB) still gets its profile part, not "unknown symbol"', async () => {
    const reply = await bot([row('company', 'LPB')], { drafts: true }).ask('LPB làm gì?');
    expect(parts(reply)).toEqual(['company|LPB||served|']);
    expect(reply.content).toContain('Hồ sơ LPBank (Ngân hàng Thương mại Cổ phần Lộc Phát Việt Nam, mã LPB)');
  });
  it('a company name with no approved profile and no symbol says so', async () => {
    const reply = await bot([row('company', null)]).ask('Công ty Thép Miền Nam làm gì?');
    expect(reply.content).toContain('Chưa có hồ sơ công ty đã duyệt khớp tên trong câu hỏi; mình không thay bằng công ty có tên gần giống.');
  });
  it('mixed with a template part (news): both answered; advice still blocks the whole question', async () => {
    const reply = await bot([row('term', null, null, 'term-coverage'), row('news', 'FPT')]).ask('Mức bao phủ là gì, tin FPT?');
    expect(parts(reply).map((p) => p.split('|')[0])).toEqual(['term', 'news']);
    const blocked = await bot([row('company', 'FPT'), row('advice', 'FPT')]).ask('FPT làm gì, gom được chưa?');
    expect(blocked.status).toBe('blocked');
  });
  it('the stored chat (beta=false) keeps its own route while the beta is stateless only', async () => {
    const { ask, calls } = bot([row('price', 'FPT')]);
    const reply = await ask('Giá FPT hôm nay', { beta: false });
    expect(reply.engine).toMatch(/^planner:.*@prompt-v3$/);
    expect(calls[0]).not.toHaveProperty('termIds');
  });
});

describe('knowledge beta: a term id the question does not name is not used; unpublished terms fall back to the general explanation', () => {
  it('"Hệ số beta là gì?" planned as term-roe → not ROE; with general on, the explanation answers', async () => {
    const calls = [];
    const client = { budgetMs: 6000, now: () => performance.now(),
      plan: async () => ({ ok: true, raw: JSON.stringify({ items: [row('term', null, null, 'term-roe')] }), waitMs: 0, inferenceMs: 1 }),
      complete: async (input) => { calls.push(input); return { ok: true, raw: JSON.stringify({ kind: 'explanation', text: 'Hệ số beta đo mức biến động của một cổ phiếu so với thị trường chung.' }), waitMs: 0, inferenceMs: 5 }; } };
    const assistant = createChatAssistant({ market: fixtureMarket(), ...noPersonalData, now: EVAL_NOW, planner: { mode: 'primary', client, model: 'bonsai-test' },
      evidence: { writer: 'off', allows: () => true, betaOnly: true }, knowledge: loadKnowledge(), general: true });
    const reply = await assistant.answer({ user, question: 'Hệ số beta của cổ phiếu cho biết điều gì?', beta: true });
    expect(reply.content).not.toContain('ROE');
    expect(reply.items.map((i) => `${i.intent}:${i.status}`)).toEqual(['general:served']);
    expect(reply.content).toContain('chưa được kiểm chứng');
    expect(calls[0].messages[1].content).toBe('Câu hỏi: "Hệ số beta của cổ phiếu cho biết điều gì?"');
  });
});
