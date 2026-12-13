// Tool schemas of the chat agent (spec 2026-12-07-chat-agent-tool-calling-design §2) and their argument checks. Each tool
// runs a handler the rule route already has (assistant.js); the model only chooses which and with what arguments.
import { normalize } from '../policy.js';

export const INDEXES = ['VNINDEX', 'VN30', 'HNX'];
export const MAX_TOOL_SYMBOLS = 3;
const SYMBOL = /^[A-Z0-9]{3,7}$/;
const fn = (name, description, properties, required) => ({ type: 'function', function: { name, description,
  parameters: { type: 'object', additionalProperties: false, required, properties } } });
const symbolList = (description) => ({ type: 'array', items: { type: 'string' }, maxItems: MAX_TOOL_SYMBOLS, description });

export const TOOLS = [
  fn('get_price', 'Giá phiên gần nhất của một mã (đóng/mở cửa, cao/thấp, khối lượng, trần/sàn, thay đổi 1 tuần/1 tháng), '
    + 'hoặc chỉ số thị trường khi symbol là VNINDEX, VN30 hoặc HNX. Dữ liệu cuối ngày.',
  { symbol: { type: 'string', description: 'Mã viết hoa, ví dụ FPT; hoặc VNINDEX/VN30/HNX' } }, ['symbol']),
  fn('get_forecast', 'Dải giá dự báo 80% và mức biến động T+2/T+5 của tối đa 3 mã. Không dự báo chiều tăng/giảm. '
    + 'Dùng cho các cách hỏi: "dự báo", "T+2", "T+5", "sau 2 phiên", "sau 5 phiên", "tuần tới", "dải giá", "khoảng giá dự kiến", '
    + '"biên độ dao động dự kiến", "xu hướng ngắn hạn".',
    { symbols: { ...symbolList('Mã viết hoa'), minItems: 1 },
      horizons: { type: 'array', items: { type: 'string', enum: ['t2', 't5'] }, description: 'Chỉ điền khi người dùng nêu kỳ hạn; không nêu thì bỏ trống để lấy cả T+2 và T+5' } }, ['symbols']),
  fn('get_indicators', 'Chỉ báo kỹ thuật tính từ giá lịch sử của một mã: RSI(14), MA20, MA50, MACD và đường tín hiệu.',
    { symbol: { type: 'string' } }, ['symbol']),
  fn('get_news', 'Tối đa 3 tin gần nhất gắn với một mã (tiêu đề, nguồn, ngày).', { symbol: { type: 'string' } }, ['symbol']),
  fn('search_knowledge', 'Tra kho nội dung đã duyệt: quy định giao dịch chứng khoán Việt Nam (trần, sàn, biên độ, bước giá, lô…), '
    + 'khái niệm của hệ thống (dải 80%, mức biến động, R:R…), thuật ngữ, hồ sơ doanh nghiệp, và ROE, EPS, P/E, P/B của một mã (query là tên chỉ số, ví dụ "P/E", topic concept, điền symbols). '
    + 'Bắt buộc dùng trước khi nêu bất kỳ quy định hay con số nào về thị trường Việt Nam.',
  { query: { type: 'string', description: 'Câu hỏi hoặc khái niệm cần tra, tiếng Việt' },
    symbols: symbolList('Mã liên quan, nếu có'),
    topic: { type: 'string', enum: ['concept', 'company_profile'], description: 'Mặc định concept' } }, ['query']),
];
// Offered only for a Trade Plan request (spec 2026-12-10-chat-plan-calculator-design); the backend does every sum.
const money = (description) => ({ type: 'number', description });
export const PLAN_TOOL = fn('calculate_plan', 'Tính Trade Plan từ CHÍNH các con số người dùng đã gõ: khối lượng tối đa, tiền lỗ nếu chạm cắt lỗ, R:R, '
  + 'vị trí các mức so với dải dự báo T+2/T+5. Chỉ điền số người dùng nêu; người dùng chưa nêu thì BỎ TRỐNG trường đó, '
  + 'không tự chọn hay đoán giá vào, cắt lỗ, mục tiêu, % rủi ro hay cách chia vốn. Giá tính bằng đồng (98 nghìn = 98000).',
{ capital_vnd: money('Tổng vốn, đồng (120tr = 120000000)'), risk_pct: money('% tổng vốn chấp nhận mất mỗi lệnh, ví dụ 2'),
  legs: { type: 'array', minItems: 1, maxItems: MAX_TOOL_SYMBOLS, description: 'Mỗi mã một phần tử',
    items: { type: 'object', additionalProperties: false, required: ['symbol'], properties: {
      symbol: { type: 'string' }, entry_price: money('Giá vào'), stop_price: money('Giá cắt lỗ'), stop_pct: money('Cắt lỗ theo % dưới giá vào'),
      target_price: money('Giá mục tiêu'), target_pct: money('Mục tiêu theo % trên giá vào'), capital_vnd: money('Vốn dành cho mã này, nếu người dùng nêu') } } } },
['legs']);
const PLAN_NUMBERS = ['entry_price', 'stop_price', 'stop_pct', 'target_price', 'target_pct', 'capital_vnd'];
const NAMES = new Set([...TOOLS, PLAN_TOOL].map((tool) => tool.function.name));

// → { ok: true, args } with symbols upper-cased and checked against the board, or { ok: false, message, unknown } for the
// model (unknown: the untracked symbols asked for, so the answer can record them).
export function checkArgs(name, args, { known }) {
  if (!NAMES.has(name)) return { ok: false, message: `Không có tool ${name}.` };
  if (!args || typeof args !== 'object' || Array.isArray(args)) return { ok: false, message: 'Tham số phải là một object JSON.' };
  const unknown = [];
  const symbol = (value, { index = false } = {}) => {
    const upper = typeof value === 'string' ? value.trim().toUpperCase().replace(/^VN-INDEX$/, 'VNINDEX') : '';
    if (index && INDEXES.includes(upper)) return upper;
    if (!SYMBOL.test(upper) || !known.has(upper)) { unknown.push(String(value)); return null; }
    return upper;
  };
  const list = (values) => {
    if (values === undefined) return [];
    if (!Array.isArray(values) || values.length > MAX_TOOL_SYMBOLS) return null;
    return [...new Set(values.map((value) => symbol(value)))];
  };
  const fail = (message) => ({ ok: false, message });
  const notTracked = () => ({ ...fail(`Mã ${unknown.join(', ')} không nằm trong danh sách StockSense đang theo dõi.`),
    unknown: unknown.map((s) => s.trim().toUpperCase()).filter((s) => SYMBOL.test(s)) });
  if (name === 'get_forecast') {
    const symbols = list(args.symbols);
    const horizons = args.horizons ?? [];
    if (!symbols?.length) return fail(`Cần 1 đến ${MAX_TOOL_SYMBOLS} mã.`);
    if (!Array.isArray(horizons) || !horizons.every((h) => h === 't2' || h === 't5')) return fail('horizons chỉ nhận t2, t5.');
    if (unknown.length) return notTracked();
    return { ok: true, args: { symbols, horizons: horizons.length ? [...new Set(horizons)] : ['t2', 't5'] } };
  }
  if (name === 'calculate_plan') {
    const positive = (value) => value === undefined || (typeof value === 'number' && Number.isFinite(value) && value > 0);
    if (!Array.isArray(args.legs) || !args.legs.length || args.legs.length > MAX_TOOL_SYMBOLS) return fail(`legs cần 1 đến ${MAX_TOOL_SYMBOLS} mã.`);
    if (!positive(args.capital_vnd) || !positive(args.risk_pct)) return fail('capital_vnd và risk_pct phải là số lớn hơn 0.');
    const legs = [];
    for (const leg of args.legs) {
      if (!leg || typeof leg !== 'object' || !PLAN_NUMBERS.every((key) => positive(leg[key]))) return fail('Mỗi mã cần symbol; các mức giá phải là số lớn hơn 0.');
      const one = symbol(leg.symbol);
      if (one) legs.push({ symbol: one, ...Object.fromEntries(PLAN_NUMBERS.filter((key) => leg[key] !== undefined).map((key) => [key, leg[key]])) });
    }
    if (unknown.length) return notTracked();
    return { ok: true, args: { ...(args.capital_vnd !== undefined && { capital_vnd: args.capital_vnd }), ...(args.risk_pct !== undefined && { risk_pct: args.risk_pct }), legs } };
  }
  if (name === 'search_knowledge') {
    const symbols = list(args.symbols);
    const topic = args.topic ?? 'concept';
    if (typeof args.query !== 'string' || !args.query.trim() || args.query.length > 300) return fail('query là chuỗi 1–300 ký tự.');
    if (symbols === null) return fail(`Tối đa ${MAX_TOOL_SYMBOLS} mã.`);
    if (!['concept', 'company_profile'].includes(topic)) return fail('topic chỉ nhận concept hoặc company_profile.');
    if (unknown.length && topic !== 'company_profile') return notTracked();
    // Profiles also cover symbols the board does not track (assistant.js companyReply).
    const profiled = [...symbols.filter(Boolean), ...unknown.map((s) => s.trim().toUpperCase()).filter((s) => SYMBOL.test(s))];
    if (topic === 'company_profile' && !profiled.length) return fail('company_profile cần ít nhất một mã.');
    return { ok: true, args: { query: args.query.trim(), symbols: topic === 'company_profile' ? profiled : symbols, topic } };
  }
  const one = symbol(args.symbol, { index: name === 'get_price' });
  return one ? { ok: true, args: { symbol: one } } : notTracked();
}

// Broad questions ("quy định giao dịch chứng khoán Việt Nam cơ bản") browse a category of the store (retriever.related).
const BROAD = [['policy', /(?<![a-z0-9])(?:quy dinh|quy che|quy tac|co che giao dich|luat giao dich|nguyen tac giao dich)(?![a-z0-9])/],
  ['indicator', /(?<![a-z0-9])chi bao(?![a-z0-9])/], ['forecast', /(?<![a-z0-9])du bao(?![a-z0-9])/]];
export const broadCategory = (query) => BROAD.find(([, re]) => re.test(normalize(query)))?.[0] ?? null;

// The approved VN rule entries by the words that name them (eval 2026-12-07: "một lô" is no alias, and content matching
// read "ATO" or "phí" as the reference price). Matched on lower case with accents, then without for unambiguous words.
const RULE_ENTRIES = [
  [/(?<![\p{L}\d])lô(?![\p{L}\d])|(?<![a-z0-9])lo (?:chan|le)(?![a-z0-9])/u, ['board-lot']],
  [/(?<![\p{L}\d])(?:giá trần|trần|tăng (?:tối đa|nhiều nhất))(?![\p{L}\d])|(?<![a-z0-9])(?:gia tran|tang (?:toi da|nhieu nhat))(?![a-z0-9])/u, ['ceiling-price', 'price-band-limit']],
  [/(?<![\p{L}\d])(?:giá sàn|giảm (?:tối đa|nhiều nhất))(?![\p{L}\d])|(?<![a-z0-9])(?:gia san|giam (?:toi da|nhieu nhat))(?![a-z0-9])/u, ['floor-price', 'price-band-limit']],
  [/(?<![\p{L}\d])tham chiếu(?![\p{L}\d])|(?<![a-z0-9])tham chieu(?![a-z0-9])/u, ['reference-price']],
  [/(?<![\p{L}\d])biên độ(?![\p{L}\d])|(?<![a-z0-9])bien do(?![a-z0-9])/u, ['price-band-limit']],
  [/(?<![\p{L}\d])(?:bước giá|nhảy (?:mỗi lần|bao nhiêu))(?![\p{L}\d])|(?<![a-z0-9])(?:buoc gia|nhay (?:moi lan|bao nhieu))(?![a-z0-9])/u, ['tick-size']],
];
export function ruleEntries(text) {
  const lower = String(text).normalize('NFC').toLowerCase();
  const norm = normalize(text);
  return [...new Set(RULE_ENTRIES.filter(([re]) => re.test(lower) || re.test(norm)).flatMap(([, ids]) => ids))];
}
