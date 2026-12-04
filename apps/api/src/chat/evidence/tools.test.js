import { describe, it, expect } from 'vitest';
import { createChatAssistant } from '../assistant.js';
import { goldFixture } from './tools.js';
import { loadKnowledge } from '../knowledge/retriever.js';
import { fixtureMarket, noPersonalData } from '../../../eval/chat-planner/fixture.js';

const row = (intent, symbol = null, horizon = null, topic = null) => ({ intent, symbol, horizon, targets: [], topic });
const NOW = () => Date.parse('2026-10-07T08:00:00Z'); // 15:00 in Vietnam, 7/10/2026
const snapshot = (positions, summary) => ({ positions, summary, allocation: {}, history: [], transactions: [] });
const pos = (symbol, extra = {}) => ({ symbol, quantity: 100, average_cost: 50_000, market_price: 52_700, market_value: 5_270_000, unrealized_pnl: 270_000, realized_pnl: 0, weight_pct: 100, price_date: '2026-10-01', ...extra });
function bot(plan, { market = fixtureMarket(), portfolios = noPersonalData.portfolios, quotes = null, toolsOff = new Set(), writer = 'off', complete = null, role = 'trader' } = {}) {
  const calls = { plan: 0, complete: [] };
  const client = { budgetMs: 6000, now: () => performance.now(), plan: async () => { calls.plan += 1; return { ok: true, raw: JSON.stringify({ items: plan }), waitMs: 0, inferenceMs: 1 }; },
    complete: async (input) => { calls.complete.push(input); return complete(input); } };
  const assistant = createChatAssistant({ market, ...noPersonalData, portfolios, now: NOW, planner: { mode: 'primary', client, model: 'bonsai-test' },
    evidence: { writer, allows: () => true, betaOnly: true }, knowledge: loadKnowledge(), quotes, toolsOff });
  return { calls, ask: (question, user = { id: 'u1', role }) => assistant.answer({ user, question, beta: true }) };
}
const parts = (reply) => reply.items.map((i) => `${i.intent}|${i.symbol ?? ''}|${i.status}|${i.reasonCode ?? ''}`);

describe('news.search', () => {
  it('"hôm nay" = the Vietnam calendar day by publication time; duplicates dropped; no causal wording', async () => {
    const market = fixtureMarket();
    market.nlpNews = async (symbol, range) => ({ ...range, items: range.from === '2026-10-07' && range.to === '2026-10-07' ? [
      { id: 'a', title: 'HPG ra mắt sản phẩm', source: 'cafef', publishedAt: '2026-10-07T02:00:00.000Z', url: 'https://cafef.vn/a.chn', passage: 'Hòa Phát cho biết…' },
      { id: 'b', title: 'HPG ra mắt sản phẩm', source: 'cafef', publishedAt: '2026-10-07T02:05:00.000Z', url: 'https://cafef.vn/a.chn?utm=x' }] : [] });
    const reply = await bot([row('news', 'HPG')], { market }).ask('Hôm nay có tin tức gì mới về HPG không?');
    expect(parts(reply)).toEqual(['news|HPG|served|']);
    expect(reply.content).toContain('Tin về HPG hôm nay (7/10/2026, giờ Việt Nam): 1 bài sau khi bỏ trùng');
    expect(reply.content).toContain('không kèm nhận định về ảnh hưởng tới giá');
    expect(reply.citations).toEqual([expect.objectContaining({ type: 'news', url: 'https://cafef.vn/a.chn' })]);
  });
  it('no article today is not the same as an unreachable source', async () => {
    const market = fixtureMarket();
    market.nlpNews = async (symbol, range) => ({ ...range, items: [] });
    market.nlpNewsTimes = async () => ({ items: ['2026-10-05T03:00:00.000Z'] });
    market.nlpNewsLatest = async () => ({ processedAt: '2026-10-07T07:30:00.000Z' });
    const none = await bot([row('news', 'HPG')], { market }).ask('Hôm nay có tin gì về HPG?');
    expect(parts(none)).toEqual(['news|HPG|missing|no_news']);
    expect(none.content).toContain('Không thấy tin về HPG hôm nay (7/10/2026, giờ Việt Nam) trong nguồn tin đã kiểm tra');
    expect(none.content).toContain('Tin gần nhất về HPG trong nguồn là lúc');
    market.nlpNewsLatest = async () => ({ processedAt: '2026-10-05T07:30:00.000Z' });
    const stale = await bot([row('news', 'HPG')], { market }).ask('Hôm nay có tin gì về HPG?');
    expect(parts(stale)).toEqual(['news|HPG|missing|source_stale']);
    expect(stale.content).toContain('đã hơn 24 giờ, nên "không thấy tin" chưa phải kết luận');
    const down = fixtureMarket({ broken: true });
    const failed = await bot([row('news', 'HPG')], { market: down }).ask('Hôm nay có tin gì về HPG?');
    expect(parts(failed)).toEqual(['news|HPG|unavailable|error']);
    expect(failed.content).toContain('Nguồn tin của hệ thống không truy cập được');
  });
});

describe('market.quotes (gold)', () => {
  it('without an approved provider: says so, no number', async () => {
    const reply = await bot([row('market', null, null, 'GOLD')]).ask('Giá vàng hôm nay ra sao?');
    expect(parts(reply)).toEqual(['quote||unavailable|no_provider']);
    expect(reply.content).not.toMatch(/\d{2}\.\d{3}\.\d{3}/);
  });
  it('fixture provider (staging): each type labelled, buy/sell with currency and unit, update time, sample notice', async () => {
    const reply = await bot([row('market', null, null, 'GOLD')], { quotes: goldFixture }).ask('Giá vàng hôm nay ra sao?');
    expect(reply.content).toContain('Vàng miếng SJC (mẫu) (VND/lượng): mua 84.000.000 đ, bán 86.000.000 đ, cập nhật');
    expect(reply.content).toContain('Vàng nhẫn 9999 (mẫu)');
    expect(reply.content).toContain('DỮ LIỆU MẪU của môi trường thử (fixture), không phải giá thật');
    expect(reply.unsourced).toEqual([]);
  });
});

describe('portfolio.daily_summary', () => {
  it('reads only the signed-in user (identity from the session), the website calculation, with the sessions used', async () => {
    const asked = [];
    const portfolios = { snapshot: async (userId) => { asked.push(userId); return snapshot([pos('FPT')], { market_value: 5_270_000, cost_basis: 5_000_000, unrealized_pnl: 270_000, realized_pnl: 0 }); } };
    const reply = await bot([row('portfolio')], { portfolios }).ask('Danh mục đầu tư của tôi hôm nay lãi lỗ ra sao rồi?', { id: 'me', role: 'trader' });
    expect(asked).toEqual(['me']);
    expect(reply.content).toContain('Danh mục của bạn: 1 mã đang nắm giữ, định giá theo giá đóng cửa từ phiên 1/10/2026 đến phiên 1/10/2026. Giá trị thị trường 5.270.000 đ, giá vốn 5.000.000 đ');
    expect(reply.content).toContain('lãi/lỗ tạm tính tích lũy (chưa thực hiện) +270.000 đ');
    expect(reply.content).toContain('Lãi/lỗ riêng trong hôm nay: website chưa có phép tính đã duyệt');
  });
  it('a missing price is not zero', async () => {
    const portfolios = { snapshot: async () => snapshot([pos('FPT'), pos('HUT', { market_price: null, market_value: null, unrealized_pnl: null, price_date: null })], { market_value: null, cost_basis: 10_000_000, unrealized_pnl: null, realized_pnl: 0 }) };
    const reply = await bot([row('portfolio')], { portfolios }).ask('Danh mục của tôi thế nào?');
    expect(reply.content).toContain('Giá trị thị trường chưa có');
    expect(reply.content).toContain('Chưa có giá của HUT');
  });
  it('a role without Portfolio gets a refusal for that part only; other parts still answered', async () => {
    const reply = await bot([row('portfolio'), row('forecast', 'FPT', 'T+2')], { role: 'admin' }).ask('Danh mục của tôi và dải T+2 FPT');
    expect(parts(reply)).toEqual(['portfolio||refused|no_permission', 'forecast|FPT|served|']);
  });
  it('portfolio figures never go to the writer', async () => {
    const portfolios = { snapshot: async () => snapshot([pos('FPT')], { market_value: 5_270_000, cost_basis: 5_000_000, unrealized_pnl: 270_000, realized_pnl: 0 }) };
    const { ask, calls } = bot([row('portfolio'), row('forecast', 'FPT', 'T+2')], { portfolios, writer: 'primary', complete: async () => ({ ok: false, reason: 'timeout' }) });
    const reply = await ask('Danh mục của tôi và dải T+2 FPT');
    expect(calls.complete).toHaveLength(0);
    expect(reply.draftSource).toBe('composed');
  });
});

describe('tool switches and multi-part answers', () => {
  it('"Hôm nay HPG có tin gì mới, và danh mục của tôi lãi lỗ thế nào?" → two parts; one failing tool keeps the other', async () => {
    const portfolios = { snapshot: async () => snapshot([pos('FPT')], { market_value: 5_270_000, cost_basis: 5_000_000, unrealized_pnl: 270_000, realized_pnl: 0 }) };
    const reply = await bot([row('news', 'HPG'), row('portfolio')], { market: fixtureMarket({ broken: true }), portfolios }).ask('Hôm nay HPG có tin gì mới, và danh mục của tôi lãi lỗ thế nào?');
    expect(parts(reply)).toEqual(['news|HPG|unavailable|error', 'portfolio||served|']);
  });
  it('a group switched off answers "tool off" and the rest still run', async () => {
    const reply = await bot([row('news', 'HPG'), row('forecast', 'FPT', 'T+2')], { toolsOff: new Set(['news']) }).ask('Tin HPG và dải T+2 FPT');
    expect(parts(reply)).toEqual(['news|HPG|unavailable|disabled', 'forecast|FPT|served|']);
  });
});
