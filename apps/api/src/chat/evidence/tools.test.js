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

describe('market.quotes (fx): Vietcombank reference rates', async () => {
  const { readFileSync } = await import('node:fs');
  const { createVcbFx, parseVcbFx, vcbTime } = await import('./tools.js');
  const xml = readFileSync(new URL('./fixtures/vcb-fx-2026-12-04.xml', import.meta.url), 'utf8');
  it('parses the feed: codes, cash/transfer/sell, "-" as missing, the feed time in Vietnam time', () => {
    const items = parseVcbFx(xml);
    expect(items.length).toBe(20);
    const usd = items.find((q) => q.type === 'USD');
    expect(typeof usd.buy).toBe('number');
    expect(usd.sell).toBeGreaterThan(usd.buy);
    expect(items.find((q) => q.type === 'DKK').buy).toBeNull();
    expect(vcbTime('12/4/2026 1:39:57 PM')).toBe('2026-12-04T06:39:57.000Z');
    expect(() => parseVcbFx('<html>maintenance</html>')).toThrow(/unexpected format/);
  });
  it('one request per 5 minutes at most; a failed refresh keeps the last copy; no copy → error', async () => {
    let calls = 0; let clock = 0; let fail = false;
    const fetch = async () => { calls += 1; if (fail) throw new Error('down'); return { ok: true, text: async () => xml }; };
    const fx = createVcbFx({ fetch, now: () => clock });
    await Promise.all([fx.fx(), fx.fx(), fx.fx()]);
    clock = 4 * 60_000; await fx.fx();
    expect(calls).toBe(1);
    clock = 6 * 60_000; fail = true;
    expect((await fx.fx()).items.length).toBe(20);
    expect(calls).toBe(2);
    await expect(createVcbFx({ fetch: async () => { throw new Error('down'); } }).fx()).rejects.toThrow('down');
  });
  it('"Tỷ giá đô la Mỹ và euro hôm nay?" → those two, with the source note; every number sourced', async () => {
    const quotes = { fx: async () => ({ source: 'vietcombank', sourceLabel: 'Tỷ giá Vietcombank', note: 'Tỷ giá Vietcombank chỉ mang tính tham khảo (theo ghi chú của nguồn); giao dịch thực tế theo niêm yết tại ngân hàng.', items: parseVcbFx(xml) }) };
    const reply = await bot([row('market', null, null, 'FX')], { quotes }).ask('Tỷ giá đô la Mỹ và euro hôm nay?');
    expect(parts(reply)).toEqual(['quote||served|']);
    expect(reply.content).toMatch(/^USD – US DOLLAR \(VND\/USD\): mua tiền mặt [\d.]+,\d+ đ, mua chuyển khoản [\d.]+,\d+ đ, bán [\d.]+,\d+ đ, cập nhật 13:39 04\/12\/2026; EUR/);
    expect(reply.content).not.toMatch(/JPY|GBP/);
    expect(reply.content).toContain('chỉ mang tính tham khảo');
    expect(reply.unsourced).toEqual([]);
    const plain = await bot([row('market', null, null, 'FX')], { quotes }).ask('Tỷ giá hôm nay thế nào?');
    expect(plain.content).toMatch(/USD[\s\S]*EUR[\s\S]*JPY[\s\S]*CNY[\s\S]*GBP/);
  });
  it('fx switched off or not configured: said so, no number', async () => {
    const reply = await bot([row('market', null, null, 'FX')]).ask('Tỷ giá USD?');
    expect(parts(reply)).toEqual(['quote||unavailable|no_provider']);
    const off = await bot([row('market', null, null, 'FX')], { quotes: { fx: async () => ({}) }, toolsOff: new Set(['fx']) }).ask('Tỷ giá USD?');
    expect(parts(off)).toEqual(['quote||unavailable|disabled']);
  });
});

describe('State Bank central rate and interbank rates', async () => {
  const { readFileSync } = await import('node:fs');
  const { parseSbvCentral, createSbvCentral, parseVcbFx } = await import('./tools.js');
  const page = readFileSync(new URL('./fixtures/sbv-tygia-2026-12-04.html', import.meta.url), 'utf8');
  const xml = readFileSync(new URL('./fixtures/vcb-fx-2026-12-04.xml', import.meta.url), 'utf8');
  it('parses the central USD rate with its document and date from the SBV page', () => {
    expect(parseSbvCentral(page)).toEqual({ value: 25700, document: '501/TB-NHNN', date: '2026-12-04' });
    expect(() => parseSbvCentral('<table><tr><td>x</td></tr></table>')).toThrow(/unexpected format/);
  });
  it('reads the SBV page at most once an hour', async () => {
    let calls = 0; let clock = 0;
    const c = createSbvCentral({ fetch: async () => { calls += 1; return { ok: true, text: async () => page }; }, now: () => clock });
    await c.central(); clock = 59 * 60_000; await c.central();
    expect(calls).toBe(1);
  });
  it('USD answer adds the central rate with its document; the composed answer passes the checks', async () => {
    const quotes = { fx: async () => ({ source: 'vietcombank', sourceLabel: 'Tỷ giá Vietcombank', items: parseVcbFx(xml) }), central: async () => parseSbvCentral(page) };
    const reply = await bot([row('market', null, null, 'FX')], { quotes }).ask('Tỷ giá USD hôm nay?');
    expect(reply.content).toContain('Tỷ giá trung tâm của Ngân hàng Nhà nước ngày 4/12/2026 (văn bản 501/TB-NHNN): 25.700 đ/USD.');
    expect(reply.citations.map((c) => c.url)).toContain('https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1');
    expect(reply.unsourced).toEqual([]);
    expect(reply.draftSource).toBe('composed');
  });
  it('interbank rates from the market summary, with what has no source said plainly', async () => {
    const market = fixtureMarket();
    market.summary = async () => ({ indices: [], interbank: { date: '2026-12-02', onRate: 4, w1Rate: 4.65 } });
    const reply = await bot([row('market', null, null, 'RATES')], { market }).ask('Lãi suất liên ngân hàng hôm nay?');
    expect(reply.content).toContain('Lãi suất liên ngân hàng VND phiên 2/12/2026: qua đêm 4%/năm, kỳ hạn 1 tuần 4,65%/năm.');
    expect(reply.content).toContain('Lãi suất tiền gửi, cho vay của từng ngân hàng và lãi suất điều hành chưa có nguồn trong hệ thống.');
    const none = await bot([row('market', null, null, 'RATES')]).ask('Lãi suất tiết kiệm Vietcombank?');
    expect(parts(none)).toEqual(['rates||unavailable|no_rates']);
  });
});

describe('gold: SJC price service', async () => {
  const { readFileSync } = await import('node:fs');
  const { parseSjcGold, createSjcGold } = await import('./tools.js');
  const body = readFileSync(new URL('./fixtures/sjc-gold-2026-12-04.json', import.meta.url), 'utf8');
  it('groups branches with the same price; the day of the prices; bad payload refused', () => {
    const items = parseSjcGold(body);
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items[0]).toMatchObject({ currency: 'VND', unit: 'lượng', updatedAt: '2026-12-04', updatedUnit: 'date' });
    expect(items[0].sell).toBeGreaterThan(items[0].buy);
    expect(() => parseSjcGold({ success: false })).toThrow(/unexpected format/);
  });
  it('one request per 10 minutes; the answer says the source and the day, every number sourced', async () => {
    let calls = 0;
    const sjc = createSjcGold({ fetch: async () => { calls += 1; return { ok: true, text: async () => body }; }, now: () => Date.parse('2026-12-04T03:00:00Z') });
    await sjc.gold(); await sjc.gold();
    expect(calls).toBe(1);
    const reply = await bot([row('market', null, null, 'GOLD')], { quotes: { gold: sjc.gold } }).ask('Giá vàng hôm nay ra sao?');
    expect(reply.content).toMatch(/^Vàng SJC 1L, 10L, 1KG \(.+\) \(VND\/lượng\): mua 131\.500\.000 đ, bán 135\.500\.000 đ, cập nhật 4\/12\/2026/);
    expect(reply.content).toContain('nguồn chỉ ghi ngày, không ghi giờ cập nhật');
    expect(reply.unsourced).toEqual([]);
  });
});
