// EvidenceBundle (spec 2026-12-04-chat-evidence-first-design §3.3): every fact an answer may show, with its unit, the
// session or dates it is valid for and the record it comes from. Only the backend builds facts; the model never does.
import { buildBoardQuote } from '@stocksense/core/price-board';
import { changeOver } from '@stocksense/core/indicators';
import { EXPERIMENTAL_FORECAST_NOTE } from '@stocksense/core/disclaimer';
import { BAND_NOTE, buildCard } from '../forecast-cards.js';
import { withBudget } from '../budget.js';
import { DIRECTION_NOTE, NO_DATA, UNANSWERED } from '../texts.js';
import { formatFact } from './render.js';
import { newsPart, portfolioPart, quoteGroup, quotePart, ratesPart } from './tools.js';
import { published } from '../knowledge/retriever.js';
import { generalPart } from './general.js';

export const FORMULAS = {
  exchange_reference: { id: 'exchange_reference', version: 1, text: 'giá tham chiếu theo quy tắc sàn từ giá đóng cửa phiên trước (đã điều chỉnh sự kiện quyền)' },
  change_vs_reference: { id: 'change_vs_reference', version: 1, text: 'đóng cửa − tham chiếu; phần trăm = chênh lệch / tham chiếu × 100, làm tròn 2 chữ số' },
  pct_change_adjusted: { id: 'pct_change_adjusted', version: 1, text: '(giá điều chỉnh cuối / giá điều chỉnh n phiên trước − 1) × 100, làm tròn 2 chữ số' },
  band_price: { id: 'band_price', version: 1, text: 'giá đóng cửa phiên dữ liệu × (1 + biên dải), làm tròn 0,001 rồi hiển thị số nguyên' },
  band_width_pp: { id: 'band_width_pp', version: 1, text: '(biên trên − biên dưới) × 100, làm tròn 0,1 điểm %' },
  exchange_limits: { id: 'exchange_limits', version: 1, text: 'giá trần/sàn theo biên độ của sàn tính từ giá tham chiếu' },
};
const SESSIONS = { t2: 2, t5: 5 };
const LABEL = { price: 'giá', forecast: 'dự báo' };

const formulaRef = (name) => ({ id: FORMULAS[name].id, version: FORMULAS[name].version });

// Facts of one session's price. Day values are unadjusted (as traded); period changes use adjusted closes.
export function priceFacts({ symbol, info, bars, latestSession = null }) {
  const part = `price:${symbol}`;
  const last = bars.at(-1);
  const prev = bars.at(-2) ?? null;
  const quote = buildBoardQuote(info.exchange, last, prev);
  const source = `price:${symbol}/${quote.date}`;
  const asOf = { session: quote.date };
  const status = latestSession && quote.date < latestSession ? 'stale' : 'available';
  const fact = (field, value, unit, extra = {}) => ({ id: `${part}.${field}`, part, symbol, field, value, unit, kind: 'market', asOf, source, status: value == null ? 'missing' : status, ...extra });
  const adjusted = bars.map((bar) => ({ ...bar, close: bar.adjClose ?? bar.close }));
  const back = (n) => bars[bars.length - 1 - n];
  const derived = (field, value, unit, formula, inputs, rounding) => fact(field, value, unit, { kind: 'derived', formula: formulaRef(formula), inputs, rounding, assumptions: [] });
  return [
    fact('exchange', info.exchange, 'text'),
    fact('session', quote.date, 'date'),
    ...['open', 'high', 'low', 'close'].map((field) => fact(field, quote[field], 'vnd', { priceBasis: 'unadjusted' })),
    ...(prev ? [fact('prev_close', prev.close, 'vnd', { priceBasis: 'unadjusted', asOf: { session: prev.date }, source: `price:${symbol}/${prev.date}` })] : []),
    derived('reference', quote.reference, 'vnd', 'exchange_reference', [`${part}.prev_close`], 'bước giá của sàn'),
    derived('change', quote.change, 'vnd_change', 'change_vs_reference', [`${part}.close`, `${part}.reference`], 'không làm tròn'),
    derived('change_pct', quote.changePercent, 'pct', 'change_vs_reference', [`${part}.close`, `${part}.reference`], '2 chữ số thập phân'),
    derived('ceiling', quote.ceiling, 'vnd', 'exchange_limits', [`${part}.reference`], 'bước giá của sàn'),
    derived('floor', quote.floor, 'vnd', 'exchange_limits', [`${part}.reference`], 'bước giá của sàn'),
    fact('volume', quote.volume, 'shares'),
    fact('turnover', quote.turnover, 'vnd_total'),
    ...[['change_1w_pct', 5], ['change_1m_pct', 21]].map(([field, n]) => derived(field, changeOver(adjusted, n), 'pct', 'pct_change_adjusted',
      back(n) ? [`${source}#adj_close`, `price:${symbol}/${back(n).date}#adj_close`] : [], '2 chữ số thập phân')),
  ];
}

// Facts of one forecast band, all from that band's own record (never the newest batch). The contract has no direction,
// probability, reason or creation time, so there are no such facts.
export function forecastFacts(card) {
  const part = `forecast:${card.symbol}:${card.horizon}`;
  const source = `forecast:${card.batchId}/${card.symbol}/${card.horizon}`;
  const asOf = { dataDate: card.dataDate, dueDate: card.dueDate };
  const status = card.status === 'stale' ? 'stale' : 'available';
  const fact = (field, value, unit, extra = {}) => ({ id: `${part}.${field}`, part, symbol: card.symbol, horizon: card.horizon, field, value, unit, kind: 'model',
    asOf, source, status: value == null ? 'missing' : status, modelVersion: card.modelVersion, ...extra });
  const derived = (field, value, unit, formula, inputs, rounding) => fact(field, value, unit, { kind: 'derived', formula: formulaRef(formula), inputs, rounding, assumptions: [] });
  return [
    fact('level', card.riskLevel, 'level'),
    fact('coverage', card.coverage, 'coverage'),
    fact('low_pct', card.lowPct, 'ratio_pct'),
    fact('high_pct', card.highPct, 'ratio_pct'),
    fact('base_close', card.baseClose, 'vnd', { kind: 'market', source: `price:${card.symbol}/${card.dataDate}`, priceBasis: 'unadjusted' }),
    derived('low_price', card.prices?.low ?? null, 'vnd', 'band_price', [`${part}.base_close`, `${part}.low_pct`], '0,001'),
    derived('high_price', card.prices?.high ?? null, 'vnd', 'band_price', [`${part}.base_close`, `${part}.high_pct`], '0,001'),
    derived('width_pp', card.widthPp, 'pp', 'band_width_pp', [`${part}.low_pct`, `${part}.high_pct`], '0,1'),
    fact('data_date', card.dataDate, 'date'),
    fact('due_date', card.dueDate, 'date'),
    fact('model_version', card.modelVersion, 'text'),
  ];
}

const dueNote = (card) => (card.dueDate ? null : card.targetStatus === 'symbol_exception' ? 'đáo hạn chưa xác định (mã tạm ngừng giao dịch trong kỳ)' : 'đáo hạn chưa xác định (chưa xác nhận lịch giao dịch)');
const sessionsLabel = (horizon) => `T+${SESSIONS[horizon]}`;

// items: checked plan items of the evidence route (price, forecast, clarify). `todayNote(date)` says when a session is
// not today's. Each read has its own time budget; a failed read only marks its own parts.
// today: { date, status, open } of Vietnam today (assistant.today()); only needed for premise parts.
// knowledge: the store (knowledge/retriever.js) with { allowDrafts }; question: for terms the plan left without an id.
// Tool groups (CHAT_TOOLS_OFF): a part of a disabled group answers "tool off" and the others still run.
export const TOOL_GROUP = { price: 'market', market: 'market', forecast: 'forecast', company: 'knowledge', term: 'knowledge', metric: 'knowledge',
  news: 'news', quote: 'gold', portfolio: 'portfolio' };
export async function buildBundle({ items, market, board, todayNote = async () => '', today = null, adapterTimeoutMs = 2000, knowledge = null, allowDrafts = false, question = '',
  now = Date.now(), quotes = null, portfolio = null, disabled = new Set(), general = null }) {
  const parts = [];
  const add = (part) => { if (!parts.some((p) => p.key === part.key)) parts.push(part); };
  let defaultHorizon = false;
  for (const item of items) {
    if (item.intent === 'company') { add({ key: `company:${item.symbol ?? `?${parts.length}`}`, intent: 'company', symbol: item.symbol ?? null, horizon: null, factless: true }); continue; }
    if (item.intent === 'term') { add({ key: `term:${item.topic ?? `?${parts.length}`}`, intent: 'term', symbol: null, horizon: null, topic: item.topic ?? null, factless: true }); continue; }
    if (item.intent === 'metric') { add({ key: `metric:${item.symbol}:${item.topic}`, intent: 'metric', symbol: item.symbol, horizon: null, topic: item.topic, factless: true }); continue; }
    if (item.intent === 'general') { add({ key: `general:${parts.length}`, intent: 'general', symbol: null, horizon: null, factless: true, group: 'general' }); continue; }
    if (item.intent === 'market' && item.topic === 'RATES') { add({ key: 'rates:interbank', intent: 'rates', symbol: null, horizon: null, topic: 'RATES', group: 'rates' }); continue; }
    if (item.intent === 'market' && (item.topic === 'GOLD' || item.topic === 'FX')) { add({ key: `quote:${item.topic.toLowerCase()}`, intent: 'quote', symbol: null, horizon: null, topic: item.topic, group: quoteGroup(item.topic) }); continue; }
    if (item.intent === 'market') { add({ key: `market:${item.topic ?? 'all'}`, intent: 'market', symbol: null, horizon: null, topic: item.topic ?? null }); continue; }
    if (item.intent === 'news' && item.symbol) { add({ key: `news:${item.symbol}`, intent: 'news', symbol: item.symbol, horizon: null, factless: true }); continue; }
    if (item.intent === 'portfolio') { add({ key: 'portfolio:self', intent: 'portfolio', symbol: null, horizon: null }); continue; }
    if (item.intent === 'premise') { add({ key: `premise:${item.symbol}`, intent: 'premise', symbol: item.symbol, horizon: null, claim: item.claim }); continue; }
    if (item.intent === 'unsupported') { add({ key: 'unanswered', intent: 'unanswered', symbol: null, horizon: null, status: 'unanswered', reasonCode: null, line: UNANSWERED }); continue; }
    if (item.intent === 'clarify') { add({ key: `clarify:${parts.length}`, intent: 'clarify', symbol: null, horizon: null, status: 'clarify', reasonCode: item.reasonCode ?? null }); continue; }
    if (item.symbol && item.known === false) { add({ key: `unknown:${item.symbol}`, intent: 'unknown_symbol', symbol: item.symbol, horizon: null, status: 'missing', reasonCode: 'unknown_symbol' }); continue; }
    if (item.intent === 'price') add({ key: `price:${item.symbol}`, intent: 'price', symbol: item.symbol, horizon: null });
    if (item.intent === 'forecast') {
      if (!item.horizon) defaultHorizon = true;
      for (const horizon of item.horizon ? [item.horizon] : ['t2', 't5']) add({ key: `forecast:${item.symbol}:${horizon}`, intent: 'forecast', symbol: item.symbol, horizon });
    }
  }
  const info = new Map(board.items.map((entry) => [entry.symbol, entry]));
  const symbolsOf = (intent) => [...new Set(parts.filter((p) => p.intent === intent).map((p) => p.symbol))];
  const read = async (symbols, run) => new Map(await Promise.all(symbols.map(async (symbol) => [symbol, await withBudget(run(symbol), adapterTimeoutMs)])));
  const wantsMarket = parts.some((p) => p.intent === 'market');
  const [priceReads, detailReads, statusRead, summaryRead] = await Promise.all([
    read(symbolsOf('price'), (symbol) => market.prices(symbol, '3m')),
    read(symbolsOf('forecast'), (symbol) => market.symbol(symbol)),
    symbolsOf('forecast').length ? withBudget(market.status(), adapterTimeoutMs) : null,
    wantsMarket ? withBudget(market.summary(), adapterTimeoutMs) : null,
  ]);

  const facts = [];
  const notices = [];
  for (const part of parts) {
    const group = part.group ?? TOOL_GROUP[part.intent];
    if (disabled.has(group)) { Object.assign(part, { status: 'unavailable', reasonCode: 'disabled', line: `Công cụ ${group} đang tắt trong bản thử nghiệm.`, factless: true }); continue; }
    if (part.intent === 'general') { const { timing, ...rest } = await generalPart({ general, question, known: new Set(board.items.map((i) => i.symbol)) }); Object.assign(part, rest, { generalTiming: timing }); continue; }
    if (part.intent === 'news') { Object.assign(part, await newsPart(part, { market, now, question, adapterTimeoutMs })); continue; }
    if (part.intent === 'quote' || part.intent === 'portfolio' || part.intent === 'rates') {
      const got = part.intent === 'quote' ? await quotePart(part, { quotes, adapterTimeoutMs, question })
        : part.intent === 'rates' ? await ratesPart(part, { market, adapterTimeoutMs }) : await portfolioPart(part, { portfolio, question, adapterTimeoutMs });
      const { facts: found = [], notice, ...rest } = got;
      facts.push(...found);
      if (notice) notices.push(notice);
      Object.assign(part, rest, found.length ? {} : { factless: true });
      continue;
    }
    if (part.intent === 'price') {
      const got = priceReads.get(part.symbol);
      const bars = got.ok ? got.value?.items ?? [] : [];
      if (!got.ok) Object.assign(part, { status: 'unavailable', reasonCode: got.reason, line: `Chưa truy xuất được ${LABEL.price} của ${part.symbol} lúc này.` });
      else if (!bars.length) Object.assign(part, { status: 'missing', reasonCode: 'no_prices', line: `${NO_DATA} Chưa có giá của ${part.symbol}.` });
      else {
        const list = priceFacts({ symbol: part.symbol, info: info.get(part.symbol), bars, latestSession: board.date ?? null });
        facts.push(...list);
        const session = list.find((f) => f.field === 'session').value;
        const stale = list[0].status === 'stale';
        Object.assign(part, { status: 'served', freshness: stale ? 'stale' : 'current', sources: [`price:${part.symbol}/${session}`] });
        if (stale) notices.push(`Giá của ${part.symbol} là của phiên ${vnDay(session)}, cũ hơn phiên mới nhất trong hệ thống (${vnDay(board.date)}).`);
        const note = (await todayNote(session)).trim();
        if (note) notices.push(note);
      }
    } else if (part.intent === 'forecast') {
      const got = detailReads.get(part.symbol);
      if (!got.ok) { Object.assign(part, { status: 'unavailable', reasonCode: got.reason, line: `Chưa truy xuất được ${LABEL.forecast} của ${part.symbol} lúc này.` }); continue; }
      const card = buildCard({ symbol: part.symbol, horizon: part.horizon, detail: got.value });
      if (card.status === 'not_modelled') Object.assign(part, { status: 'missing', reasonCode: 'not_modelled', line: `${part.symbol} ${sessionsLabel(part.horizon)}: Hệ thống chưa hỗ trợ phân tích sâu mã này; hiện chỉ có giá cuối ngày trên Bảng giá.` });
      else if (card.status === 'missing') Object.assign(part, { status: 'missing', reasonCode: 'missing', line: `${part.symbol} ${sessionsLabel(part.horizon)}: chưa có dự báo.` });
      else {
        facts.push(...forecastFacts(card));
        Object.assign(part, { status: 'served', freshness: card.status === 'stale' ? 'stale' : 'current', sources: [`forecast:${card.batchId}/${card.symbol}/${card.horizon}`] });
        if (card.status === 'stale') notices.push(`Dự báo ${part.symbol} ${sessionsLabel(part.horizon)} là dự báo cũ ngày ${vnDay(card.dataDate)}, chưa được cập nhật.`);
        const due = dueNote(card);
        if (due) notices.push(`${part.symbol} ${sessionsLabel(part.horizon)}: ${due}.`);
      }
    } else if (part.intent === 'company' || part.intent === 'term') {
      // A plan's term id counts only when the question names that entry; else the question's own alias decides.
      if (part.intent === 'term' && part.topic && knowledge && !knowledge.mentions(part.topic, question)) part.topic = null;
      Object.assign(part, knowledgePart(part, { knowledge, allowDrafts, question }));
      // No published entry for a term: the general explanation answers instead, when it is on.
      if (part.intent === 'term' && part.status !== 'served' && general) {
        const { timing, ...rest } = await generalPart({ general, question, known: new Set(board.items.map((i) => i.symbol)) });
        Object.assign(part, rest, { intent: 'general', generalTiming: timing, factless: true });
      }
    } else if (part.intent === 'metric') {
      Object.assign(part, { status: 'missing', reasonCode: 'no_verified_source',
        line: `Chưa có số ${METRIC_LABEL[part.topic]} đã xác minh cho ${part.symbol}: cần ${METRIC_NEEDS[part.topic]}. Mình không dùng số từ hồ sơ công ty hay báo cáo cũ để gọi là "hiện tại".` });
    } else if (part.intent === 'market') {
      const indices = summaryRead?.ok ? (summaryRead.value?.indices ?? []).filter((i) => !part.topic || i.code === part.topic) : [];
      if (!summaryRead?.ok) Object.assign(part, { status: 'unavailable', reasonCode: summaryRead?.reason ?? 'error', line: 'Chưa truy xuất được chỉ số thị trường lúc này.' });
      else if (!indices.length) Object.assign(part, { status: 'missing', reasonCode: 'no_index', line: `${NO_DATA} Chưa có dữ liệu chỉ số ${part.topic ?? 'thị trường'}.` });
      else {
        const list = indices.flatMap((index) => indexFacts(part.key, index));
        facts.push(...list);
        const date = indices[0].date;
        Object.assign(part, { status: 'served', freshness: 'current', sources: indices.map((i) => `index:${i.code}/${i.date}`), indices: indices.map((i) => i.code) });
        const note = (await todayNote(date)).trim();
        if (note) notices.push(note);
      }
    } else if (part.intent === 'premise') {
      Object.assign(part, checkPremise(part, facts, today));
    } else if (part.intent === 'unknown_symbol') {
      part.line = `${NO_DATA} Mã ${part.symbol} không nằm trong danh sách mã StockSense đang theo dõi.`;
    } else if (part.intent === 'clarify') {
      part.line = 'Mình chưa xác định được mã bạn nhắc tới trong câu trả lời trước. Bạn ghi rõ tên mã giúp mình nhé.';
    }
  }
  if (parts.some((p) => p.intent === 'forecast' && p.status === 'served')) {
    if (defaultHorizon) notices.unshift('Bạn không nêu kỳ hạn nên mình hiện cả T+2 và T+5.');
    const state = statusRead?.ok ? statusRead.value?.state : null;
    notices.push(BAND_NOTE, `${state === 'demo' ? 'Lưu ý: đây là dữ liệu dự báo mẫu vì mô hình chưa được triển khai. ' : state === 'experimental' ? `Lưu ý: ${EXPERIMENTAL_FORECAST_NOTE}. ` : ''}${DIRECTION_NOTE}`);
  }
  return { facts, parts, notices: [...new Set(notices)] };
}

const METRIC_LABEL = { pe: 'P/E', pb: 'P/B', eps: 'EPS', roe: 'ROE', roa: 'ROA' };
const METRIC_NEEDS = { pe: 'giá có mốc phiên và EPS cùng kỳ (thường 4 quý gần nhất) từ báo cáo tài chính có kỳ', pb: 'giá có mốc phiên và giá trị sổ sách trên cổ phiếu của kỳ báo cáo gần nhất',
  eps: 'lợi nhuận cổ đông công ty mẹ và số cổ phiếu bình quân của một kỳ báo cáo', roe: 'lợi nhuận sau thuế và vốn chủ sở hữu cùng kỳ báo cáo', roa: 'lợi nhuận sau thuế và tổng tài sản cùng kỳ báo cáo' };

// Index values as facts (session date, SSI source), for "VN-Index hôm nay bao nhiêu?".
function indexFacts(partKey, index) {
  const base = `${partKey}.${index.code}`;
  const asOf = { session: index.date };
  const source = `index:${index.code}/${index.date}`;
  const fact = (field, value, unit) => ({ id: `${base}.${field}`, part: partKey, symbol: index.code, field, value, unit, kind: 'market', asOf, source, status: value == null ? 'missing' : 'available' });
  return [fact('label', index.label, 'text'), fact('session', index.date, 'date'), fact('value', index.value, 'points'),
    fact('change_points', index.changePoints, 'points_change'), fact('change_pct', index.changePercent, 'pct'), fact('provider', index.source === 'ssi' ? 'SSI' : 'dữ liệu mẫu', 'text')];
}

// A company profile or a term from the approved store: shown as the approved text with its sources, never rewritten.
function knowledgePart(part, { knowledge, allowDrafts, question }) {
  const entry = !knowledge ? null : part.intent === 'company' ? (part.symbol ? knowledge.company(part.symbol) : null) : knowledge.term(part.topic, question);
  const what = part.intent === 'company' ? `hồ sơ công ty${part.symbol ? ` ${part.symbol}` : ''}` : 'mục kiến thức';
  if (!entry) {
    return { status: 'missing', reasonCode: 'no_source', line: part.intent === 'company' && !part.symbol
      ? 'Chưa có hồ sơ công ty đã duyệt khớp tên trong câu hỏi; mình không thay bằng công ty có tên gần giống.'
      : `Chưa có ${what} đã duyệt cho câu hỏi này.` };
  }
  if (!(published(entry) || allowDrafts)) return { status: 'missing', reasonCode: 'not_approved', line: `${part.intent === 'company' ? `Hồ sơ ${entry.title}` : `Mục "${entry.title}"`} đang chờ duyệt nên chưa hiển thị.` };
  const draft = published(entry) ? '' : ' [BẢN NHÁP chưa duyệt — chỉ hiện trên staging]';
  const c = entry.content;
  const head = entry.type === 'company'
    ? `Hồ sơ ${entry.title} (${[entry.legalName, entry.exchange && `sàn ${entry.exchange}`, `mã ${entry.symbol}`].filter(Boolean).join(', ')})${draft}: ${c.summary}`
    : `${entry.title}${draft}: ${c.summary}`;
  const line = [head, c.howToRead && `Cách đọc: ${c.howToRead}`, c.example, c.caveats && `Lưu ý: ${c.caveats}`].filter(Boolean).join(' ');
  return { status: 'served', reasonCode: null, freshness: null, line, sources: [`kb:${entry.id}@${entry.version}`], entry: { id: entry.id, title: entry.title, version: entry.version, sources: entry.sources } };
}

const CLAIMS = { floor: 'giảm sàn', ceiling: 'tăng trần', down: 'giảm', up: 'tăng' };
// "Vì sao X hôm nay giảm sàn?": the move is checked against today's session only. Not today's data → cannot check; data
// against the claim → false premise; data with the claim → the move is real but the system holds no cause. Never a reason.
function checkPremise(part, facts, today) {
  const get = (field) => facts.find((f) => f.id === `price:${part.symbol}.${field}` && (f.status === 'available' || f.status === 'stale'));
  const say = (fact) => formatFact(fact);
  const session = get('session');
  const unanswered = (reasonCode, line) => ({ status: 'unanswered', reasonCode, line });
  if (!session) return unanswered('premise_unverifiable', `Chưa có giá của ${part.symbol} nên mình chưa kiểm được diễn biến hôm nay.`);
  if (today && today.status !== 'unknown' && !today.open) {
    return unanswered('premise_false', `Hôm nay ${vnDay(today.date)} không có phiên giao dịch, nên không có diễn biến giá hôm nay của ${part.symbol}.`);
  }
  if (!today || session.value !== today.date) {
    return unanswered('premise_unverifiable', `Chưa có dữ liệu phiên hôm nay${today ? ` (${vnDay(today.date)})` : ''} của ${part.symbol}, nên mình chưa kiểm được ${part.symbol} có ${CLAIMS[part.claim]} hôm nay hay không; số liệu ở trên là của phiên ${say(session)}, không dùng để kết luận về hôm nay.`);
  }
  const close = get('close'); const change = get('change_pct'); const floor = get('floor'); const ceiling = get('ceiling');
  const held = { floor: close && floor && close.value === floor.value, ceiling: close && ceiling && close.value === ceiling.value,
    down: change && change.value < 0, up: change && change.value > 0 }[part.claim];
  const data = `${part.symbol} đóng cửa ${close ? say(close) : 'chưa có'} (${change ? say(change) : 'chưa có'} so với tham chiếu)${part.claim === 'floor' && floor ? `, giá sàn ${say(floor)}` : ''}${part.claim === 'ceiling' && ceiling ? `, giá trần ${say(ceiling)}` : ''}`;
  return held ? unanswered('no_cause_data', `Dữ liệu phiên ${say(session)} khớp diễn biến ${CLAIMS[part.claim]}: ${data}. Hệ thống không có căn cứ về nguyên nhân nên mình không nêu lý do.`)
    : unanswered('premise_false', `Dữ liệu phiên ${say(session)} không cho thấy ${part.symbol} ${CLAIMS[part.claim]}: ${data}.`);
}

export const vnDay = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' }) : '—');
