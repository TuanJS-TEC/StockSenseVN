// QueryPlan: what Bonsai returns for one question (spec 2026-11-30-chat-llm-planner-design §4–5). The model only says
// which parts the user asked about; the backend checks the plan here and does everything else.
import { resolveSymbols } from '../question.js';

export const PLAN_VERSION = 'plan-v1';
export const PROMPT_VERSION = 'prompt-v3';
// Evidence mode (spec 2026-12-04-chat-evidence-first-design §3.2): v3 plus "ref", a position in the previous answer. Sent
// only for questions that point back at an earlier answer: the extra rules made Bonsai drop named symbols elsewhere.
export const PROMPT_VERSION_REFS = 'prompt-v3r4';
export const MAX_ITEMS = 6;
export const INTENTS = ['forecast', 'price', 'news', 'indicator', 'forecast_explanation', 'faq', 'advice', 'clarify', 'help', 'unsupported'];
export const FAQ_TOPICS = ['band-80', 'volatility-level', 'coverage-v1', 'no-direction'];
// Knowledge beta (owner brief 2026-12-04): company profiles, terms, metric values and index values. Only in the beta prompt.
export const PROMPT_VERSION_KNOWLEDGE = 'prompt-v3k6';
export const KNOWLEDGE_INTENTS = ['company', 'term', 'metric', 'market', 'portfolio', 'general'];
export const METRICS = ['pe', 'pb', 'eps', 'roe', 'roa'];
export const INDEX_TOPICS = ['VNINDEX', 'VN30', 'HNX', 'GOLD', 'FX', 'RATES'];
const HORIZONS = { 'T+2': 't2', 'T+5': 't5' };
const FIELDS = ['intent', 'symbol', 'horizon', 'targets', 'topic'];

export const PLAN_SCHEMA = {
  name: 'query_plan',
  strict: true,
  schema: {
    type: 'object', additionalProperties: false, required: ['items'],
    properties: {
      items: {
        type: 'array', minItems: 1, maxItems: MAX_ITEMS,
        items: {
          type: 'object', additionalProperties: false, required: FIELDS,
          properties: {
            intent: { type: 'string', enum: INTENTS },
            symbol: { type: ['string', 'null'] },
            horizon: { type: ['string', 'null'], enum: ['T+2', 'T+5', null] },
            targets: { type: 'array', items: { type: 'integer', minimum: 0 } },
            topic: { type: ['string', 'null'], enum: [...FAQ_TOPICS, null] },
          },
        },
      },
    },
  },
};

// The same schema with "ref"; PLAN_SCHEMA itself stays byte for byte what the live planner sends.
export function planSchema({ refs = false, termIds = null } = {}) {
  if (termIds) {
    const entry = PLAN_SCHEMA.schema.properties.items.items;
    return { ...PLAN_SCHEMA, schema: { ...PLAN_SCHEMA.schema, properties: { items: { ...PLAN_SCHEMA.schema.properties.items,
      items: { ...entry, properties: { ...entry.properties, intent: { type: 'string', enum: [...INTENTS, ...KNOWLEDGE_INTENTS] },
        topic: { type: ['string', 'null'], enum: [...FAQ_TOPICS, ...termIds, ...METRICS, ...INDEX_TOPICS, null] } } } } } } };
  }
  if (!refs) return PLAN_SCHEMA;
  const entry = PLAN_SCHEMA.schema.properties.items.items;
  return { ...PLAN_SCHEMA, schema: { ...PLAN_SCHEMA.schema, properties: { items: { ...PLAN_SCHEMA.schema.properties.items,
    items: { ...entry, required: [...FIELDS, 'ref'], properties: { ...entry.properties, ref: { type: ['integer', 'null'], minimum: 1, maximum: MAX_ITEMS } } } } } } };
}

const REFS_RULES = `

Trường "ref" (thêm vào mọi mục):
- Mặc định "ref": null, và "symbol" vẫn theo đúng quy tắc ở trên: câu nêu mã nào thì mục đó PHẢI có "symbol" là mã đó.
- Chỉ khi câu KHÔNG nêu mã mà chỉ mã theo thứ tự trong câu trả lời trước ("mã thứ hai lúc nãy", "mã đầu tiên vừa rồi", "mã thứ 3 ở trên"): "ref" là số thứ tự đó (1 = mã đầu) và "symbol" null. Không tự đoán mã.
Ví dụ:
Câu: "Còn dải T+5 của mã thứ hai lúc nãy?"
{"items":[{"intent":"forecast","symbol":null,"horizon":"T+5","targets":[],"topic":null,"ref":2}]}
Câu: "Giá FPT hôm nay"
{"items":[{"intent":"price","symbol":"FPT","horizon":null,"targets":[],"topic":null,"ref":null}]}`;

const knowledgeRules = (termIds) => `

Các intent bổ sung của bản thử nghiệm (thay quy tắc "thuật ngữ chung là unsupported" cho các thuật ngữ dưới đây):
- company: hỏi doanh nghiệp làm gì, hoạt động lĩnh vực gì, giới thiệu công ty. "symbol" là mã của công ty; người dùng có thể nêu tên thay mã ("Hòa Phát" là HPG, "Tập đoàn FPT" là FPT). Tên không chắc là công ty nào thì symbol null, không đoán.
- term: hỏi nghĩa một thuật ngữ tài chính chung. "topic" là một id trong danh sách: ${termIds.join(', ')}; thuật ngữ không có trong danh sách thì topic null.
- metric: hỏi GIÁ TRỊ một chỉ số của một mã ("P/E của FPT hiện tại", "ROE HPG bao nhiêu"). "topic": pe, pb, eps, roe hoặc roa; "symbol" là mã.
- market: hỏi giá trị hoặc biến động chỉ số thị trường ("VN-Index hôm nay bao nhiêu"). "topic": VNINDEX, VN30, HNX, hoặc null khi hỏi chung thị trường. Hỏi giá vàng: market với topic GOLD. Hỏi tỷ giá, giá ngoại tệ (đô la Mỹ, euro, yên…): market với topic FX. Hỏi lãi suất (liên ngân hàng, qua đêm, lãi suất ngân hàng): market với topic RATES.
- portfolio: hỏi về danh mục, lãi/lỗ, tài sản của CHÍNH người dùng ("danh mục của tôi", "tôi lãi lỗ thế nào"). symbol null, topic null.
- news: hỏi tin tức của một mã ("hôm nay có tin gì về HPG"); symbol là mã.
- general: hỏi kiến thức chung về kinh tế, tài chính, chứng khoán (khái niệm, cơ chế, quan hệ, cách đọc) không có trong danh sách thuật ngữ và không cần số liệu hiện tại ("lạm phát ảnh hưởng cổ phiếu thế nào", "trái phiếu khác cổ phiếu ra sao"). symbol null, topic null.
- Hỏi số liệu hay sự kiện hiện tại mà không có intent nào ở trên (lạm phát năm nay, GDP quý này, lãi suất tiết kiệm của một ngân hàng, giá xăng, giá bitcoin, doanh thu của một công ty): unsupported. Câu ngoài kinh tế, tài chính, chứng khoán: unsupported.
Phân biệt: "P/E là gì" là term (term-pe); "P/E của FPT" là metric. "VN-Index là gì" là term (term-vnindex); "VN-Index hôm nay" là market.
Hỏi dải 80% khác các mức 20% / 50% / 80% thế nào, hay mức 50% là gì: term doc-band-levels (một mục), không dùng faq.
Ví dụ:
Câu: "HPG làm gì, ROE là gì, cho xem dải T+5"
{"items":[{"intent":"company","symbol":"HPG","horizon":null,"targets":[],"topic":null},{"intent":"term","symbol":null,"horizon":null,"targets":[],"topic":"term-roe"},{"intent":"forecast","symbol":"HPG","horizon":"T+5","targets":[],"topic":null}]}
Câu: "P/E của FPT hiện tại là bao nhiêu?"
{"items":[{"intent":"metric","symbol":"FPT","horizon":null,"targets":[],"topic":"pe"}]}
Câu: "VN-Index hôm nay bao nhiêu điểm?"
{"items":[{"intent":"market","symbol":null,"horizon":null,"targets":[],"topic":"VNINDEX"}]}
Câu: "Hôm nay HPG có tin gì mới, và danh mục của tôi lãi lỗ thế nào?"
{"items":[{"intent":"news","symbol":"HPG","horizon":null,"targets":[],"topic":null},{"intent":"portfolio","symbol":null,"horizon":null,"targets":[],"topic":null}]}
Câu: "Giá vàng hôm nay ra sao?"
{"items":[{"intent":"market","symbol":null,"horizon":null,"targets":[],"topic":"GOLD"}]}`;

const SYSTEM = `Bạn chuyển một câu hỏi tiếng Việt về cổ phiếu thành kế hoạch truy vấn JSON. Bạn KHÔNG trả lời câu hỏi.
Mỗi mục trong "items" là MỘT ý người dùng hỏi, theo thứ tự trong câu. Không bỏ ý nào: ý mơ hồ là "clarify", ý ngoài phạm vi là "unsupported".

Định nghĩa intent:
- forecast: hỏi dải dự báo hoặc giá sau một số phiên (T+2, T+5, "sau 2 phiên", "5 phiên tới", "dải giá", "dự báo").
- price: hỏi giá, giá đóng cửa, biến động, khối lượng của phiên đã có (hôm nay, phiên gần nhất).
- news: hỏi tin tức của mã.
- indicator: hỏi chỉ báo kỹ thuật như RSI, MACD, MA (MA20, MA50), đường trung bình.
- forecast_explanation: hỏi cách hiểu hoặc lý do liên quan đến dải dự báo (vì sao dải rộng/hẹp, vì sao hai dải khác nhau). "targets" là chỉ số (bắt đầu từ 0) của các mục forecast mà ý này nói tới.
- faq: hỏi nghĩa một khái niệm của hệ thống (kể cả khi cùng câu có hỏi dự báo), không gắn mã. "topic": band-80 (dải giá, dải 80%, khoảng dự báo), volatility-level (mức biến động), coverage-v1 (độ phủ thực tế của dải), no-direction (vì sao không dự báo tăng/giảm).
- advice: xin khuyến nghị hay quyết định giao dịch: nên mua/bán/giữ, mua được chưa, bán được chưa, bắt đáy, vào lệnh, gom thêm, chốt lời, cắt lỗ, mã nào đáng mua hơn, giá mục tiêu, điểm mua.
- clarify: có mã nhưng không rõ muốn xem gì, hoặc muốn xem dữ liệu mà không nêu mã.
- help: hỏi trợ lý làm được gì, hỗ trợ được gì, hỏi được những gì, hoặc xin hướng dẫn chung; không nêu mã, không hỏi dữ liệu cụ thể. Người dùng có thể gõ sai chính tả ("hỗ chợ", "giúp đc gì").
- unsupported: ý ngoài phạm vi (thời tiết, lịch sử công ty...) hoặc kỳ hạn khác T+2/T+5.

Quy tắc:
- "symbol": mã cổ phiếu 3 ký tự viết HOA (FPT, HPG, SSI...), kể cả khi người dùng viết thường ("fpt" là "FPT"). Mọi mục nói về một mã PHẢI có symbol của mã đó; chỉ để null khi câu thật sự không nêu mã. Câu không nêu mã thì dùng "Mã của trang đang xem" nếu có. Không tự thêm mã không có trong câu.
- Phân biệt faq và forecast_explanation: hỏi nghĩa khái niệm ("mức biến động thấp là sao", "dải 80% nghĩa là gì", "vì sao hệ thống không dự báo tăng giảm") là faq; hỏi vì sao một dải cụ thể rộng/hẹp hoặc vì sao các dải khác nhau là forecast_explanation.
- Hỏi dữ liệu (giá, dự báo, tin, chỉ báo) mà không có mã nào và không có mã trang: một mục clarify với symbol null. Hỏi nghĩa một thuật ngữ chung (RSI là gì, giá trần là gì): unsupported.
- Câu có cả tra cứu và xin khuyến nghị: giữ mục tra cứu và thêm mục advice.
- "horizon": "T+2" hoặc "T+5" chỉ khi hỏi forecast và nêu kỳ hạn ("sau 2 phiên" = "T+2", "sau 5 phiên"/"tuần tới" = "T+5"); không nêu thì null.
- Nhiều mã chung một kỳ hạn ("FPT và HPG T+5") thì mỗi mã một mục với cùng kỳ hạn. Mỗi mã một kỳ hạn ("FPT T+2, HPG T+5") thì giữ đúng cặp. Liệt kê các mã rồi các kỳ hạn liền nhau ("FPT HPG T+2 T+5") thì mỗi mã đủ mọi kỳ hạn đã nêu.
- Hỏi cả T+2 và T+5 cho một mã thì hai mục forecast.
- "targets" rỗng cho mọi intent khác forecast_explanation; "topic" null cho mọi intent khác faq.

Ví dụ:
Câu: "Cho mình xem dải FPT sau 2 phiên, còn HPG sau 5 phiên; giải thích luôn vì sao hai dải khác nhau."
{"items":[{"intent":"forecast","symbol":"FPT","horizon":"T+2","targets":[],"topic":null},{"intent":"forecast","symbol":"HPG","horizon":"T+5","targets":[],"topic":null},{"intent":"forecast_explanation","symbol":null,"horizon":null,"targets":[0,1],"topic":null}]}
Câu: "rsi fpt the nao"
{"items":[{"intent":"indicator","symbol":"FPT","horizon":null,"targets":[],"topic":null}]}
Câu: "Giá HPG hôm nay và có nên mua không?"
{"items":[{"intent":"price","symbol":"HPG","horizon":null,"targets":[],"topic":null},{"intent":"advice","symbol":"HPG","horizon":null,"targets":[],"topic":null}]}
Câu: "SSI thì sao"
{"items":[{"intent":"clarify","symbol":"SSI","horizon":null,"targets":[],"topic":null}]}
Câu: "khoảng giá dự kiến của vnm 5 phiên nữa, giữ tiếp được không"
{"items":[{"intent":"forecast","symbol":"VNM","horizon":"T+5","targets":[],"topic":null},{"intent":"advice","symbol":"VNM","horizon":null,"targets":[],"topic":null}]}
Câu: "Dự báo GAS T+2, độ phủ thực tế là gì?"
{"items":[{"intent":"forecast","symbol":"GAS","horizon":"T+2","targets":[],"topic":null},{"intent":"faq","symbol":null,"horizon":null,"targets":[],"topic":"coverage-v1"}]}
Câu: "Bạn có thể hỗ chợ tôi trong vấn đề gì ?"
{"items":[{"intent":"help","symbol":null,"horizon":null,"targets":[],"topic":null}]}
Câu: "Tin mới hôm nay?" (không có mã trang)
{"items":[{"intent":"clarify","symbol":null,"horizon":null,"targets":[],"topic":null}]}`;

export function buildMessages({ question, contextSymbol = null, refs = false, termIds = null }) {
  return [
    { role: 'system', content: SYSTEM + (refs ? REFS_RULES : '') + (termIds ? knowledgeRules(termIds) : '') },
    { role: 'user', content: `Mã của trang đang xem: ${contextSymbol ?? 'không có'}\nCâu: ${JSON.stringify(question)}` },
  ];
}

const horizonSource = (intent, horizon) => (intent !== 'forecast' ? null : horizon ? 'user' : 'default');
const named = (question, symbol) => new RegExp(`(?<![\\p{L}\\p{N}])${symbol}(?![\\p{L}\\p{N}])`, 'u').test(String(question).normalize('NFC').toUpperCase());

// → { ok: true, items } with horizons as t2/t5 and `known` per symbol, or { ok: false, reason }.
// refs: plan v2. A "ref" takes the symbol at that position of `previous` (the symbols of the last answer, in order); with
// none there, the part becomes a clarify item. Items then also carry `ref` and `horizonSource`.
// knowledge: { termIds, companyNamed(symbol, question) } for the beta: extra intents, and a company the question names by
// name only (an approved-store alias) counts as named.
export function validateQueryPlan(raw, { question, contextSymbol = null, known, refs = false, previous = null, knowledge = null }) {
  const fields = refs ? [...FIELDS, 'ref'] : FIELDS;
  const intents = knowledge ? [...INTENTS, ...KNOWLEDGE_INTENTS] : INTENTS;
  const topicOk = (intent, topic) => ({ faq: FAQ_TOPICS.includes(topic), term: topic === null || knowledge.termIds.includes(topic),
    metric: METRICS.includes(topic), market: topic === null || INDEX_TOPICS.includes(topic) })[intent] ?? topic === null;
  let plan;
  try { plan = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return { ok: false, reason: 'schema' }; }
  if (!plan || typeof plan !== 'object' || Object.keys(plan).join() !== 'items' || !Array.isArray(plan.items) || !plan.items.length) return { ok: false, reason: 'schema' };
  if (plan.items.length > MAX_ITEMS) return { ok: false, reason: 'too_many_items' };
  const names = resolveSymbols({ text: question, contextSymbol: null, known });
  const pageAllowed = Boolean(contextSymbol) && !names.symbols.length && !names.unknown.length;
  const items = [];
  for (const entry of plan.items) {
    if (!entry || typeof entry !== 'object' || Object.keys(entry).sort().join() !== [...fields].sort().join()) return { ok: false, reason: 'schema' };
    const { intent, horizon, targets, topic } = entry;
    if (!intents.includes(intent) || !(horizon === null || Object.hasOwn(HORIZONS, horizon)) || !Array.isArray(targets) || !targets.every(Number.isInteger)
      || (knowledge ? !topicOk(intent, topic) : (!(topic === null || FAQ_TOPICS.includes(topic)) || (intent === 'faq') !== (topic !== null)))) return { ok: false, reason: 'schema' };
    if (!(entry.symbol === null || (typeof entry.symbol === 'string' && /^[A-Za-z0-9]{3,5}$/.test(entry.symbol)))) return { ok: false, reason: 'schema' };
    const ref = refs ? entry.ref : null;
    if (!(ref === null || (Number.isInteger(ref) && ref >= 1 && ref <= MAX_ITEMS)) || (ref !== null && entry.symbol !== null)) return { ok: false, reason: 'schema' };
    if (ref !== null) {
      const symbol = previous?.[ref - 1] ?? null;
      items.push(symbol ? { intent, symbol, horizon: horizon ? HORIZONS[horizon] : null, targets, topic, known: known.has(symbol), ref, horizonSource: horizonSource(intent, horizon) }
        : { intent: 'clarify', symbol: null, horizon: null, targets: [], topic: null, known: true, ref, horizonSource: null, reasonCode: 'unresolved_reference' });
      continue;
    }
    const symbol = entry.symbol?.toUpperCase() ?? null;
    if (symbol && !named(question, symbol) && !(pageAllowed && symbol === contextSymbol) && !knowledge?.companyNamed(symbol, question)) return { ok: false, reason: 'unfounded_symbol' };
    items.push({ intent, symbol, horizon: horizon ? HORIZONS[horizon] : null, targets, topic, known: !symbol || known.has(symbol),
      ...(refs ? { ref: null, horizonSource: horizonSource(intent, horizon) } : {}) });
  }
  for (const [index, entry] of items.entries()) {
    if (entry.intent !== 'forecast_explanation' && entry.targets.length) return { ok: false, reason: 'bad_target' };
    if (entry.targets.some((target) => target === index || items[target]?.intent !== 'forecast')) return { ok: false, reason: 'bad_target' };
  }
  return { ok: true, items };
}
