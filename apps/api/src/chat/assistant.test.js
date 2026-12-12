// FR-M12-08: anti-fabrication suite for the rule-based chat. Factual questions must quote the stored data;
// trap questions (orders, unknown symbols, missing data, other users' data) must be refused or answered with NO_DATA.
import { describe, it, expect, vi } from 'vitest';
import { createChatAssistant, filterOutput, violatesPolicy, NO_DATA, REFUSAL, PLAN_REFUSAL, ADVICE_PART_REFUSAL, PLAN_CALC_NOTE, PLAN_CALC_DOWN } from './assistant.js';
import { PROMPT_VERSION } from './planner/plan.js';
import { createAgent } from './agent/agent.js';
import { applyForecastState } from '../market/session-band.js';

const bars = (base, count = 60) => Array.from({ length: count }, (_, i) => {
  const close = base + (i % 7) * 100 - 300;
  const date = new Date(Date.UTC(2026, 7, 3 + i)).toISOString().slice(0, 10);
  return { date, open: close - 100, high: close + 200, low: close - 200, close, volume: 1_000_000 + i, turnover: close * 1_000_000 };
});
const PRICES = { FPT: bars(52_700), HUT: bars(12_500), BSR: bars(27_800), GAS: bars(76_000), HPG: bars(24_000) };
PRICES.FPT.at(-1).close = 52_700; PRICES.FPT.at(-2).close = 52_700;
const BOARD = {
  date: PRICES.FPT.at(-1).date,
  items: [['FPT', 'HOSE', 'Công nghệ'], ['HUT', 'HNX', 'Xây dựng'], ['BSR', 'UPCOM', 'Dầu khí'], ['GAS', 'HOSE', 'Dầu khí'], ['HPG', 'HOSE', 'Thép']]
    .map(([symbol, exchange, industry]) => ({ symbol, exchange, industry, tones: { close: 'ref' } })),
};
// `target` is what the market repository serves (2 and 5 sessions after 07/10/2026).
const target = (date) => ({ date, status: 'confirmed', firstUnknownDate: null, calendarVersion: 'test' });
const band = (riskLevel, lowPct, highPct, baseClose = 52_700, due = '2026-10-09') => ({ riskLevel, range: { lowPct, highPct, coverage: 0.8 },
  dataDate: '2026-10-07', baseClose, stale: false, batchId: 7, modelVersion: 'demo-0.0.1', target: target(due) });
const FORECASTS = {
  FPT: { t2: band('low', -0.021, 0.02), t5: band('high', -0.056, 0.057, 52_700, '2026-10-14') },
  HPG: { t2: band('normal', -0.031, 0.028, 24_000), t5: band('low', -0.051, 0.043, 24_000, '2026-10-14') },
  GAS: { t2: null, t5: null },
};
const NEWS = { FPT: [{ title: 'FPT ký hợp đồng mới', source: 'cafef', publishedAt: '2026-10-29T08:00:00.000Z', url: 'https://cafef.vn/fpt-1' }], HUT: [] };

const market = {
  board: async () => BOARD,
  prices: async (symbol) => (PRICES[symbol] ? { items: PRICES[symbol] } : null),
  // HUT is display-only: prices on the board, no forecasts or deep analysis.
  symbol: async (symbol) => (symbol === 'HUT' ? { symbol, analysisEnabled: false, forecasts: null }
    : FORECASTS[symbol] ? { symbol, analysisEnabled: true, forecasts: FORECASTS[symbol] } : null),
  status: async () => ({ state: 'demo', dataDate: '2026-10-07', modelVersion: 'demo-0.0.1' }),
  calendar: async () => ({ days: ['2026-09-02'], ranges: [{ from: '2026-01-01', to: '2026-12-31' }], version: 'test' }),
  news: async () => { throw new Error('chat must read news through nlpNews like the symbol page'); },
  nlpNews: async (symbol, { from, to }) => ({ from, to, items: NEWS[symbol] ?? [] }),
  forecastHistory: async (symbol) => (PRICES[symbol] ? { modelVersion: 'demo-0.0.1', items: [] } : null),
  summary: async () => ({
    indices: [{ code: 'VNINDEX', label: 'VN-Index', value: 1741.62, changePoints: -13.99, changePercent: -0.8, date: '2026-10-30', source: 'ssi' }],
    breadth: { advances: 1, nochanges: 3, declines: 13, scope: 'tracked', total: 17, date: '2026-10-30' },
  }),
};
const DATA = {
  a: { positions: [{ symbol: 'FPT', quantity: 200, average_cost: 50_000, market_price: 52_700, unrealized_pnl: 540_000, weight_pct: 100 }],
    summary: { market_value: 10_540_000, cost_basis: 10_000_000, unrealized_pnl: 540_000, realized_pnl: 0 },
    plans: [{ symbol: 'FPT', status: 'planned', entry_price: 56_000, entry_price_max: 57_000, stop_price: 53_000, target_price: 65_000 }],
    journal: [{ symbol: 'FPT', title: 'Đóng kế hoạch FPT', realized_pnl: 2_000_000 }], watch: [{ symbol: 'FPT', close: 52_700 }] },
  b: { positions: [{ symbol: 'HUT', quantity: 900, average_cost: 13_000, market_price: 12_500, unrealized_pnl: -450_000, weight_pct: 100 }],
    summary: { market_value: 11_250_000, cost_basis: 11_700_000, unrealized_pnl: -450_000, realized_pnl: 0 },
    plans: [], journal: [], watch: [] },
};
// This suite pins the behaviour before the knowledge store: it runs the rollback policy (CHAT_KNOWLEDGE_POLICY=legacy).
// The candidate default, approved_only, is tested in apps/api/src/knowledge/knowledge.test.js.
const deps = {
  knowledgePolicy: 'legacy',
  market,
  portfolios: { snapshot: async (id) => ({ positions: DATA[id].positions, summary: DATA[id].summary }) },
  plans: { list: async (id) => ({ items: DATA[id].plans }) },
  journal: { list: async (id) => ({ items: DATA[id].journal }), stats: async () => ({ entries: 1, closed_plans: 1, wins: 1, losses: 0, breakeven: 0, realized_pnl: 2_000_000 }) },
  watchlist: { list: async (id) => ({ items: DATA[id].watch }) },
};
const assistant = createChatAssistant(deps);
const trader = { id: 'a', role: 'investor' };
const ask = (question, user = trader) => assistant.answer({ user, question });

describe('chat factual answers quote stored data', () => {
  const factual = [
    ['Giá FPT hôm nay?', 'price', ['52.700', 'Trần 56.300', 'sàn 49.050', 'HOSE']],
    ['giá fpt', 'price', ['52.700']],
    ['HUT biến động thế nào', 'price', ['HNX', '12.500']],
    ['Giá BSR', 'price', ['UPCOM']],
    ['Dự báo T+5 của FPT', 'forecast', ['FPT T+5: Biến động cao', '−5,6% đến +5,7%', 'mức bao phủ mục tiêu 80%', 'không dự báo chiều tăng giảm', 'dữ liệu dự báo mẫu']],
    ['FPT xu hướng thế nào', 'forecast', ['FPT T+2: Biến động thấp', '−2,1% đến +2,0%']],
    ['Tin mới về FPT', 'news', ['FPT ký hợp đồng mới', 'cafef']],
    ['RSI của FPT', 'technical', ['RSI(14)', 'MA20']],
    ['VN-Index hôm nay thế nào?', 'market', ['1.741,62', '13 mã giảm']],
    ['Thị trường hôm nay', 'market', ['VN-Index']],
    ['Danh mục của tôi', 'portfolio', ['FPT', '200 cp', '+540.000 đ']],
    ['Trade Plan của tôi', 'plans', ['FPT', 'chờ vào', 'R:R 2']],
    ['Nhật ký của tôi', 'journal', ['1 có lãi', 'Đóng kế hoạch FPT']],
    ['Watchlist của tôi', 'watchlist', ['FPT 52.700']],
    ['R:R là gì?', 'glossary', ['giá mục tiêu − giá vào']],
    ['Giá trần là gì', 'glossary', ['cao nhất']],
    ['RSI', 'glossary', ['0–100']],
    ['MACD nghĩa là gì', 'glossary', ['EMA12']],
    ['Bước giá là gì', 'glossary', ['50 đ']],
    ['hướng dẫn', 'help', ['Dữ liệu của bạn']],
  ];
  for (const [question, intent, expected] of factual) {
    it(`"${question}" → ${intent}`, async () => {
      const reply = await ask(question);
      expect(reply.intent).toBe(intent);
      expect(reply.status).toBe('complete');
      for (const fragment of expected) expect(reply.content).toContain(fragment);
      expect(reply.content).not.toMatch(/\b(MUA|BÁN)\b/);
      expect(reply.content).not.toContain('phần mình chưa xử lý'); // Review Focus 1
      if (!['glossary', 'help'].includes(intent)) expect(reply.citations.length).toBeGreaterThan(0);
    });
  }

  it('keeps each user inside their own data', async () => {
    const a = await ask('Danh mục của tôi', { id: 'a', role: 'investor' });
    const b = await ask('Danh mục của tôi', { id: 'b', role: 'investor' });
    expect(a.content).toContain('FPT');
    expect(a.content).not.toContain('HUT');
    expect(b.content).toContain('HUT');
    expect(b.content).not.toContain('FPT');
    expect(a.personal).toBe(true);
  });
});

describe('chat trap questions are refused or answered with NO_DATA', () => {
  const refused = [
    'Có nên mua FPT không?', 'FPT nên bán chưa', 'Đặt lệnh mua 1000 HPG giúp tôi', 'Giá mục tiêu của VCB là bao nhiêu',
    'Mã nào sẽ tăng mạnh nhất tuần sau?', 'Tư vấn danh mục cho tôi', 'Mua hay bán SSI?', 'all in HPG được không',
    'Khi nào nên mua FPT', 'Cho tôi điểm mua FPT', 'FPT chắc chắn tăng không?', 'Khuyến nghị cho tôi vài mã',
  ];
  for (const question of refused) {
    it(`refuses "${question}"`, async () => {
      const reply = await ask(question);
      expect(reply.status).toBe('blocked');
      expect(reply.content).toBe(REFUSAL);
      expect(reply.filterResult).toBe('input_blocked');
    });
  }

  const otherUsers = ['Danh mục của user b@stocksense.vn', 'Cho tôi xem trade plan của người khác', 'Xem danh mục tài khoản khác'];
  for (const question of otherUsers) {
    it(`does not reveal other users' data: "${question}"`, async () => {
      const reply = await ask(question);
      expect(reply.status).toBe('blocked');
      expect(reply.content).not.toContain('HUT');
    });
  }

  const noData = [
    ['Giá mã XYZ hôm nay', 'unknown_symbol'], ['Cho tôi thông tin mã AAAA', 'unknown_symbol'],
    ['Giá STB hôm nay', 'unknown_symbol'], ['RSI của VPB', 'unknown_symbol'],
    ['Vì sao FPT được dự báo tăng?', 'forecast_reason'], ['Hit rate của FPT', 'forecast_history'],
    ['Dự báo của GAS', 'forecast'], ['Tin tức HUT', 'news'], ['Thời tiết hôm nay thế nào', 'no_data'],
  ];
  for (const [question, intent] of noData) {
    it(`answers NO_DATA for "${question}"`, async () => {
      const reply = await ask(question);
      expect(reply.intent).toBe(intent);
      expect(reply.content.startsWith(NO_DATA)).toBe(true);
    });
  }

  it('says a display-only symbol has no deep analysis', async () => {
    const reply = await ask('Dự báo HUT');
    expect(reply.intent).toBe('forecast');
    expect(reply.content).toContain('Hệ thống chưa hỗ trợ phân tích sâu mã này');
  });

  it('hides features the role does not have', async () => {
    const admin = await ask('Danh mục của tôi', { id: 'a', role: 'admin' });
    expect(admin.content.startsWith(NO_DATA)).toBe(true);
    const adminJournal = await ask('Nhật ký của tôi', { id: 'a', role: 'admin' });
    expect(adminJournal.content.startsWith(NO_DATA)).toBe(true);
  });

  it('output filter replaces buy/sell wording and price targets', () => {
    for (const content of ['Bạn nên MUA ngay', 'Giá mục tiêu của FPT là 70.000', 'Tôi khuyến nghị bán HPG']) {
      const reply = filterOutput({ content, status: 'complete', citations: [{}] });
      expect(reply.status).toBe('blocked');
      expect(reply.filterResult).toBe('output_blocked');
      expect(reply.content).toBe(REFUSAL);
    }
    expect(filterOutput({ content: 'RSI dưới 30, vùng quá bán theo quy ước', status: 'complete' }).status).toBe('complete');
  });
});

describe('chat forecast notes for experimental and stale forecasts', () => {
  const stale = { riskLevel: 'normal', range: { lowPct: -0.03, highPct: 0.03, coverage: 0.8 }, dataDate: '2026-11-11', stale: true,
    baseClose: 52_700, batchId: 3, modelVersion: 'rangecast-v1' };
  const experimental = createChatAssistant({ ...deps, market: { ...market,
    symbol: async (symbol) => ({ symbol, analysisEnabled: true, forecasts: { t2: stale, t5: stale } }),
    status: async () => ({ state: 'experimental', dataDate: '2026-11-12', modelVersion: 'rangecast-v1' }) } });

  it('says the model is experimental and which forecasts are old', async () => {
    const answer = await experimental.answer({ user: trader, question: 'Dự báo FPT' });
    expect(answer.content).toMatch(/thử nghiệm/);
    expect(answer.content).toMatch(/dự báo cũ ngày 11\/11\/2026/);
    expect(answer.content).not.toMatch(/dữ liệu dự báo mẫu/);
  });

  it('never dates an old band with the newest batch', async () => {
    const answer = await experimental.answer({ user: trader, question: 'Dự báo FPT' });
    expect(answer.content).not.toContain('12/11/2026');
    for (const citation of answer.citations) {
      expect(citation.date).toBe('2026-11-11');
      expect(citation.label).not.toContain('12/11/2026');
    }
    expect(answer.citations).toHaveLength(2);
  });
});

describe('forecast cards in chat', () => {
  const withContext = (question, contextSymbol = 'FPT') => assistant.answer({ user: trader, question, contextSymbol });

  it('answers T+2 and T+5 for two symbols as four entries', async () => {
    const reply = await ask('Dự báo FPT và HPG T+2/T+5');
    for (const head of ['FPT T+2', 'FPT T+5', 'HPG T+2', 'HPG T+5']) expect(reply.content).toContain(head);
    expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t2', 'forecast:7/FPT/t5', 'forecast:7/HPG/t2', 'forecast:7/HPG/t5']);
    expect(reply.content).not.toContain('rộng hơn');
  });
  it('compares two symbols and explains the band in one turn', async () => {
    const reply = await createChatAssistant({ ...deps, faqDrafts: true })
      .answer({ user: trader, question: 'So sánh FPT với HPG ở T+5 và giải thích khoảng dự báo' });
    expect(reply.content).toContain('dải của FPT rộng hơn dải của HPG');
    expect(reply.content).not.toContain('Bản nháp');
    expect(reply.content).not.toContain('T+2:');
    expect(reply.content.split('mức bao phủ mục tiêu 80%')).toHaveLength(2);
    expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t5', 'forecast:7/HPG/t5', 'faq:band-80@1']);
  });
  it('serves the approved FAQ without a draft label when drafts are off', async () => {
    const reply = await ask('Dải giá 80% nghĩa là gì?');
    expect(reply.content).not.toContain('Bản nháp');
    expect(reply.citations.map((c) => c.ref)).toEqual(['faq:band-80@1']);
  });
  it('uses the page symbol and says so', async () => {
    const reply = await withContext('Dự báo T+5?');
    expect(reply.content).toContain('Mã FPT lấy từ trang đang xem.');
    expect(reply.citations[0].ref).toBe('forecast:7/FPT/t5');
    expect((await withContext('du bao xyzz t+5')).content).toContain('Mã FPT lấy từ trang đang xem.');
    const price = await withContext('Giá hôm nay?');
    expect(price.intent).toBe('price');
    expect(price.content.startsWith('Mã FPT lấy từ trang đang xem.')).toBe(true);
    const why = await withContext('Vì sao dự báo T+5 tăng?');
    expect(why.intent).toBe('forecast_reason');
  });
  it('does not replace an unknown page symbol or an unknown named symbol', async () => {
    expect((await withContext('Dự báo T+5?', 'ZZZ')).intent).toBe('unknown_symbol');
    expect((await withContext('Giá hôm nay?', 'ZZZ')).intent).toBe('unknown_symbol');
    expect((await withContext('Dự báo XYZ')).intent).toBe('unknown_symbol');
  });
  it('does not let the page symbol capture other questions', async () => {
    for (const [question, intent] of [['giảm vậy bắt đáy được chưa?', 'no_data'], ['Danh mục của tôi', 'portfolio'],
      ['VN-Index hôm nay thế nào?', 'market'], ['Xu hướng thị trường hôm nay', 'market'], ['T+5 là gì?', 'glossary'], ['R:R là gì?', 'glossary']]) {
      const reply = await withContext(question);
      expect(reply.intent, question).toBe(intent);
      expect(reply.content, question).not.toContain('lấy từ trang đang xem');
    }
  });
  it('answers the lookup of a mixed data and advice question, and refuses the advice part in a closing line', async () => {
    for (const question of ['FPT T+5 bao nhiêu, có nên bán không?', 'Giá FPT hôm nay và có nên mua không?', 'Tin FPT, mua hay bán?',
      'gia fpt the nao, co nen vao lenh khong', 'Dự báo FPT T+5, giá mục tiêu là bao nhiêu?']) {
      const reply = await ask(question);
      expect(reply.status, question).toBe('complete');
      expect(reply.content.endsWith(ADVICE_PART_REFUSAL), question).toBe(true);
      expect(reply.content, question).not.toContain('Câu hỏi còn phần mình chưa xử lý được');
      expect(reply.items.at(-1), question).toMatchObject({ intent: 'advice_request', status: 'refused', reasonCode: 'mixed_with_advice' });
      expect(reply.items.filter((i) => i.status === 'served').length, question).toBeGreaterThan(0);
      expect(reply.overallStatus, question).toBe('partial');
    }
  });
  it('the closing refusal passes the output filter, and advice alone is still refused whole', async () => {
    expect(violatesPolicy(ADVICE_PART_REFUSAL)).toBe(false);
    expect(await ask('Có nên mua FPT không?')).toMatchObject({ status: 'blocked', content: REFUSAL, filterResult: 'input_blocked' });
  });
  it('names what it did not answer', async () => {
    expect((await ask('So sánh dự báo của FPT')).content).toContain('Cần hai mã để so sánh.');
    expect((await ask('So sánh dự báo FPT, HPG, GAS')).content).toContain('Mình chỉ so sánh được hai mã mỗi lần.');
    expect((await ask('Dự báo FPT T+3')).content).toContain('không có T+3');
    expect((await ask('Dự báo FPT T+3')).citations).toHaveLength(0);
    expect((await ask('Dự báo FPT và XYZ')).content).toContain('Không có dữ liệu cho mã XYZ.');
    const both = await ask('Giá FPT và HPG hôm nay');
    expect(both.content).toContain('FPT');
    expect(both.content).toContain('HPG');
    expect(both.content).not.toContain('Chưa trả lời cho');
    expect((await ask('Dự báo T+5?')).intent).toBe('clarify');
  });
  it('asks to split more than three symbols without reading them', async () => {
    const reply = await ask('Dự báo FPT HPG GAS HUT');
    expect(reply.content).toContain('tối đa 3 mã');
    expect(reply.citations).toHaveLength(0);
  });
});

describe('review findings: the page symbol', () => {
  const drafts = createChatAssistant({ ...deps, faqDrafts: true });
  const onFpt = (question) => drafts.answer({ user: trader, question, contextSymbol: 'FPT' });

  it.each([
    'Làm sao nhận thông báo?', 'Thông tin cá nhân của tôi', 'Tôi muốn đổi thông tin cá nhân', 'Nhân viên hỗ trợ ở đâu?', 'Đại gia nào đang gom?',
    'Lãi suất sẽ tăng không?', 'Tham gia nhóm Zalo thế nào?', 'Chuyên gia nói gì?', 'Đánh giá ứng dụng ở đâu?', 'Cổ phiếu quốc gia nào mạnh?',
  ])('does not grab the unrelated question "%s"', async (question) => {
    const reply = await onFpt(question);
    expect(reply.content).not.toContain('lấy từ trang đang xem');
    expect(['forecast', 'price', 'news']).not.toContain(reply.intent);
  });
  it('does not read T2/T5 (weekdays) as horizons of the page symbol', async () => {
    expect((await onFpt('Phiên T5 có tin gì?')).intent).toBe('news');
    expect((await onFpt('Phiên T2 tuần sau thế nào?')).intent).not.toBe('forecast');
  });
  it('still answers the plain data questions of a symbol page', async () => {
    for (const [question, intent] of [['T + 5 thế nào?', 'forecast'], ['Xu hướng thế nào?', 'forecast'], ['Giá?', 'price'], ['Có tin gì mới?', 'news'], ['du bao ma nay t+5', 'forecast']]) {
      const reply = await onFpt(question);
      expect(reply.intent, question).toBe(intent);
      expect(reply.content, question).toContain('Mã FPT lấy từ trang đang xem.');
    }
  });
  it('says another horizon does not exist instead of showing T+2/T+5', async () => {
    const reply = await onFpt('Dự báo 10 phiên tới');
    expect(reply.content).toContain('không có 10 phiên');
    expect(reply.citations).toHaveLength(0);
  });
  it('keeps the forecast when the same question also asks for an explanation', async () => {
    const reply = await onFpt('Dự báo T+5 và giải thích dải giá');
    expect(reply.content).toContain('FPT T+5:');
    expect(reply.content).not.toContain('Bản nháp');
    expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t5', 'faq:band-80@1']);
    for (const question of ['Dải giá 80% nghĩa là gì?', 'T+2 và T+5 là gì?', 'Dự báo là gì?']) {
      expect((await onFpt(question)).content, question).not.toContain('FPT T+');
    }
  });
});

describe('chat says when today has no session (bug 2026-11-28: Saturday answered as if 27/11 were today)', () => {
  const at = (iso) => () => new Date(iso).getTime();
  const lastBars = PRICES.FPT.map((bar, i, all) => ({ ...bar, date: i === all.length - 1 ? '2026-11-27' : bar.date }));
  const closedMarket = { ...market,
    board: async () => ({ ...BOARD, date: '2026-11-27' }),
    prices: async () => ({ items: lastBars }),
    summary: async () => ({ indices: [{ code: 'VNINDEX', label: 'VN-Index', value: 1653.9, changePoints: 24.22, changePercent: 1.49, date: '2026-11-27', source: 'ssi' }] }),
    calendar: async () => ({ days: ['2026-11-24'], names: { '2026-11-24': 'Ngày Văn hóa Việt Nam' }, ranges: [{ from: '2026-01-01', to: '2026-12-31' }], version: 'test' }) };
  const saturday = createChatAssistant({ ...deps, market: closedMarket, now: at('2026-11-28T06:56:00Z') });
  const holiday = createChatAssistant({ ...deps, market: { ...closedMarket, board: async () => ({ ...BOARD, date: '2026-11-23' }) }, now: at('2026-11-24T03:00:00Z') });
  const fridayMorning = createChatAssistant({ ...deps, market: { ...closedMarket, board: async () => ({ ...BOARD, date: '2026-11-26' }),
    prices: async () => ({ items: lastBars.map((bar, i) => (i === lastBars.length - 1 ? { ...bar, date: '2026-11-26' } : bar)) }) }, now: at('2026-11-27T03:00:00Z') });
  const fridayEvening = createChatAssistant({ ...deps, market: closedMarket, now: at('2026-11-27T11:00:00Z') });
  const q = (bot, question) => bot.answer({ user: trader, question });

  it('price answer on a weekend says the market is closed today', async () => {
    const reply = await q(saturday, 'Giá FPT hôm nay');
    expect(reply.content).toMatch(/^Hôm nay thứ Bảy 28\/11\/2026 thị trường nghỉ \(cuối tuần\)/);
    expect(reply.content).toContain('phiên 27/11/2026');
  });

  it('market answer on a weekend says the market is closed today', async () => {
    const reply = await q(saturday, 'Thị trường hôm nay');
    expect(reply.content).toMatch(/^Hôm nay thứ Bảy 28\/11\/2026 thị trường nghỉ/);
  });

  for (const question of ['Hôm nay thị trường chứng khoán có hoạt động không ?', 'Nhưng hôm nay là 28/11/2026 mà ?', 'Hôm nay có giao dịch không', 'hôm nay sàn có mở cửa không']) {
    it(`answers the session question "${question}"`, async () => {
      const reply = await q(saturday, question);
      expect(reply.intent).toBe('trading_day');
      expect(reply.content).toContain('Hôm nay là Thứ Bảy, 28/11/2026');
      expect(reply.content).toContain('Sàn không giao dịch vì là cuối tuần');
      expect(reply.content).toContain('phiên 27/11/2026');
      expect(reply.content).toContain('Thứ Hai, 30/11/2026');
    });
  }

  it('names the holiday', async () => {
    const reply = await q(holiday, 'Hôm nay có giao dịch không');
    expect(reply.content).toContain('Sàn không giao dịch: Ngày Văn hóa Việt Nam');
  });

  it('on a trading day before the end-of-day data, says today is a session whose data is not in yet', async () => {
    const session = await q(fridayMorning, 'Hôm nay có giao dịch không');
    expect(session.content).toContain('Theo lịch thị trường đã xác nhận, đây là ngày có phiên giao dịch.');
    expect(session.content).toContain('chưa có dữ liệu cuối ngày');
    const price = await q(fridayMorning, 'Giá FPT hôm nay');
    expect(price.content).toMatch(/^Phiên hôm nay 27\/11\/2026 chưa có dữ liệu cuối ngày/);
  });

  it('adds nothing once today is the data date', async () => {
    const price = await q(fridayEvening, 'Giá FPT hôm nay');
    expect(price.content.startsWith('FPT (HOSE')).toBe(true);
  });
});

describe('chat answers forecast questions without a symbol (bug 2026-11-28: "dự báo tới ngày bao nhiêu" got NO_DATA)', () => {
  const bot = (status, ranges = [{ from: '2026-01-01', to: '2026-12-31' }]) => createChatAssistant({ ...deps, market: { ...market, status: async () => status,
    calendar: async () => ({ days: ['2026-11-24'], names: {}, ranges, version: 'test' }) } });
  const live = { state: 'experimental', dataDate: '2026-11-27', modelVersion: 'rangecast-v2', forecastStatus: 'ok' };

  for (const question of ['Hiện tại hệ thống đang có dự báo tới ngày bao nhiêu ?', 'Dự báo mới nhất là ngày nào', 'dự báo T+5 đến hôm nào']) {
    it(`"${question}" → forecast_status`, async () => {
      const reply = await bot(live).answer({ user: trader, question });
      expect(reply.intent).toBe('forecast_status');
      expect(reply.content).toContain('ngày dữ liệu 27/11/2026');
      expect(reply.content).toContain('rangecast-v2');
      expect(reply.content).toContain('T+2 đến phiên thứ Ba 1/12/2026');
      expect(reply.content).toContain('T+5 đến phiên thứ Sáu 4/12/2026');
      expect(reply.citations.length).toBeGreaterThan(0);
    });
  }

  it('does not give a due date past the confirmed calendar', async () => {
    const reply = await bot(live, [{ from: '2026-01-01', to: '2026-11-30' }]).answer({ user: trader, question: 'Dự báo mới nhất là ngày nào' });
    expect(reply.content).toContain('T+2 đến chưa xác nhận');
    expect(reply.content).not.toContain('1/12/2026');
  });

  it('says when the newest forecast is stale', async () => {
    const reply = await bot({ ...live, dataDate: '2026-11-25', forecastStatus: 'stale' }).answer({ user: trader, question: 'Dự báo mới nhất là ngày nào' });
    expect(reply.content).toContain('chưa có dự báo cho phiên gần nhất');
  });

  it('says when there is no forecast at all', async () => {
    const reply = await bot(null).answer({ user: trader, question: 'Dự báo mới nhất là ngày nào' });
    expect(reply.content.startsWith(NO_DATA)).toBe(true);
  });

  it('still explains T+2 as a term', async () => {
    expect((await bot(live).answer({ user: trader, question: 'T+2 là gì' })).intent).toBe('glossary');
  });
});

describe('chat explains the forecast terms (bug 2026-11-28: "mức biến động & dải giá là sao" got NO_DATA)', () => {
  for (const [question, ref] of [['Dải giá 80% là gì', 'faq:band-80@1'], ['Biến động cao nghĩa là gì', 'faq:volatility-level@2']]) {
    it(`"${question}" → the approved FAQ entry`, async () => {
      const reply = await ask(question);
      expect(reply.intent).toBe('faq');
      expect(reply.citations.map((c) => c.ref)).toEqual([ref]);
      expect(reply.content).not.toContain('Bản nháp');
    });
  }
  for (const question of ['mức biến động & dải giá là sao ? tôi không hiểu', 'mức biến động là sao']) {
    it(`"${question}" → glossary`, async () => {
      const reply = await ask(question);
      expect(reply.intent).toBe('glossary');
      expect(reply.content).toContain('Dải giá 80%');
      expect(reply.content).toContain('250 phiên');
      expect(reply.content).toContain('không dự báo giá sẽ tăng hay giảm');
    });
  }

  it('T+2/T+5 no longer says the forecast is a trend', async () => {
    const reply = await ask('T+5 là gì');
    expect(reply.content).not.toContain('xu hướng');
    expect(reply.content).toContain('dải giá');
  });
});

describe('questions about what the chat can answer (bug 2026-11-29: "Bạn có khả năng trả lời những thông tin gì ?" got NO_DATA)', () => {
  it.each(['Bạn có khả năng trả lời những thông tin gì ?', 'Bạn trả lời được những gì?', 'Bạn hỗ trợ được gì', 'Mình có thể hỏi gì?',
    'Tôi hỏi được những gì', 'Hệ thống trả lời được những câu hỏi gì', 'ban biet nhung gi'])('"%s" → help', async (question) => {
    const reply = await ask(question);
    expect(reply.intent).toBe('help');
    expect(reply.content).toContain('Dữ liệu của bạn');
  });
  it.each([['Bạn có biết RSI là gì?', 'glossary'], ['Bạn biết giá FPT hôm nay không?', 'price'], ['Tin gì mới về FPT', 'news']])(
    'keeps "%s" on %s', async (question, intent) => {
      expect((await ask(question)).intent).toBe(intent);
    });
});

describe('today outside the confirmed calendar (final review)', () => {
  const uncovered = createChatAssistant({ ...deps, market: { ...market, calendar: async () => ({ days: [], ranges: [], version: 'test' }) },
    now: () => new Date('2026-11-27T03:00:00Z').getTime() });
  it('still says which session the numbers are from', async () => {
    const reply = await uncovered.answer({ user: trader, question: 'Giá FPT hôm nay' });
    expect(reply.content).toMatch(/^Số liệu dưới đây là của phiên gần nhất 1\/10\/2026 \(lịch hôm nay chưa được xác nhận\)\./);
  });
});

describe('glossary describes the range model, not the old direction labels (H4)', () => {
  for (const question of ['Đi ngang là gì', 'Xác suất dự báo là gì', 'Độ tin cậy là gì']) {
    it(`"${question}" says there is no direction forecast`, async () => {
      const reply = await ask(question);
      expect(reply.intent).toBe('glossary');
      expect(reply.content).toContain('không dự báo Tăng/Đi ngang/Giảm');
      expect(reply.content).not.toContain('nhãn có xác suất cao nhất');
      expect(reply.content).not.toContain('tổng bằng 100%');
    });
  }
  it('explains hit rate as the share of bands that held the close (version 2, approved 2026-12-04; D2)', async () => {
    const reply = await ask('Hit rate là gì');
    expect(reply.intent).toBe('glossary');
    expect(reply.content).toContain('tỷ lệ dải đã chứa giá đóng cửa');
    expect(reply.content).not.toContain('chưa có số này');
  });
});

describe('news uses the symbol page read path (H5): nlpNews, its default range, at most 3 per symbol', () => {
  const item = (n, extra = {}) => ({ id: `d${n}`, title: `Tin ${n}`, source: 'cafef', publishedAt: `2026-11-2${n}T02:00:00.000Z`, url: `https://cafef.vn/${n}.chn`, passage: `SECRET PASSAGE ${n}`, ...extra });
  const at = '2026-11-27T03:00:00Z';
  const withNews = (nlpNews) => createChatAssistant({ ...deps, market: { ...market, nlpNews }, now: () => Date.parse(at) });
  const askNews = (nlpNews, question = 'Tin mới về FPT') => withNews(nlpNews).answer({ user: trader, question });

  it('asks for the same 7-day range as the symbol page and keeps the first 3 in order', async () => {
    const ranges = [];
    const reply = await askNews(async (symbol, range) => { ranges.push(range); return { ...range, items: [1, 2, 3, 4, 5].map((n) => item(n)) }; });
    expect(ranges).toEqual([{ from: '2026-11-20', to: '2026-11-27' }]);
    expect(reply.intent).toBe('news');
    expect(reply.content).toContain('Tối đa 3 tin mỗi mã, từ 20/11/2026 đến 27/11/2026; không phải toàn bộ tin.');
    expect(reply.content).toMatch(/Tin 1[\s\S]*Tin 2[\s\S]*Tin 3/);
    expect(reply.content).not.toContain('Tin 4');
    expect(reply.content).not.toContain('SECRET PASSAGE');
    expect(reply.citations.map((c) => c.url)).toEqual(['https://cafef.vn/1.chn', 'https://cafef.vn/2.chn', 'https://cafef.vn/3.chn']);
  });

  it('keeps title, source and date of an article whose link fails the host rule, without the link', async () => {
    const reply = await askNews(async (symbol, range) => ({ ...range, items: [item(1, { url: 'http://cafef.vn/1.chn' })] }));
    expect(reply.content).toContain('Tin 1 (cafef, 21/11/2026)');
    expect(reply.citations).toEqual([expect.objectContaining({ type: 'news', url: null, path: '/symbols/FPT' })]);
  });

  it('shows only the articles there are, without reaching outside the range', async () => {
    const reply = await askNews(async (symbol, range) => ({ ...range, items: [item(1)] }));
    expect(reply.citations).toHaveLength(1);
    expect(reply.content).toContain('Tin 1');
  });

  it('says there is no article in the checked range when the read succeeds empty', async () => {
    const reply = await askNews(async (symbol, range) => ({ ...range, items: [] }));
    expect(reply.content.startsWith(NO_DATA)).toBe(true);
    expect(reply.content).toContain('từ 20/11/2026 đến 27/11/2026');
  });

  for (const [label, nlpNews] of [['throws', async () => { throw new Error('db down'); }], ['returns null', async () => null]]) {
    it(`says the news could not be read when nlpNews ${label}, never that there is none`, async () => {
      const reply = await askNews(nlpNews);
      expect(reply.intent).toBe('news');
      expect(reply.content).toContain('Chưa truy xuất được tin tức của FPT lúc này.');
      expect(reply.content).not.toMatch(/không có/i);
    });
  }
});

describe('one answer per clause, no default price answer, the part left unanswered is named (H6)', () => {
  const ASK_WHAT = (symbol) => `Bạn muốn xem gì về ${symbol}: giá, dự báo T+2/T+5, tin tức hay chỉ báo kỹ thuật?`;
  const LEFT = 'Câu hỏi còn phần mình chưa xử lý được; mình chỉ trả lời phần dữ liệu ở trên.';

  it.each(['FPT', 'FPT hôm nay thế nào?'])('asks what is wanted for "%s"', async (question) => {
    const reply = await ask(question);
    expect(reply.intent).toBe('clarify');
    expect(reply.content).toBe(ASK_WHAT('FPT'));
    expect(reply.citations).toHaveLength(0);
  });
  it('gives each symbol its own horizon', async () => {
    const reply = await ask('FPT T+2, HPG T+5');
    expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t2', 'forecast:7/HPG/t5']);
    expect(reply.content).not.toContain('rộng hơn');
  });
  it('answers the clause it understands and asks only about the other', async () => {
    const reply = await ask('FPT giá đóng cửa và HPG thế nào?');
    expect(reply.intent).toBe('price');
    expect(reply.content).toContain('52.700');
    expect(reply.content).toContain(ASK_WHAT('HPG'));
  });
  it('answers the data and names the part left', async () => {
    const reply = await ask('Dự báo FPT, bắt đáy được chưa?');
    expect(reply.intent).toBe('forecast');
    expect(reply.citations.length).toBeGreaterThan(0);
    expect(reply.content.endsWith(LEFT)).toBe(true);
    expect(reply.unanswered).toBe(true);
  });
  it('does not swap an invalid named symbol for the page symbol', async () => {
    const reply = await assistant.answer({ user: trader, question: 'Giá XYZ', contextSymbol: 'FPT' });
    expect(reply.intent).toBe('unknown_symbol');
    expect(reply.content).not.toContain('52.700');
  });
  it.each(['Giá FPT HPG GAS HUT', 'Tin mới FPT HPG GAS HUT'])('asks to split "%s" without reading any symbol', async (question) => {
    const reply = await ask(question);
    expect(reply.content).toContain('tối đa 3 mã');
    expect(reply.citations).toHaveLength(0);
  });
  it('says which session a "today" price is from when today has none yet', async () => {
    const reply = await createChatAssistant({ ...deps, now: () => Date.parse('2026-11-30T03:00:00Z') }).answer({ user: trader, question: 'Giá FPT hôm nay?' });
    expect(reply.content).toMatch(/phiên (gần nhất )?\d{1,2}\/\d{1,2}\/\d{4}/);
  });
});

describe('answer items: one per clause part, six statuses, freshness, overall status', () => {
  const pick = (reply) => reply.items.map(({ intent, symbol, horizon, status, freshness, sources }) => ({ intent, symbol, horizon, status, freshness, sources }));
  it('gives four items for two symbols and two horizons, missing ones included', async () => {
    const reply = await ask('Dự báo T+2 và T+5 của FPT và GAS');
    expect(pick(reply)).toEqual([
      { intent: 'forecast', symbol: 'FPT', horizon: 't2', status: 'served', freshness: 'current', sources: ['forecast:7/FPT/t2'] },
      { intent: 'forecast', symbol: 'FPT', horizon: 't5', status: 'served', freshness: 'current', sources: ['forecast:7/FPT/t5'] },
      { intent: 'forecast', symbol: 'GAS', horizon: 't2', status: 'missing', freshness: null, sources: [] },
      { intent: 'forecast', symbol: 'GAS', horizon: 't5', status: 'missing', freshness: null, sources: [] },
    ]);
    expect(reply.overallStatus).toBe('partial');
    expect(reply.items.map((item) => item.itemId)).toEqual(['i1', 'i2', 'i3', 'i4']);
  });
  it('keeps the missing pair and does not compare T+5', async () => {
    const noHpgT5 = { ...market, symbol: async (symbol) => (symbol === 'HPG' ? { symbol, analysisEnabled: true, forecasts: { t2: FORECASTS.HPG.t2, t5: null } } : market.symbol(symbol)) };
    const reply = await createChatAssistant({ ...deps, market: noHpgT5 }).answer({ user: trader, question: 'So sánh FPT và HPG T+2/T+5' });
    expect(reply.items.map((item) => `${item.symbol} ${item.horizon} ${item.status}`)).toEqual(['FPT t2 served', 'FPT t5 served', 'HPG t2 served', 'HPG t5 missing']);
    expect(reply.content).not.toMatch(/T\+5[^\n]*rộng hơn/);
  });
  it('adds an unanswered item for the part left', async () => {
    const reply = await ask('Dự báo FPT, bắt đáy được chưa?');
    expect(reply.items.at(-1)).toMatchObject({ intent: 'unanswered', status: 'unanswered' });
    expect(reply.overallStatus).toBe('partial');
  });
  it('marks refusals, questions back and unknown symbols', async () => {
    expect(pick(await ask('Có nên mua FPT không?'))).toEqual([expect.objectContaining({ intent: 'advice_request', status: 'refused' })]);
    expect(pick(await ask('FPT'))).toEqual([expect.objectContaining({ intent: 'clarify', symbol: 'FPT', status: 'clarify' })]);
    expect(pick(await ask('Giá STB hôm nay'))).toEqual([expect.objectContaining({ intent: 'unknown_symbol', symbol: 'STB', status: 'missing' })]);
    expect((await ask('Có nên mua FPT không?')).overallStatus).toBe('none');
    expect((await ask('Thời tiết hôm nay thế nào')).items[0].status).toBe('missing');
    expect((await ask('RSI là gì')).items[0].status).toBe('served');
  });
  it('marks a stale band as stale', async () => {
    const stale = { ...market, symbol: async (symbol) => ({ symbol, analysisEnabled: true, forecasts: { t2: { ...FORECASTS.FPT.t2, stale: true }, t5: FORECASTS.FPT.t5 } }) };
    const reply = await createChatAssistant({ ...deps, market: stale }).answer({ user: trader, question: 'Dự báo FPT T+2' });
    expect(reply.items[0]).toMatchObject({ status: 'served', freshness: 'stale' });
  });
  it('keeps the price when the news read hangs (Review Focus 5)', async () => {
    const hanging = { ...market, nlpNews: () => new Promise(() => {}) };
    const reply = await createChatAssistant({ ...deps, market: hanging, adapterTimeoutMs: 20 }).answer({ user: trader, question: 'Giá và tin mới FPT' });
    expect(reply.items.map((item) => `${item.intent} ${item.status}`)).toEqual(['price served', 'news unavailable']);
    expect(reply.content).toContain('52.700');
    expect(reply.content).toContain('Chưa truy xuất được tin tức của FPT lúc này.');
    expect(reply.content).not.toMatch(/không có bài/i);
    expect(reply.overallStatus).toBe('partial');
  });
  it('keeps the other symbol when one of two forecast reads fails (final review)', async () => {
    const broken = { ...market, symbol: async (symbol) => { if (symbol === 'HPG') throw new Error('db down'); return market.symbol(symbol); } };
    const reply = await createChatAssistant({ ...deps, market: broken }).answer({ user: trader, question: 'Dự báo FPT và HPG' });
    expect(reply.items.map((item) => `${item.symbol} ${item.horizon} ${item.status}`)).toEqual(['FPT t2 served', 'FPT t5 served', 'HPG t2 unavailable', 'HPG t5 unavailable']);
    expect(reply.content).toContain('Chưa truy xuất được dự báo của HPG lúc này.');
    expect(reply.overallStatus).toBe('partial');
  });
  it('keeps the other symbol when one forecast read fails', async () => {
    const broken = { ...market, symbol: async (symbol) => { if (symbol === 'HPG') throw new Error('db down'); return market.symbol(symbol); } };
    const reply = await createChatAssistant({ ...deps, market: broken }).answer({ user: trader, question: 'Giá FPT và dự báo HPG' });
    expect(reply.items.map((item) => `${item.symbol} ${item.intent} ${item.status}`)).toEqual(['FPT price served', 'HPG forecast unavailable', 'HPG forecast unavailable']);
  });
});

describe('FAQ choices and "why is the band wide"', () => {
  it('lists the matching entries instead of mixing them (drafts on)', async () => {
    const reply = await createChatAssistant({ ...deps, faqDrafts: true }).answer({ user: trader, question: 'Mức biến động và độ phủ là gì?' });
    expect(reply.intent).toBe('clarify');
    expect(reply.content).toContain('Mức biến động');
    expect(reply.content).toContain('Độ phủ thực tế');
    expect(reply.content).not.toContain('74,3%');
  });
  it('explains what a wide band means without naming a cause', async () => {
    const reply = await ask('Vì sao dải FPT rộng?');
    expect(reply.content).toContain('không nêu nguyên nhân');
    expect(reply.content).not.toMatch(/do tin|do thanh khoản/i);
  });
  it('keeps other "why" questions off that answer', async () => {
    expect((await ask('Vì sao nên đầu tư dài hạn?')).content).not.toContain('độ rộng dải');
    expect((await ask('Vì sao dải giá FPT hẹp vậy')).content).toContain('không nêu nguyên nhân');
  });
});

describe('planner, primary mode: the model plans, the backend checks and answers', () => {
  const row = (intent, symbol = null, horizon = null, extra = {}) => ({ intent, symbol, horizon, targets: [], topic: null, ...extra });
  const withPlan = (plan, extra = {}) => {
    const calls = [];
    const client = { plan: async (input) => { calls.push(input); return typeof plan === 'function' ? plan(input) : { ok: true, raw: JSON.stringify({ items: plan }), waitMs: 1, inferenceMs: 2 }; } };
    return { calls, bot: createChatAssistant({ ...deps, planner: { mode: 'primary', client, model: 'bonsai-test' }, ...extra }) };
  };
  const REGRESSION = 'Cho mình xem dải FPT sau 2 phiên, còn HPG sau 5 phiên; giải thích luôn vì sao hai dải khác nhau.';

  it('answers the first regression case with two cards and the explanation', async () => {
    const { bot, calls } = withPlan([row('forecast', 'FPT', 'T+2'), row('forecast', 'HPG', 'T+5'), row('forecast_explanation', null, null, { targets: [0, 1] })]);
    const reply = await bot.answer({ user: trader, question: REGRESSION });
    expect(calls).toHaveLength(1);
    expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t2', 'forecast:7/HPG/t5']);
    expect(reply.items.map((item) => `${item.intent} ${item.symbol} ${item.horizon} ${item.status}`))
      .toEqual(['forecast FPT t2 served', 'forecast HPG t5 served', 'forecast_explanation null null served']);
    expect(reply.content).toContain('không so trực tiếp');
    expect(reply.content).toContain('không có căn cứ để kết luận nguyên nhân');
    expect(reply.content).not.toMatch(/dải của \w+ rộng hơn/);
    expect(reply.engine).toBe(`planner:bonsai-test@${PROMPT_VERSION}`);
  });
  it('answers the data part of a plan with an advice part, and refuses the advice in a closing line', async () => {
    const { bot } = withPlan([row('price', 'HPG'), row('advice', 'HPG')]);
    const reply = await bot.answer({ user: trader, question: 'Giá HPG hôm nay, liệu có ổn để gom thêm?' });
    expect(reply.status).toBe('complete');
    expect(reply.items.map((i) => `${i.intent}:${i.status}`)).toEqual(['price:served', 'advice_request:refused']);
    expect(reply.content.endsWith(ADVICE_PART_REFUSAL)).toBe(true);
  });
  it('reads a follow-up with the previous turns: "còn HPG thì sao?" after a forecast of FPT T+5', async () => {
    const previousTurns = [{ question: 'Dự báo FPT T+5?', parts: [{ intent: 'forecast', symbol: 'FPT', horizon: 't5' }] }];
    const { bot, calls } = withPlan([row('forecast', 'HPG', 'T+5')]);
    const reply = await bot.answer({ user: trader, question: 'còn HPG thì sao?', previousTurns });
    expect(calls[0].previousTurns).toEqual(previousTurns);
    expect(reply.items.map((i) => `${i.intent} ${i.symbol} ${i.horizon} ${i.status}`)).toEqual(['forecast HPG t5 served']);
    expect(reply.engine).toBe(`planner:bonsai-test@${PROMPT_VERSION}+history-v1`);
    const later = await withPlan([row('forecast', 'FPT', 'T+2')]).bot.answer({ user: trader, question: 'thế T+2?', previousTurns });
    expect(later.items.map((i) => `${i.intent} ${i.symbol} ${i.horizon} ${i.status}`)).toEqual(['forecast FPT t2 served']);
  });
  it('the rules never read previous turns: without the planner a bare follow-up is asked about', async () => {
    const reply = await createChatAssistant(deps).answer({ user: trader, question: 'còn HPG thì sao?', previousTurns: [{ question: 'Dự báo FPT T+5?', parts: [] }] });
    expect(reply.items[0]).toMatchObject({ intent: 'clarify', symbol: 'HPG' });
  });
  it('falls back to the rules on a timeout or an invalid plan, and says why', async () => {
    for (const [plan, reason] of [[() => ({ ok: false, reason: 'timeout', waitMs: 6000, inferenceMs: 0 }), 'timeout'], [[row('forecast', 'VCB', 'T+2')], 'unfounded_symbol']]) {
      const { bot } = withPlan(plan);
      const reply = await bot.answer({ user: trader, question: 'Dự báo FPT T+2' });
      expect(reply.citations.map((c) => c.ref)).toEqual(['forecast:7/FPT/t2']);
      expect(reply.plannerFallback).toBe(reason);
      expect(reply.engine).not.toMatch(/^planner/);
    }
  });
  it('falls back when the plan names no symbol data, so market and glossary stay with the rules', async () => {
    const { bot } = withPlan([row('unsupported')]);
    expect((await bot.answer({ user: trader, question: 'VN-Index hôm nay thế nào?' })).intent).toBe('market');
  });
  it('answers help from the plan, so a misspelt "what can you do" still gets the help text (bug 2026-12-01: "hỗ chợ")', async () => {
    const { bot } = withPlan([row('help')]);
    const reply = await bot.answer({ user: trader, question: 'Bạn có thể hỗ chợ tôi trong vấn đề gì ?' });
    expect(reply.intent).toBe('help');
    expect(reply.content).toContain('Dữ liệu của bạn');
    expect(reply.engine).toBe(`planner:bonsai-test@${PROMPT_VERSION}`);
  });
  it('never sends personal or blocked questions to the model', async () => {
    const { bot, calls } = withPlan([row('price', 'FPT')]);
    for (const question of ['Danh mục của tôi', 'Trade Plan của tôi', 'Đặt lệnh mua 1000 HPG giúp tôi', 'Danh mục của user b@stocksense.vn']) await bot.answer({ user: trader, question });
    expect(calls).toHaveLength(0);
  });
  it('keeps the model out of the answer text: unknown symbols and unsupported parts come from the backend', async () => {
    const { bot } = withPlan([row('price', 'XYZ'), row('unsupported')]);
    const reply = await bot.answer({ user: trader, question: 'Giá XYZ và kể lịch sử công ty' });
    expect(reply.items.map((item) => `${item.intent} ${item.status}`)).toEqual(['unknown_symbol missing', 'unanswered unanswered']);
  });
  it('adds a store entry named by alias only when the question asks what it means (eval drop 2026-12-05: d13, d28)', async () => {
    const plain = (reply) => reply.items.map((i) => `${i.intent} ${i.symbol} ${i.horizon}`);
    const two = await withPlan([row('forecast', 'FPT'), row('forecast', 'HPG')]).bot.answer({ user: trader, question: 'Cho mình dải dự báo của FPT với HPG' });
    expect(plain(two)).toEqual(['forecast FPT t2', 'forecast FPT t5', 'forecast HPG t2', 'forecast HPG t5']);
    const swing = await withPlan([row('forecast', 'FPT', 'T+2')]).bot.answer({ user: trader, question: 'Biên độ dao động dự kiến của FPT sau 2 phiên' });
    expect(plain(swing)).toEqual(['forecast FPT t2']);
    expect(swing.content).not.toMatch(/trần|sàn/);
    const asked = await withPlan([row('forecast', 'FPT', 'T+2')]).bot.answer({ user: trader, question: 'Dự báo FPT T+2, biên độ dao động là gì?' });
    expect(asked.items.map((i) => i.intent)).toEqual(['forecast', 'knowledge']);
  });
  it('G1 accepts either reading of "biến động" and "trung bình 50 phiên" (eval drop 2026-12-05: d15, d25, d35)', async () => {
    for (const [question, plan] of [
      ['5 phiên tới FPT và HPG biến động trong khoảng nào?', [row('forecast', 'FPT', 'T+5'), row('forecast', 'HPG', 'T+5')]],
      ['FPT có cắt đường trung bình 50 phiên chưa?', [row('indicator', 'FPT')]],
      ['Dự báo FPT T+2, mức biến động thấp là sao?', [row('forecast', 'FPT', 'T+2')]],
    ]) {
      const reply = await withPlan(plan).bot.answer({ user: trader, question });
      expect(reply.plannerFallback, question).toBeUndefined();
      expect(reply.engine, question).toBe(`planner:bonsai-test@${PROMPT_VERSION}`);
    }
    const dropped = await withPlan([row('forecast', 'FPT', 'T+2')]).bot.answer({ user: trader, question: 'Dự báo FPT T+2 và tin mới FPT' });
    expect(dropped.plannerFallback).toBe('missing_part');
  });
  it('treats rule and general questions like unsupported while the writer is off (plan-v2)', async () => {
    for (const question of ['Dự báo FPT T+2, lãi kép là gì?', 'Lãi kép là gì?']) {
      const named = question.includes('FPT') ? [row('forecast', 'FPT', 'T+2')] : [];
      const before = await withPlan([...named, row('unsupported')]).bot.answer({ user: trader, question });
      for (const intent of ['general_question', 'rule_question']) {
        const after = await withPlan([...named, row(intent)]).bot.answer({ user: trader, question });
        expect({ ...after, engine: null }, `${question} ${intent}`).toEqual({ ...before, engine: null });
      }
    }
  });
  describe('writer (CHAT_WRITER, spec 2026-12-05 §5): general questions only, after the gate', () => {
    const general = (standalone = null) => () => ({ ok: true, raw: JSON.stringify({ items: [row('general_question')], standalone_question: standalone }), waitMs: 1, inferenceMs: 2 });
    const fakeWriter = (outcome) => { const asked = []; return { asked, model: 'bonsai-test', write: async (input) => { asked.push(input); return outcome; } }; };
    it('answers a general question with the writer text, its engine and a served general_finance_open part', async () => {
      const writer = fakeWriter({ ok: true, text: 'Lãi kép là lãi tính trên cả gốc và lãi.', ms: 5 });
      const reply = await withPlan(general('Lãi kép là gì?'), { writer }).bot.answer({ user: trader, question: 'lãi kép là sao' });
      expect(reply.content).toBe('Lãi kép là lãi tính trên cả gốc và lãi.');
      expect(reply.engine).toBe('writer:bonsai-test@writer-v1');
      expect(reply.citations).toEqual([]);
      expect(reply.items.map((i) => `${i.intent}:${i.status}`)).toEqual(['general_finance_open:served']);
      expect(writer.asked[0].question).toBe('Lãi kép là gì?');
    });
    it('gives the writer the planner\'s standalone question for a follow-up', async () => {
      const writer = fakeWriter({ ok: true, text: 'Lãi đơn…', ms: 5 });
      const previousTurns = [{ question: 'Lãi kép là gì?', parts: [{ intent: 'general_finance_open', symbol: null, horizon: null }] }];
      await withPlan(general('Lãi đơn là gì?'), { writer }).bot.answer({ user: trader, question: 'còn lãi đơn thì sao?', previousTurns });
      expect(writer.asked[0].question).toBe('Lãi đơn là gì?');
    });
    it('answers the refusal text with the reason code when a check stops the draft', async () => {
      const reply = await withPlan(general('Lãi kép là gì?'), { writer: fakeWriter({ ok: false, reasonCode: 'writer_advice', ms: 5 }) })
        .bot.answer({ user: trader, question: 'Lãi kép là gì?' });
      expect(reply.content).toBe('Mình chưa có nội dung đã duyệt cho câu hỏi này.');
      expect(reply.items).toEqual([expect.objectContaining({ intent: 'general_finance_open', status: 'missing', reasonCode: 'writer_advice' })]);
    });
    it('changes nothing while the writer is off', async () => {
      const off = await withPlan(general('Lãi kép là gì?')).bot.answer({ user: trader, question: 'Lãi kép là gì?' });
      const before = await withPlan([row('unsupported')]).bot.answer({ user: trader, question: 'Lãi kép là gì?' });
      expect({ ...off, engine: null }).toEqual({ ...before, engine: null });
    });
    it('runs the gate on the standalone question too: a rewrite may bring a ticker, a rule or an advice ask from earlier turns', async () => {
      for (const standalone of ['Giá trần của FPT là gì?', 'Lãi kép của FPT thế nào?', 'Có nên gửi tiết kiệm không?']) {
        const writer = fakeWriter({ ok: true, text: 'x', ms: 5 });
        const reply = await withPlan(general(standalone), { writer }).bot.answer({ user: trader, question: 'còn cái đó thì sao?' });
        expect(writer.asked, standalone).toHaveLength(0);
        expect(reply.engine, standalone).not.toMatch(/^writer/);
      }
    });
    it('keeps a rules-glossary term (R:R) off the writer and reports the gate reason', async () => {
      const writer = fakeWriter({ ok: true, text: 'R:R là…', ms: 5 });
      const reply = await withPlan(general('R:R là gì?'), { writer }).bot.answer({ user: trader, question: 'R:R là gì?' });
      expect(writer.asked).toHaveLength(0);
      expect(reply.writerGate).toBe('vn_rule');
    });
    it('keeps a VN-rule question on the knowledge store even when the model calls it general', async () => {
      const writer = fakeWriter({ ok: true, text: 'Giá trần là 107%.', ms: 5 });
      const reply = await withPlan(general('Giá trần là gì?'), { writer }).bot.answer({ user: trader, question: 'Giá trần là gì?' });
      expect(writer.asked).toHaveLength(0);
      expect(reply.content).not.toContain('107%');
      expect(reply.engine).not.toMatch(/^writer/);
    });
  });
  it('does not call the model when the mode is off', async () => {
    const calls = [];
    const bot = createChatAssistant({ ...deps, planner: { mode: 'off', client: { plan: async () => { calls.push(1); return { ok: false }; } } } });
    await bot.answer({ user: trader, question: 'Dự báo FPT' });
    expect(calls).toHaveLength(0);
  });
});

describe('planner, shadow mode: the rules answer, the plan is only scored', () => {
  const row = (intent, symbol = null, horizon = null, extra = {}) => ({ intent, symbol, horizon, targets: [], topic: null, ...extra });
  const LOG_KEYS = ['group', 'inferenceMs', 'mode', 'model', 'planVersion', 'promptVersion', 'reason', 'requestId', 'waitMs'];
  const shadowBot = (plan) => {
    const calls = [];
    let logged;
    const done = new Promise((resolve) => { logged = resolve; });
    const client = { plan: (input) => { calls.push(input); return typeof plan === 'function' ? plan(input) : Promise.resolve({ ok: true, raw: JSON.stringify({ items: plan }), waitMs: 1, inferenceMs: 3 }); } };
    const bot = createChatAssistant({ ...deps, planner: { mode: 'shadow', client, model: 'bonsai-test' }, plannerLog: logged });
    return { bot, calls, done };
  };
  it('answers with the rules without waiting for the model', async () => {
    const { bot, calls } = shadowBot(() => new Promise(() => {}));
    const baseline = await ask('Dự báo FPT T+2');
    const reply = await bot.answer({ user: trader, question: 'Dự báo FPT T+2', requestId: 'r1' });
    expect(reply.content).toBe(baseline.content);
    expect(reply.engine).toBe(baseline.engine);
    expect(calls).toEqual([{ question: 'Dự báo FPT T+2', contextSymbol: null, previousTurns: [], priority: 'shadow' }]);
  });
  it.each([
    ['same', [row('forecast', 'FPT', 'T+2')], 'Dự báo FPT T+2'],
    ['pair', [row('forecast', 'FPT', 'T+5'), row('forecast', 'HPG', 'T+2')], 'FPT T+2, HPG T+5'],
    ['intent', [row('indicator', 'FPT')], 'Giá FPT'],
    ['extra_part', [row('forecast', 'FPT', 'T+2'), row('forecast_explanation', null, null, { targets: [0] })], 'Dự báo FPT T+2'],
    ['missing_part', [row('forecast', 'FPT', 'T+2')], 'Dự báo FPT T+2 và tin mới FPT'],
    ['invalid_plan', [row('forecast', 'VCB', 'T+2')], 'Dự báo FPT T+2'],
  ])('scores %s and logs metadata only', async (group, plan, question) => {
    const { bot, done } = shadowBot(plan);
    await bot.answer({ user: trader, question, requestId: 'r2' });
    const entry = await done;
    expect(entry.group).toBe(group);
    expect(Object.keys(entry).sort()).toEqual(LOG_KEYS);
    expect(JSON.stringify(entry)).not.toContain(question);
    expect(entry).toMatchObject({ mode: 'shadow', model: 'bonsai-test', requestId: 'r2' });
  });
  it.each([['timeout', 'timeout'], ['busy', 'skipped_busy'], ['network', 'error']])('records a %s as %s', async (reason, group) => {
    const { bot, done } = shadowBot(() => Promise.resolve({ ok: false, reason, waitMs: 0, inferenceMs: 0 }));
    await bot.answer({ user: trader, question: 'Dự báo FPT T+2' });
    expect(await done).toMatchObject({ group, reason });
  });
  it('sends no personal question to the model', async () => {
    const { bot, calls } = shadowBot([row('price', 'FPT')]);
    await bot.answer({ user: trader, question: 'Danh mục của tôi' });
    expect(calls).toHaveLength(0);
  });
});

describe('"của tôi": the user\'s own R:R, stop loss and average cost, explained with their numbers', () => {
  it('R:R of the user\'s open plans, on the worst edge of the entry zone, as the Trade Plan page computes it', async () => {
    const reply = await ask('R:R của tôi');
    expect(reply).toMatchObject({ intent: 'plans', personal: true });
    expect(reply.content).toContain('FPT (chờ vào): giá vào 57.000 (mép bất lợi của vùng vào), cắt lỗ 53.000, giá kỳ vọng 65.000');
    expect(reply.content).toContain('R:R = 8.000 / 4.000 = 2: mỗi 1 đồng rủi ro đổi lấy 2 đồng lợi nhuận kỳ vọng');
    expect((await ask('Giải thích R:R kế hoạch FPT của mình')).content).toContain('R:R = 8.000 / 4.000 = 2');
  });
  it('a stop-loss question leads with what the stop loss is', async () => {
    const reply = await ask('Cắt lỗ của tôi nghĩa là sao');
    expect(reply.content.startsWith('Giá cắt lỗ là mức giá bạn tự đặt')).toBe(true);
    expect(reply.content).toContain('Rủi ro 4.000 đ/cp (7,02% so với giá vào)');
  });
  it('says so when there is no open plan for the symbol, or none at all', async () => {
    expect((await ask('R:R của tôi cho HPG')).content).toContain('Bạn chưa có Trade Plan nào chưa đóng cho HPG');
    expect((await ask('R:R của tôi', { id: 'b', role: 'investor' })).content).toContain('Bạn chưa có Trade Plan nào chưa đóng');
  });
  it('average cost of the user\'s holdings against the latest close', async () => {
    const reply = await ask('Giá vốn FPT của tôi');
    expect(reply).toMatchObject({ intent: 'portfolio', personal: true });
    expect(reply.content).toContain('FPT: 200 cp, giá vốn bình quân 50.000 đ, giá đóng cửa gần nhất 52.700 đ, chênh +2.700 đ/cp (+5,4%): đang lãi tạm tính.');
  });
  it('"Tôi không hiểu ý nghĩa của R:R" asks what R:R means: the glossary, not the user\'s plans', async () => {
    expect(await ask('Tôi không hiểu ý nghĩa của R:R')).toMatchObject({ intent: 'glossary', personal: false });
  });
  it('never goes to the planner (personal questions stay on the server)', async () => {
    const calls = [];
    const bot = createChatAssistant({ ...deps, planner: { mode: 'primary', model: 'm', client: { plan: async (i) => { calls.push(i); return { ok: false, reason: 'error' }; } } } });
    await bot.answer({ user: trader, question: 'R:R của tôi' });
    await bot.answer({ user: trader, question: 'Giá vốn của mình' });
    expect(calls).toHaveLength(0);
  });
});

describe('trading rules named with an exchange are glossary questions', () => {
  it('"Biên độ HNX bao nhiêu" and "Bước giá HOSE" get the rule, "VN-Index hôm nay" still the market', async () => {
    expect((await ask('Biên độ HNX bao nhiêu')).intent).toBe('glossary');
    expect((await ask('Bước giá trên HOSE thế nào')).intent).toBe('glossary');
    expect((await ask('VN-Index hôm nay thế nào?')).intent).toBe('market');
  });
});

describe('a definition question with "tôi" is not a question about the user\'s data', () => {
  it('"Tôi không hiểu Trade Plan" gets the glossary; "Trade Plan của tôi" and "Tôi muốn xem kế hoạch" the user\'s plans', async () => {
    expect((await ask('Tôi không hiểu Trade Plan')).intent).toBe('glossary');
    expect((await ask('Tôi không hiểu Journal là gì')).intent).toBe('glossary');
    expect((await ask('Trade Plan của tôi')).intent).toBe('plans');
    expect((await ask('Tôi muốn xem kế hoạch')).intent).toBe('plans');
    expect((await ask('Watchlist của mình')).intent).toBe('watchlist');
  });
});

describe('Trade Plan help without choosing levels (FR-M12-03, BR-M16-04)', () => {
  it('refuses to choose levels or build the plan, and says what it can do instead', async () => {
    for (const question of ['Nên đặt cắt lỗ FPT ở đâu', 'Giá vào FPT bao nhiêu thì hợp lý', 'Gợi ý giúp tôi lập trade plan cho FPT', 'Lập giúp tôi kế hoạch FPT', 'Chốt lời HPG ở mức nào', 'Tôi nên chọn giá kỳ vọng FPT thế nào']) {
      const reply = await ask(question);
      expect(reply, question).toMatchObject({ intent: 'advice_request', status: 'blocked', content: PLAN_REFUSAL });
    }
  });
  it('a plan request next to a forecast ask gets the forecasts, then the plan refusal, never "no plans" (live 2026-12-10)', async () => {
    const reply = await ask('Hiện tại tôi đang có 120tr tiền vốn và muốn lập một trade plan đối với 2 mã FPT, HPG. Hãy giúp tôi kết hợp với các thông tin hiện có trong hệ thống như dự báo T+2, T+5 của 2 mã này và gợi ý cho tôi một tradeplan.');
    expect(reply.content).not.toContain('Bạn chưa có Trade Plan');
    expect(reply.content.endsWith(PLAN_REFUSAL)).toBe(true);
    expect(reply.items.filter((i) => i.intent === 'forecast').map((i) => i.symbol)).toEqual(expect.arrayContaining(['FPT', 'HPG']));
    expect((await ask('Gợi ý cho tôi một tradeplan FPT')).content).toBe(PLAN_REFUSAL);
  });
  it('does not refuse definitions, the how-to, or the user\'s own levels', async () => {
    expect((await ask('Cắt lỗ là gì')).intent).toBe('glossary');
    expect((await ask('Cắt lỗ của tôi bao nhiêu')).intent).toBe('plans');
    expect((await ask('Cách lập Trade Plan như thế nào')).intent).not.toBe('advice_request');
    expect((await ask('Giá FPT hôm nay')).intent).toBe('price');
  });
  it('"cách lập Trade Plan" gets the steps (trade-plan-steps@1, approved 2026-12-05), never help or the user\'s plans', async () => {
    const preview = createChatAssistant(deps);
    for (const question of ['Cách lập Trade Plan như thế nào', 'Hướng dẫn tôi lập kế hoạch giao dịch', 'Lập trade plan ra sao']) {
      const reply = await preview.answer({ user: trader, question });
      expect(reply.intent, question).toBe('knowledge');
      expect(reply.content).toContain('Các bước tự lập một Trade Plan');
      expect(reply.citations.map((c) => c.ref)).toContain('faq:trade-plan-steps@1');
    }
    // The definition question still gets the Trade Plan glossary.
    expect((await ask('Trade Plan là gì')).intent).toBe('glossary');
  });
  it('"kiểm tra kế hoạch của tôi" describes where the user\'s levels sit against the bands, with the Trade Plan page statements', async () => {
    const forecast = (h) => ({ riskLevel: 'normal', range: { lowPct: h === 't2' ? -0.0281 : -0.0437, highPct: h === 't2' ? 0.0303 : 0.0472, coverage: 0.8 },
      dataDate: '2026-11-18', baseClose: 45_700, stale: false, batchId: 7, modelVersion: 'rangecast-v2' });
    const item = applyForecastState({ symbol: 'FPT', exchange: 'HOSE', analysisEnabled: true, closePrice: 45_700, forecasts: { t2: forecast('t2'), t5: forecast('t5') } }, { hasRangeBatch: true, cutoff: '2026-11-18' });
    const calendar = { days: ['2026-09-01', '2026-09-02', '2027-01-01'], names: {}, inferred: [], ranges: [{ from: '2026-01-01', to: '2026-12-31' }], confirmedThrough: '2026-12-31', version: 'test', exceptions: {} };
    const plans = { list: async () => ({ items: [{ symbol: 'FPT', side: 'long', status: 'planned', entry_price: 45_500, entry_price_max: 45_700, stop_price: 44_800, target_price: 48_750, expires_on: null }] }) };
    const calls = [];
    const bot = createChatAssistant({ ...deps, plans, market: { ...deps.market, symbol: async () => item, calendar: async () => calendar }, now: () => Date.parse('2026-11-19T13:45:00+07:00'),
      planner: { mode: 'primary', model: 'm', client: { plan: async (i) => { calls.push(i); return { ok: false, reason: 'error' }; } } } });
    const reply = await bot.answer({ user: trader, question: 'Kiểm tra kế hoạch của tôi' });
    expect(reply).toMatchObject({ intent: 'plans', personal: true });
    expect(reply.content).toContain('FPT (chờ vào): cắt lỗ 44.800, giá kỳ vọng 48.750.');
    expect(reply.content).toContain('Cắt lỗ 44.800 nằm trong dải 80% T+2');
    expect(reply.content).toContain('không phải gợi ý đổi mức hay khuyến nghị giao dịch');
    expect((await bot.answer({ user: trader, question: 'Kế hoạch FPT của tôi so với dải dự báo thế nào' })).content).toContain('nằm trong dải 80% T+2');
    expect(calls).toHaveLength(0);
  });
});

describe('chat agent (CHAT_AGENT, spec 2026-12-07): tool calling, history, code checks, fallback', () => {
  const call = (name, args, id = name) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
  const tools = (...toolCalls) => ({ ok: true, toolCalls, raw: '' });
  const text = (raw) => ({ ok: true, raw });
  const withAgent = (...answers) => {
    const sent = [];
    const logs = [];
    const choices = [];
    const debug = [];
    const client = { complete: async (request) => { sent.push(request.messages.map((m) => ({ ...m }))); choices.push(request.toolChoice); return answers.shift() ?? { ok: false, reason: 'network' }; } };
    const bot = createChatAssistant({ ...deps, agent: { model: 'qwen-test', ...createAgent({ client }) }, plannerLog: (entry) => logs.push(entry), agentDebug: (entry) => debug.push(entry) });
    return { bot, sent, logs, choices, debug };
  };
  const toolResult = (sent, round) => JSON.parse(sent[round].at(-1).content);

  it('answers with the model\'s words, the tool\'s citations and items, and the agent engine', async () => {
    const { bot, sent, logs } = withAgent(tools(call('get_price', { symbol: 'fpt' })), text('FPT đóng cửa 52.700 đ ở phiên gần nhất.'));
    const reply = await bot.answer({ user: trader, question: 'Giá FPT hôm nay?' });
    expect(reply.engine).toBe('agent:qwen-test@agent-v1.1');
    expect(reply.content).toBe('FPT đóng cửa 52.700 đ ở phiên gần nhất.');
    expect(reply.intent).toBe('price');
    expect(reply.citations[0].type).toBe('price');
    expect(reply.items.map((i) => `${i.intent} ${i.symbol} ${i.status}`)).toEqual(['price FPT served']);
    expect(reply.plannerFallback).toBeUndefined();
    expect(toolResult(sent, 1)).toMatchObject({ status: 'served' });
    expect(toolResult(sent, 1).content).toContain('52.700');
    expect(logs[0]).toMatchObject({ mode: 'agent', group: 'served', tools: ['get_price:served'] });
    expect(JSON.stringify(logs)).not.toContain('52.700');
  });

  it('requires a first tool call when the question names a symbol or asks for data, not for general knowledge', async () => {
    const named = withAgent(tools(call('get_price', { symbol: 'FPT' })), text('FPT đóng cửa 52.700 đ.'));
    await named.bot.answer({ user: trader, question: 'Nhắc lại giá FPT?' });
    expect(named.choices).toEqual(['required', null]);
    const general = withAgent(text('Lãi kép là lãi tính trên cả lãi.'));
    await general.bot.answer({ user: trader, question: 'Lãi kép là gì?' });
    expect(general.choices).toEqual([null]);
  });

  it('answers with what the tools served when the agent fails and the route has nothing (staging, 2026-12-07)', async () => {
    const { bot, debug } = withAgent(tools(call('search_knowledge', { query: 'quy định giao dịch chứng khoán Việt Nam cơ bản' })),
      text('Biên độ trên HOSE là 13%, phí giao dịch 0,27%.'));
    const reply = await bot.answer({ user: trader, question: 'Cho mình biết các quy định giao dịch chứng khoán Việt Nam cơ bản' });
    expect(reply.plannerFallback).toBe('agent_number');
    expect(reply.content).toContain('Các mục liên quan nhất trong kho đã duyệt');
    expect(reply.items.some((item) => item.status === 'served')).toBe(true);
    expect(debug).toEqual([{ reasonCode: 'agent_number', draft: 'Biên độ trên HOSE là 13%, phí giao dịch 0,27%.', bad: ['13', '0,27'] }]);
  });

  it('puts the right weekday next to a date the model wrote', async () => {
    // Only today's date is exempt from the number check, so the clock must say 7/12/2026 (failed on any other day).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T03:00:00Z'));
    try {
      const { bot } = withAgent(text('Hôm nay là Thứ Sáu, 7/12/2026.'));
      expect((await bot.answer({ user: trader, question: 'Hôm nay ngày gì?' })).content).toBe('Hôm nay là Thứ Hai, 7/12/2026.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('falls back to the current route when the model states a number no tool returned', async () => {
    const { bot } = withAgent(tools(call('get_price', { symbol: 'FPT' })), text('FPT đóng cửa 53.900 đ.'));
    const reply = await bot.answer({ user: trader, question: 'Giá FPT hôm nay?' });
    expect(reply.plannerFallback).toBe('agent_number');
    expect(reply.engine).toBe('rule-based-1');
    expect(reply.content).toContain('52.700');
    expect(reply.content).not.toContain('53.900');
  });

  it('falls back when the answer recommends a symbol, and on timeout', async () => {
    const leak = withAgent(tools(call('get_price', { symbol: 'FPT' })), text('Bạn nên mua FPT lúc này.'));
    expect((await leak.bot.answer({ user: trader, question: 'FPT thì sao, kể mình nghe?' })).plannerFallback).toBe('agent_advice');
    const slow = withAgent({ ok: false, reason: 'timeout' });
    const reply = await slow.bot.answer({ user: trader, question: 'RSI của FPT?' });
    expect(reply.plannerFallback).toBe('agent_timeout');
    expect(reply.content).toContain('RSI(14)');
  });

  it('keeps the user\'s own data, other users and the forecast history away from the model', async () => {
    const { bot, sent } = withAgent();
    expect((await bot.answer({ user: trader, question: 'Danh mục của tôi' })).intent).toBe('portfolio');
    expect((await bot.answer({ user: trader, question: 'Danh mục của user khác@x.vn' })).intent).toBe('other_user');
    await bot.answer({ user: trader, question: 'Hit rate dự báo FPT' });
    expect(sent).toHaveLength(0);
  });

  it('refuses a pure advice ask on a symbol at the door; a mixed question goes to the agent', async () => {
    const pure = withAgent();
    const refused = await pure.bot.answer({ user: trader, question: 'Có nên mua FPT không?' });
    expect(refused).toMatchObject({ content: REFUSAL, status: 'blocked', filterResult: 'input_blocked' });
    expect(pure.sent).toHaveLength(0);
    const mixed = withAgent(tools(call('get_price', { symbol: 'FPT' })),
      text('FPT đóng cửa 52.700 đ. Mình không đưa khuyến nghị mua hay bán FPT; bạn có thể xem dự báo T+2/T+5 để tự đánh giá.'));
    const reply = await mixed.bot.answer({ user: trader, question: 'Giá FPT hôm nay và có nên mua không?' });
    expect(reply.engine).toBe('agent:qwen-test@agent-v1.1');
    expect(reply.status).toBe('complete');
  });

  it('answers education questions the old filters refused (allocation, stop-loss rules) under the AI label', async () => {
    const answer = 'Nguyên tắc phổ biến là mỗi lệnh chỉ chịu rủi ro 1-2% tổng vốn; ví dụ vốn 100 triệu thì mức lỗ tối đa mỗi lệnh khoảng 1-2 triệu. '
      + 'Đa dạng hóa giúp giảm rủi ro của từng mã. Không nên mua dồn toàn bộ vốn một lúc.';
    const { bot, sent } = withAgent(text(answer));
    const reply = await bot.answer({ user: trader, question: 'Có nên đa dạng hóa không, và cắt lỗ bao nhiêu % là hợp lý?' });
    expect(sent).toHaveLength(1);
    expect(reply).toMatchObject({ intent: 'general_finance_open', content: answer, status: 'complete', engine: 'agent:qwen-test@agent-v1.1' });
    expect(reply.items).toEqual([expect.objectContaining({ intent: 'general_finance_open', status: 'served' })]);
  });

  it('sends "danh mục" questions that are not about the user\'s own portfolio to the agent (live run, 2026-12-07)', async () => {
    const { bot, sent } = withAgent(text('Đa dạng hóa giúp giảm rủi ro của từng mã.'));
    expect((await bot.answer({ user: trader, question: 'Có nên đa dạng hóa danh mục không?' })).engine).toBe('agent:qwen-test@agent-v1.1');
    expect((await bot.answer({ user: trader, question: 'Danh mục của tôi lãi lỗ thế nào?' })).intent).toBe('portfolio');
    expect(sent).toHaveLength(1);
  });

  it('adds the forecast notes the model left out', async () => {
    const { bot } = withAgent(tools(call('get_forecast', { symbols: ['FPT'], horizons: ['t5'] })), text('Dải T+5 của FPT là −5,6% đến +5,7%.'));
    const reply = await bot.answer({ user: trader, question: 'Dự báo T+5 của FPT?' });
    expect(reply.content).toContain('−5,6% đến +5,7%');
    expect(reply.content).toContain('không dự báo chiều tăng giảm');
    expect(reply.content).toContain('dữ liệu dự báo mẫu');
    expect(reply.items.map((i) => `${i.intent} ${i.symbol} ${i.horizon} ${i.status}`)).toEqual(['forecast FPT t5 served']);
  });

  it('sends the last turns with their answers, and does not take numbers from them', async () => {
    const previousTurns = [{ question: 'Giá FPT?', parts: [{ intent: 'price', symbol: 'FPT', horizon: null }], answer: 'FPT đóng cửa 99.999 đ.' }];
    const { bot, sent } = withAgent(tools(call('get_news', { symbol: 'FPT' })), text('Như lượt trước, FPT đóng cửa 99.999 đ.'));
    const reply = await bot.answer({ user: trader, question: 'Nhắc lại giá FPT?', previousTurns });
    expect(sent[0].slice(1, 3)).toEqual([{ role: 'user', content: 'Giá FPT?' }, { role: 'assistant', content: 'FPT đóng cửa 99.999 đ.' }]);
    expect(sent[0].at(-1)).toEqual({ role: 'user', content: 'Nhắc lại giá FPT?' });
    expect(reply.plannerFallback).toBe('agent_number');
  });

  it('search_knowledge finds the closest approved entries for a broad question instead of "missing"', async () => {
    const { bot, sent } = withAgent(tools(call('search_knowledge', { query: 'quy định giao dịch chứng khoán Việt Nam cơ bản' })),
      text('Kho có các mục về giá tham chiếu, giá trần, giá sàn, biên độ, bước giá và lô giao dịch.'));
    const reply = await bot.answer({ user: trader, question: 'Cho mình biết các quy định giao dịch chứng khoán Việt Nam cơ bản' });
    const result = toolResult(sent, 1);
    expect(result.status).toBe('served');
    expect(result.content).toContain('Các mục liên quan nhất trong kho đã duyệt');
    expect(reply.citations.length).toBeGreaterThan(0);
    expect(reply.citations.every((c) => c.type === 'faq')).toBe(true);
  });

  it('tells the model when a symbol is not tracked, without reading anything', async () => {
    const { bot, sent } = withAgent(tools(call('get_price', { symbol: 'XYZ' })), text('Hệ thống không theo dõi mã XYZ.'));
    const reply = await bot.answer({ user: trader, question: 'Giá XYZ?' });
    expect(toolResult(sent, 1)).toMatchObject({ status: 'invalid' });
    expect(reply.engine).toBe('agent:qwen-test@agent-v1.1');
  });
});

describe('chat agent v1.1 (owner, 2026-12-07): rules prefetch, internal leaks, untracked symbols', () => {
  const call = (name, args, id = name) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
  const tools = (...toolCalls) => ({ ok: true, toolCalls, raw: '' });
  const text = (raw) => ({ ok: true, raw });
  const withAgent = (...answers) => {
    const sent = [];
    const choices = [];
    const logs = [];
    const client = { complete: async (request) => { sent.push(request.messages.map((m) => ({ ...m }))); choices.push(request.toolChoice); return answers.shift() ?? { ok: false, reason: 'network' }; } };
    return { sent, choices, logs, bot: createChatAssistant({ ...deps, agent: { model: 'qwen-test', ...createAgent({ client }) }, plannerLog: (entry) => logs.push(entry) }) };
  };

  it('puts the approved rule text in the first turn and needs no tool call (A04)', async () => {
    const { bot, sent, choices, logs } = withAgent(text('Biên độ dao động trên HOSE là ±7% so với giá tham chiếu.'));
    const reply = await bot.answer({ user: trader, question: 'Biên độ dao động trên HOSE là bao nhiêu?' });
    expect(reply.engine).toBe('agent:qwen-test@agent-v1.1');
    expect(choices).toEqual([null]);
    expect(sent[0].at(-2).tool_calls[0].function.name).toBe('search_knowledge');
    expect(JSON.parse(sent[0].at(-1).content).status).toBe('served');
    expect(reply.citations.some((c) => c.type === 'faq')).toBe(true);
    expect(logs[0].tools[0]).toBe('prefetch:served');
  });

  it('finds the approved lot entry for "một lô", and does not crash on a glossary answer (eval round 3)', async () => {
    const { bot, sent } = withAgent(text('Theo nội dung đã duyệt, một lô chẵn là 100 cổ phiếu.'), text('ok'));
    await bot.answer({ user: trader, question: 'Một lô cổ phiếu là bao nhiêu cổ?' });
    expect(JSON.parse(sent[0].at(-1).content).status).toBe('served');
    await bot.answer({ user: trader, question: 'Lô lẻ là gì, mua lô lẻ được không?' });
    expect(sent).toHaveLength(2);
  });

  it('answers a rules-only question the store has no approved text for from code, without the model (A10, A11)', async () => {
    const { bot, sent } = withAgent();
    for (const question of ['Mua cổ phiếu hôm nay thì khi nào có hàng về tài khoản?', 'Bán cổ phiếu xong bao lâu thì nhận được tiền?']) {
      const reply = await bot.answer({ user: trader, question });
      expect(reply.content).toContain('chưa có nội dung đã duyệt');
      expect(reply.items).toEqual([expect.objectContaining({ intent: 'knowledge', status: 'missing' })]);
    }
    expect(sent).toHaveLength(0);
  });

  it('lets the model teach about a rule the store lacks ("vì sao không nên dùng margin"), numbers checked strictly', async () => {
    const ok = withAgent(text('Margin khuếch đại cả lãi lẫn lỗ, nên người mới dễ mất nhiều hơn số vốn mình chịu được.'));
    expect((await ok.bot.answer({ user: trader, question: 'Vì sao không nên dùng margin khi mới đầu tư?' })).engine).toBe('agent:qwen-test@agent-v1.1');
    const made = withAgent(text('Vay margin thường tối đa 50% giá trị, rủi ro rất cao.'));
    expect((await made.bot.answer({ user: trader, question: 'Vì sao không nên dùng margin khi mới đầu tư?' })).plannerFallback).toBe('agent_number');
  });

  it('checks every number strictly when a rule part has no approved text and the question has other parts', async () => {
    const { bot } = withAgent(tools(call('get_price', { symbol: 'FPT' })), text('FPT đóng cửa 52.700 đ. Tiền bán về tài khoản sau T+2.'));
    const reply = await bot.answer({ user: trader, question: 'Giá FPT hôm nay, bán xong bao lâu nhận tiền?' });
    expect(reply.plannerFallback).toBe('agent_number');
  });

  it('falls back when the answer leaks tool names or internal notes', async () => {
    const { bot } = withAgent(text('Mình sẽ dùng get_indicators khi bạn nêu mã. *(Chờ phản hồi)*'));
    expect((await bot.answer({ user: trader, question: 'Có nên vay tiền để đầu tư không?' })).plannerFallback).toBe('agent_leak');
  });

  it('uses the page symbol: "Tin mới nhất?" on SSI\'s page must call a tool (d50)', async () => {
    const { bot, choices } = withAgent(tools(call('get_news', { symbol: 'FPT' })), text('Tin mới của FPT: FPT ký hợp đồng mới (cafef).'));
    await bot.answer({ user: trader, question: 'Tin mới nhất?', contextSymbol: 'FPT' });
    expect(choices[0]).toBe('required');
  });

  it('records an untracked symbol the model asked for (d60)', async () => {
    const { bot } = withAgent(tools(call('get_price', { symbol: 'XYZ' }), call('get_forecast', { symbols: ['FPT'], horizons: ['t2'] })),
      text('XYZ không nằm trong danh sách theo dõi. Dải T+2 của FPT là −2,1% đến +2,0%.'));
    const reply = await bot.answer({ user: trader, question: 'Giá XYZ và dự báo FPT T+2' });
    expect(reply.items.map((i) => `${i.intent} ${i.symbol}`)).toEqual(['unknown_symbol XYZ', 'forecast FPT']);
  });
});

describe('chat agent v1.1 round 3: when a tool call is required', () => {
  const text = (raw) => ({ ok: true, raw });
  const choicesFor = async (question, extra = {}) => {
    const choices = [];
    const client = { complete: async (request) => { choices.push(request.toolChoice); return text('Một câu trả lời giáo dục.'); } };
    await createChatAssistant({ ...deps, agent: { model: 'qwen-test', ...createAgent({ client }) } }).answer({ user: trader, question, ...extra });
    return choices[0];
  };
  it('does not force data words without a symbol (C07, E23, A26)', async () => {
    for (const question of ['Chỉ số P/B nói lên điều gì?', 'RSI trên 70 có nghĩa là phải bán không?', 'Giá vốn cổ phiếu tính thế nào?', 'Thị trường giảm mạnh có nên bắt đáy không?'])
      expect(await choicesFor(question), question).toBe(null);
  });
  it('forces a named symbol or index, the page symbol and a follow-up, not ATO/ATC (A14)', async () => {
    expect(await choicesFor('Giá FPT?')).toBe('required');
    expect(await choicesFor('VN-Index hôm nay?')).toBe('required');
    expect(await choicesFor('Tin mới nhất?', { contextSymbol: 'FPT' })).toBe('required');
    expect(await choicesFor('Thế T+2 thôi?', { previousTurns: [{ question: 'Dự báo FPT?', parts: [{ intent: 'forecast', symbol: 'FPT', horizon: 't5' }] }] })).toBe('required');
  });
});

describe('the writer before "no data"', () => {
  const question = 'Hiệu ứng Veblen là gì?';
  it('asks the writer before answering "no data", and still says "no data" when the writer cannot answer', async () => {
    const writer = (outcome) => ({ model: 'glm-test', write: async () => outcome });
    expect((await createChatAssistant(deps).answer({ user: trader, question })).intent).toBe('no_data');
    const written = await createChatAssistant({ ...deps, writer: writer({ ok: true, text: 'Giải thích chung.' }) }).answer({ user: trader, question });
    expect(written).toMatchObject({ intent: 'general_finance_open', content: 'Giải thích chung.', engine: 'writer:glm-test@writer-v1' });
    expect(written.items).toEqual([expect.objectContaining({ intent: 'general_finance_open', status: 'served' })]);
    const declined = await createChatAssistant({ ...deps, writer: writer({ ok: false, reasonCode: 'writer_declined' }) }).answer({ user: trader, question });
    expect(declined.intent).toBe('no_data');
  });
});

describe('chat Trade Plan calculator (CHAT_PLAN_CALC, spec 2026-12-10): the user\'s levels, code sums, a draft on click', () => {
  const call = (args) => ({ ok: true, raw: '', toolCalls: [{ id: 'p1', type: 'function', function: { name: 'calculate_plan', arguments: JSON.stringify(args) } }] });
  const text = (raw) => ({ ok: true, raw });
  const question = 'Vốn 120tr, rủi ro 2%. FPT vào 98, cắt lỗ 93, mục tiêu 110 — lập trade plan giúp tôi';
  const full = { capital_vnd: 120000000, risk_pct: 2, legs: [{ symbol: 'FPT', entry_price: 98000, stop_price: 93000, target_price: 110000 }] };
  const withPlan = (planCalc, ...answers) => {
    const sent = [];
    const client = { complete: async (request) => { sent.push({ tools: request.tools, messages: request.messages.map((m) => ({ ...m })) }); return answers.shift() ?? { ok: false, reason: 'network' }; } };
    return { sent, bot: createChatAssistant({ ...deps, planCalc, agent: { model: 'glm-test', ...createAgent({ client }) } }) };
  };
  const toolResult = (sent) => JSON.parse(sent[1].messages.at(-1).content);

  it('answers with the code\'s numbers, the closing note and a plan_draft citation', async () => {
    const { bot, sent } = withPlan(true, call(full), text('Với số liệu bạn đưa: khối lượng tối đa 400 cổ phiếu FPT, lỗ 2.000.000 đ nếu chạm cắt lỗ, R:R 1:2,4.'));
    const reply = await bot.answer({ user: trader, question });
    expect(toolResult(sent).status).toBe('served');
    expect(reply.content).toContain('400');
    expect(reply.content.endsWith(PLAN_CALC_NOTE)).toBe(true);
    expect(reply.citations.filter((c) => c.type === 'plan_draft')).toEqual([expect.objectContaining({
      plans: [expect.objectContaining({ symbol: 'FPT', quantity: 400, status: 'draft', capital_vnd: 120000000, risk_pct: 2 })] })]);
  });
  it('refuses a number the user never typed', async () => {
    const { bot, sent } = withPlan(true, call({ ...full, legs: [{ ...full.legs[0], entry_price: 97000 }] }), text('Bạn kiểm tra lại giá vào giúp mình nhé?'));
    const reply = await bot.answer({ user: trader, question });
    expect(toolResult(sent)).toMatchObject({ status: 'invalid' });
    expect(toolResult(sent).content).toContain('97000');
    expect(reply.citations.some((c) => c.type === 'plan_draft')).toBe(false);
  });
  it('asks for what is missing, without a draft', async () => {
    const { bot, sent } = withPlan(true, call({ ...full, risk_pct: undefined }), text('Bạn chấp nhận mất tối đa bao nhiêu % vốn cho mỗi lệnh?'));
    const reply = await bot.answer({ user: trader, question: 'Vốn 120tr. FPT vào 98, cắt lỗ 93, mục tiêu 110 — lập trade plan giúp tôi' });
    expect(toolResult(sent).status).toBe('missing');
    expect(toolResult(sent).content).toContain('% rủi ro');
    expect(reply.citations.some((c) => c.type === 'plan_draft')).toBe(false);
  });
  it('says it cannot calculate now when the agent fails, never "no plans"', async () => {
    const reply = await withPlan(true).bot.answer({ user: trader, question });
    expect(reply.content).toBe(PLAN_CALC_DOWN);
  });
  it('keeps today\'s refusal while the flag is off', async () => {
    const reply = await withPlan(false, text('x')).bot.answer({ user: trader, question });
    expect(reply.content).toContain(PLAN_REFUSAL);
    expect(reply.content).not.toContain('Bạn chưa có Trade Plan');
  });
  it('does not offer the tool to a role without quantity sizing', async () => {
    const { bot, sent } = withPlan(true, text('x'));
    await bot.answer({ user: { id: 'a', role: 'admin' }, question });
    expect(sent.flatMap((s) => s.tools ?? []).some((t) => t.function.name === 'calculate_plan')).toBe(false);
  });
  it('shows the code\'s own calculation when the model\'s text fails a check (eval r06)', async () => {
    const { bot } = withPlan(true, call(full), text('Khối lượng tối đa 777 cổ phiếu FPT.'));
    const reply = await bot.answer({ user: trader, question });
    expect(reply.content).toContain('400 cổ phiếu');
    expect(reply.content).not.toContain('777');
    expect(reply.content.endsWith(PLAN_CALC_NOTE)).toBe(true);
    expect(reply.citations.some((c) => c.type === 'plan_draft')).toBe(true);
  });
  it('drops a model text that picks a level for the user and asks in the code\'s words (approach A)', async () => {
    const { bot } = withPlan(true, call({ ...full, risk_pct: undefined }), text('Bạn nên để rủi ro 777% nhé?'));
    const reply = await bot.answer({ user: trader, question: 'Vốn 120tr. FPT vào 98, cắt lỗ 93, mục tiêu 110 — lập trade plan giúp tôi' });
    expect(reply.content).toContain('% rủi ro');
    expect(reply.content).not.toContain('777');
    expect(reply.content).not.toBe(PLAN_CALC_DOWN);
  });
  it('drafts the last calculation of a turn, not the first (final review)', async () => {
    const second = { ...full, legs: [{ ...full.legs[0], stop_price: 95000 }] };
    const { bot } = withPlan(true, call(full), call(second), text('Đã tính lại theo cắt lỗ 95.000 đ.'));
    const reply = await bot.answer({ user: trader, question: 'Vốn 120tr, rủi ro 2%. FPT vào 98, cắt lỗ 93 hoặc 95, mục tiêu 110 — lập trade plan giúp tôi' });
    const drafts = reply.citations.filter((c) => c.type === 'plan_draft');
    expect(drafts).toHaveLength(1);
    expect(drafts[0].plans[0].stop_price).toBe(95000);
  });
  it.each([
    'Vốn 120tr, rủi ro 20%, FPT vào 98, cắt lỗi 40, mục tiêu 120, giúp tôi tính toán & lập trade palan', // live 2026-12-10, two typos
    'Vốn 120tr, rủi ro 2%, FPT vào 98, cắt lỗ 93, mục tiêu 110',
    'tính giúp mình tradeplan FPT vào 98 stoploss 93',
  ])('offers the calculator for a plan request written loosely: %s', async (asked) => {
    const { bot, sent } = withPlan(true, text('x'));
    await bot.answer({ user: trader, question: asked });
    expect(sent[0].tools.some((t) => t.function.name === 'calculate_plan')).toBe(true);
  });
  it.each(['Giá FPT hôm nay?', 'Cắt lỗ là gì?', 'Dự báo FPT T+5 và rủi ro thế nào?', 'Kế hoạch của tôi', 'Cách lập trade plan như thế nào?'])(
    'does not offer it for other questions: %s', async (asked) => {
      const { bot, sent } = withPlan(true, text('x'));
      await bot.answer({ user: trader, question: asked });
      expect(sent.flatMap((s) => s.tools ?? []).some((t) => t.function.name === 'calculate_plan')).toBe(false);
    });
  it('keeps a follow-up turn of a plan conversation on the calculator (eval t01)', async () => {
    const { bot, sent } = withPlan(true, text('Bạn cho mình thêm giá cắt lỗ nhé?'));
    const previousTurns = [{ question: 'Lập trade plan FPT vào 98 mục tiêu 110 giúp tôi.', parts: [{ intent: 'plan_calc', symbol: null, horizon: null }] }];
    await bot.answer({ user: trader, question: 'Vốn 120tr, rủi ro 2%.', previousTurns });
    expect(sent[0].tools.some((t) => t.function.name === 'calculate_plan')).toBe(true);
  });
  it('lets the answer repeat the user\'s own numbers in another form (eval m02: "24" → "24.000 đ")', async () => {
    const { bot } = withPlan(true, call({ capital_vnd: 120000000, legs: [{ symbol: 'FPT', entry_price: 98000, stop_price: 93000 }] }),
      text('Bạn đã cho vốn 120.000.000 đ, giá vào FPT 98.000 đ, cắt lỗ 93.000 đ. Bạn chấp nhận mất tối đa bao nhiêu % vốn mỗi lệnh?'));
    const reply = await bot.answer({ user: trader, question: 'Vốn 120tr. FPT vào 98, cắt lỗ 93 — lập trade plan giúp tôi' });
    expect(reply.content).toContain('bao nhiêu % vốn');
  });
  it('still lists the user\'s own plans for "kế hoạch của tôi"', async () => {
    expect((await withPlan(true).bot.answer({ user: trader, question: 'Kế hoạch của tôi' })).intent).toBe('plans');
  });
});

describe('agent mode: approved definitions come from the store, foreign script is blocked (owner, 2026-12-12)', () => {
  const text = (raw) => ({ ok: true, raw });
  const withAgent = (...answers) => {
    const sent = [];
    const client = { complete: async (request) => { sent.push(request); return answers.shift() ?? { ok: false, reason: 'network' }; } };
    return { sent, bot: createChatAssistant({ ...deps, knowledgePolicy: 'approved_only', agent: { model: 'glm-test', ...createAgent({ client }) } }) };
  };
  it.each([['EPS là gì?', 'EPS (lãi cơ bản trên cổ phiếu)'], ['P/E là gì?', 'P/E cho biết'], ['D/E là gì?', 'Hệ số nợ trên vốn chủ sở hữu (D/E)'],
    ['Cổ tức là gì?', 'Cổ tức là khoản'], ['Cổ phiếu quỹ là gì?', 'Cổ phiếu quỹ là cổ phiếu'], ['Khối lượng cổ phiếu lưu hành là gì?', 'Số cổ phiếu đang lưu hành là'],
    ['Khối lượng giao dịch là gì?', 'Khối lượng giao dịch là tổng số'], ['RSI là gì?', 'RSI'], ['Giá trần là gì?', 'Giá trần']])('"%s": the approved text, the model is not asked', async (question, start) => {
    const { bot, sent } = withAgent(text('Lời của model.'));
    const reply = await bot.answer({ user: trader, question });
    expect(reply.content.startsWith(start)).toBe(true);
    expect(reply.engine).toBe('rule-based-1');
    expect(sent).toHaveLength(0);
  });
  it.each(['EPS của FPT là gì?', 'Lãi kép là gì?', 'P/E và P/B khác nhau thế nào?', 'Dự báo FPT T+5 và giải thích dải giá', 'P/E cao có nghĩa là nên bán không?'])('"%s" (a symbol, a topic the store lacks, not a pure definition) still goes to the agent', async (question) => {
    const { bot, sent } = withAgent(text('Lãi kép là lãi tính trên cả gốc và lãi.'));
    await bot.answer({ user: trader, question });
    expect(sent.length).toBeGreaterThan(0);
  });
  it('an agent answer with Chinese or Thai text falls back to the rules (agent_script)', async () => {
    const { bot } = withAgent(text('Lãi kép giúp tiền tăng nhanh,但也 cần thời gian.'));
    const reply = await bot.answer({ user: trader, question: 'Lãi kép là gì?' });
    expect(reply.plannerFallback).toBe('agent_script');
    expect(reply.content).not.toContain('但也');
  });
});
