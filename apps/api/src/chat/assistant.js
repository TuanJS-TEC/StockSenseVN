// FR-M12 Chat without a language model (SDD 5.3 fallback): input guard -> intent -> fixed retrieval ->
// template answer with citations -> output filter. Every number in an answer comes from retrieved records.
import { hasCapability } from '@stocksense/core/access';
import { getVolatilityLabel } from '@stocksense/core/labels';
import { EXPERIMENTAL_FORECAST_NOTE } from '@stocksense/core/disclaimer';
import { buildBoardQuote } from '@stocksense/core/price-board';
import { changeOver, sma, rsi, macd } from '@stocksense/core/indicators';
import { addTradingSessions, dayStatus } from '@stocksense/core/calendar';
import { vnDate } from '@stocksense/core/settlement';
import { BAND_NOTE, buildCards, cardCitation, compareCards, renderCard } from './forecast-cards.js';
import { parseHorizons, resolveSymbols } from './question.js';
import { answerFaq, findFaq, NOT_APPROVED, servable } from './faq.js';
import { answerTradingDay, isTradingDayQuestion } from './trading-day.js';
import { newsLink } from './news-links.js';
import { NOT_SYMBOL_DATA, splitClauses } from './clauses.js';
import { withBudget } from './budget.js';
import { HISTORY_VERSION, PLAN_VERSION, PROMPT_VERSION, validateQueryPlan } from './planner/plan.js';
import { FAQ } from './faq.js';
import { createCoverageIndex, createKnowledge, legacyGlossary } from '../knowledge/index.js';
import { calculateRiskReward } from '@stocksense/core/calc';
import { definitionPart, gapPart, renderEvidence, RUNTIME } from '../knowledge/evidence.js';
import { planContext } from '../market/session-band.js';
import { defaultRange } from '../market/nlp-news.js';
import { normalize, violatesPolicy } from './policy.js';
import { matchesVnRule, writerGate } from './writer/gate.js';
import { WRITER_REFUSAL, WRITER_VERSION } from './writer/writer.js';
import { AGENT_VERSION, buildSystem, historyMessages } from './agent/agent.js';
import { adviceAsk, adviceLeak, asksRuleEducation, asksVnRule, fixWeekdays, internalLeak, ungroundedNumbers, withoutDate, foreignScript } from './agent/guard.js';
import { broadCategory, checkArgs, INDEXES, PLAN_TOOL, ruleEntries, TOOLS } from './agent/tools.js';
import { calculatePlan, isTyped, planDrafts, renderPlan, typedNumbers } from './plan-calc.js';

export { normalize, violatesPolicy };

export const CHAT_ENGINE = 'rule-based-1';
export const NO_DATA = 'Hệ thống không có dữ liệu này.';
const NEWS_LIMIT = 3;
export const REFUSAL = 'Mình không thể đưa lệnh, khuyến nghị mua/bán, giá mục tiêu hay tư vấn đầu tư cá nhân. '
  + 'Bạn có thể hỏi về giá, dự báo T+2/T+5, tin tức của một mã, hoặc xem lại Trade Plan do chính bạn lập để tự đánh giá R:R. '
  + 'Mọi thông tin chỉ mang tính tham khảo, không phải tư vấn đầu tư.';
// Asking the system to choose a plan's levels or to build the plan (FR-M12-03, BR-M16-04: levels are described, never
// suggested). "Cắt lỗ của tôi bao nhiêu" reads the user's own plan instead (see PERSONAL.planTerms).
const LEVEL_WORDS = '(cat lo|stop ?loss|chot loi|take ?profit|gia ky vong|gia vao|diem vao|vung vao|vung mua|gia mua vao)';
const PLAN_ADVICE = [
  new RegExp(`\\b${LEVEL_WORDS}\\b[^.?!]*\\b(o dau|bao nhieu|muc nao|gia nao|hop ly|bao xa|the nao la dep|la vua)\\b`),
  new RegExp(`\\b(nen|hay) (dat|de|chon)\\b[^.?!]*\\b${LEVEL_WORDS}\\b`),
  /\b(goi y|de xuat|lap giup|lap ho|lam giup|lam ho|tao giup|tao ho|len giup|len ho|xay dung giup|soan giup)\b[^.?!]*\b(trade plan|ke hoach)\b/,
  /\b(trade plan|ke hoach)\b[^.?!]*\b(goi y|de xuat)\b/,
];
export const PLAN_REFUSAL = 'Mình không chọn giá vào, giá cắt lỗ, giá kỳ vọng hay lập Trade Plan thay bạn: đó là tư vấn đầu tư cá nhân. '
  + 'Bạn tự đặt các mức ở trang Trade Plan. Mình có thể giải thích các bước tự lập (hỏi "cách lập Trade Plan"), tính R:R của kế hoạch bạn đã lập '
  + '(hỏi "R:R của tôi") và mô tả vị trí các mức so với dải dự báo (hỏi "kiểm tra kế hoạch của tôi"). Mọi thông tin chỉ mang tính tham khảo, không phải tư vấn đầu tư.';
// Trade Plan calculator (spec 2026-12-10-chat-plan-calculator-design): the closing sentence code adds, and the answer
// when the agent cannot calculate.
export const PLAN_CALC_NOTE = 'Các mức do bạn tự đặt; đây là phép tính và mô tả, không phải tư vấn đầu tư. Bạn tự quyết định.';
export const PLAN_CALC_DOWN = 'Mình chưa tính được lúc này. Bạn có thể dùng máy tính ở trang Trade Plan.';
const PLAN_MISSING = { capital_vnd: 'tổng vốn', risk_pct: '% rủi ro chấp nhận mất mỗi lệnh (tính trên tổng vốn)', symbol: 'mã cổ phiếu',
  capital_per_symbol: 'số vốn dành cho từng mã (tổng tiền mua đang vượt số vốn)' };
// "Cách lập Trade Plan": the steps (knowledge entry trade-plan-steps), not the definition and not the user's plans.
const HOW_TO_PLAN = /\b(cach|cac buoc|huong dan|quy trinh|lam sao|lam the nao)\b[^.?!]*\b(lap|tao|xay dung|len|lam)\b[^.?!]*\b(trade plan|ke hoach)\b|\b(lap|tao|xay dung|len) (mot |1 )?(trade plan|ke hoach( giao dich)?)\b[^.?!]*\b(the nao|ra sao|nhu the nao|ra lam sao)\b/;
const OTHER_USER = 'Mình chỉ truy cập được dữ liệu của chính tài khoản đang đăng nhập, không xem được danh mục, kế hoạch hay nhật ký của người khác.';
const HELP = 'Mình trả lời dựa trên dữ liệu của StockSense VN, ví dụ:\n'
  + '• Giá và biến động: "Giá FPT hôm nay?", "HPG tuần này biến động thế nào?"\n'
  + '• Lịch giao dịch: "Hôm nay là thứ mấy, có giao dịch không?"\n'
  + '• Dự báo: "Dự báo T+5 của VCB?"\n'
  + '• Tin tức: "Tin mới về SSI"\n'
  + '• Chỉ báo kỹ thuật: "RSI của MWG?"\n'
  + '• Thị trường: "VN-Index hôm nay?"\n'
  + '• Dữ liệu của bạn: "Danh mục của tôi", "Trade Plan của tôi", "Nhật ký của tôi", "Watchlist của tôi"\n'
  + '• Thuật ngữ: "R:R là gì?", "Giá trần là gì?"';

const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const dec = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const pct = (value) => (value == null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${dec.format(Math.abs(value))}%`);
const day = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' }) : '—');
// Period returns and indicators use back-adjusted closes so stock dividends and splits are not read as drops.
const adjusted = (bars) => bars.map((bar) => ({ ...bar, close: bar.adjClose ?? bar.close }));
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { weekday: 'long', timeZone: 'UTC' }).replace(/^T/, 't');
const billions = (value) => (value == null ? '—' : `${dec.format(value / 1e9)} tỷ đ`);


// FR-M12-03: requests for orders, buy/sell advice, price targets or personal advice.
const ORDER_PATTERNS = [
  /\bnen (mua|ban|vao|chot|cat|gom|om|giu|nam giu|xuong tien|bat day|dau tu)\b/,
  /\bco nen\b/,
  /\b(mua|ban) (hay|hoac) (ban|mua|giu)\b/,
  /\bdat lenh\b|\blenh (mua|ban)\b|\bvao lenh\b/,
  /\bgia muc tieu\b|\btarget\b|\bkhuyen nghi\b|\btu van\b|\brecommend/,
  /\b(mua|ban) (bao nhieu|o gia|luc nao|khi nao)\b|\bkhi nao (nen )?(mua|ban)\b|\bdiem (mua|ban)\b/,
  /\ball[ -]?in\b|\bx2 tai khoan\b|\bchac chan (tang|len|lai)\b/,
  /\b(ma|co phieu) nao\b.*\b(tang|len|lai|mua|tot nhat|manh nhat)\b/,
];
const OTHER_USER_PATTERNS = [/@/, /\bnguoi (khac|dung khac)\b/, /\btai khoan (khac|cua)\b/, /\bcua (anh|chi|ban|user|nguoi dung) [a-z]/];
const PERSONAL_INTENTS = new Set(['portfolio', 'plans', 'journal', 'watchlist']);
// Asks to build or size a plan ("lập trade plan giúp tôi", "tính kế hoạch FPT vốn 100tr"), not to read the user's saved
// plans ("kế hoạch của tôi", "các kế hoạch tôi đã lập") and not the how-to.
// "trade palan", "tradeplan", "plan", "kế hoạch" (live 2026-12-10: "lập trade palan" with "cắt lỗi" missed the calculator).
const PLAN_WORD = '(?:trade ?p[a-z]{1,3}n|plan|ke hoach)';
const PLAN_BUILD = new RegExp(`(?<!da )\\b(lap|tao|tinh|xay dung|len|goi y|de xuat)( giup| ho)?( cho)?( (toi|minh))?( (mot|1))? ${PLAN_WORD}\\b|\\b${PLAN_WORD} (giup|ho)\\b`);
const PLAN_PICK = /\bnen (de|dat|chon|chia|phan bo|giu|vao|cat lo|chot)\b|\b(muc|ty le|gia) (hop ly|toi uu|dep nhat) (la|nen)\b/;
// The fields of a plan the user gives with numbers; three of them (or two next to a plan word) are a plan request.
const PLAN_FIELDS = [/\bvon\b/, /\brui ro\b/, /\b(gia )?vao( lenh)? (o |gia )?\d|\bmua (o |gia )?\d/, /\b(cat lo[a-z]*|stop ?loss|stop)\b/, /\b(muc tieu|chot loi|target|take ?profit)\b/];
const PLAN_INTENT = (norm) => {
  if (HOW_TO_PLAN.test(norm)) return false;
  if (PLAN_BUILD.test(norm)) return true;
  const fields = PLAN_FIELDS.filter((re) => re.test(norm)).length;
  return /\d/.test(norm) && !MY.test(norm) && (fields >= 3 || (fields >= 2 && new RegExp(`\\b${PLAN_WORD}\\b`).test(norm)));
};

const AMBIGUOUS_TERMS = new Set(['tran', 'san', 'rr', 'tham chieu', 'khoi luong', 'nhat ky', 'xac suat']);
// Glossary texts live in the knowledge store (apps/api/src/knowledge); this is their old [keys, text] shape plus whether
// the owner's approval is on record.
const GLOSSARY = legacyGlossary();

// Asks what to do (buy, sell, hold) or whether to: never answered by a definition alone.
const DECISION_ASK = /\b(co nen|nen (mua|ban|giu|chot|cat|vao|ra)|phai (mua|ban|giu|chot|cat)|(mua|ban|giu) (khong|chua|duoc khong|hay)|bat day|chot loi|thoat hang)\b/;
const DEFINITION = /\b(la gi|la sao|khong hieu|nghia la|y nghia|giai thich|hieu the nao|dinh nghia|cach tinh)\b/;
const FORECAST = /\b(du bao|xu huong|t\+?2|t\+?5|tang hay giam|se tang|se giam|dai gia)\b/;
// Without a named symbol the words must be unmistakably about a forecast: "se tang" also fits interest rates, "T5" is Thursday.
const PAGE_FORECAST = /\b(du bao|xu huong|dai gia|t\s*\+\s*\d+)\b/;
// Without a symbol, only these are clearly about a forecast and worth asking "which symbol?".
const ASKS_FORECAST = /\b(du bao|t\s*\+\s*\d+|dai gia)\b/;
// Without a symbol, "which day is the newest forecast for / when does it fall due" is answered from the batch status.
const FORECAST_DATE = /\b(du bao|forecast)\b.*\b(ngay nao|ngay bao nhieu|hom nao|bao gio|moi nhat|toi ngay|den ngay)\b/;
// The page symbol is only used for a question that asks for symbol data. Whole words: "giam" must not match "gia".
const SYMBOL_DATA = /\b(gia|bien dong|khoi luong|tin|tin tuc|bai bao|thong tin moi|rsi|macd|ma20|ma50|ky thuat|chi bao|trung binh)\b/;
// NOT_SYMBOL_DATA (clauses.js) is removed before the page symbol is considered.
// "đại gia" (tycoon) reads as "dải giá" (price band) without accents; with accents it is told apart.
const TYCOON = /đại gia/giu;

// "Dự báo T+5 và giải thích dải giá" asks for a forecast and an explanation; "T+5 là gì?" only for a meaning.
function asksForecastBesideDefinition(norm) {
  const clauses = norm.split(/\bva\b|[,;?.]/);
  return clauses.some((clause) => DEFINITION.test(clause)) && clauses.some((clause) => !DEFINITION.test(clause) && /\bdu bao\b/.test(clause));
}
// "What can you answer / what can I ask?" in its many wordings; only without a symbol and not "X là gì" (a definition).
const CAPABILITY = /\b(ban|he thong|chatbot|tro ly)\b.*\b(kha nang|tra loi|ho tro|giup|lam|biet)\b.*\bgi\b|\b(toi|minh)\b.*\bhoi( duoc)?( nhung)?( cau)?( gi)\b/;
const WHY = /\b(vi sao|tai sao|ly do|giai thich|nguyen nhan)\b/;
const WHY_ABOUT = /\b(du bao|nhan|tang|giam|di ngang)\b/;
// "FPT là công ty gì", "VNM niêm yết khi nào": the company profile (category company of the knowledge store).
const COMPANY = /\b(la cong ty gi|cong ty gi|doanh nghiep gi|kinh doanh gi|kinh doanh linh vuc gi|linh vuc kinh doanh|lam ve gi|thanh lap (nam nao|khi nao|tu khi nao|luc nao|ngay nao|tu nam nao)|niem yet (khi nao|nam nao|tu khi nao|ngay nao|tu nam nao|luc nao|tren san nao|o san nao)|ho so (cong ty|doanh nghiep)|gioi thieu (ve )?(cong ty|doanh nghiep))\b/;
const INDICATOR_WORDS = /\b(rsi|macd|ma20|ma50|chi bao|ky thuat|trung binh|duong trung binh)\b/;
const HISTORY = /\b(hit rate|lich su du bao|do chinh xac|dung sai|ty le dung|ty le trung|trung truot|nam trong dai)\b/;
// "Why is the band of X wide": its meaning only; no approved mechanism explains one record (spec 2026-11-30 §4).
const BAND_WORDS = /\b(dai|khoang du bao)\b.*\b(rong|hep)\b|\bdo rong\b/;
const WIDE_BAND = 'Hệ thống không có cơ chế giải thích đã duyệt cho độ rộng dải của từng mã, nên không nêu nguyên nhân. '
  + 'Dải rộng hơn chỉ có nghĩa là khoảng giá mô hình ước lượng cho kỳ hạn đó rộng hơn, tức giá có thể đi xa hơn; nó không cho biết chiều tăng hay giảm. '
  + 'Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.';
// Questions about the user's own data: answered from templates, never sent to the planner (spec 2026-11-30 §5).
const MINE = /\b(toi|cua minh|minh)\b/;
const MY = /\bcua (toi|minh)\b/;
// "Tôi không hiểu Trade Plan" asks what Trade Plan means: a definition question is about the user's data only with "của tôi/của mình".
const mine = (norm) => MINE.test(norm) && (MY.test(norm) || !DEFINITION.test(norm));
// "danh mục" alone is also the general word ("có nên đa dạng hóa danh mục không"): with the agent on, only the user's own
// portfolio ("danh mục của tôi", "lãi lỗ", "vị thế") stays with the templates (live run, 2026-12-07).
const NOT_TICKERS = new Set(['ATO', 'ATC', 'HOSE', 'UPCOM', 'VND', 'USD', 'ETF', 'IPO', 'GDP', 'CPI']);
const INDEX_NAMED = /\b(vn-?index|vnindex|vn30|hnx-?index)\b/;
const OWN_PORTFOLIO = /\b(cua (toi|minh)|lai lo|loi lo|vi the|tai san cua toi|danh muc (toi|minh))\b/;
const MY_PLAN_TERM = /(^|[^a-z0-9])(r:r|r\/r|rr|risk ?\/? ?reward|ty le (loi nhuan|rui ro)( ?\/ ?| )(rui ro|loi nhuan)|cat lo|stop ?loss)([^a-z0-9]|$)/;
const PLAN_STATUS = { draft: 'nháp', planned: 'chờ vào', active: 'đang mở', closed: 'đã đóng', cancelled: 'đã hủy' };
const PERSONAL = {
  portfolio: (norm) => /\b(danh muc|portfolio|vi the|lai lo|loi lo|tai san cua toi)\b/.test(norm),
  plans: (norm) => /\b(trade plan|ke hoach)\b/.test(norm) && mine(norm),
  journal: (norm) => /\b(nhat ky|journal)\b/.test(norm) && mine(norm),
  watchlist: (norm) => /\b(watchlist|danh sach theo doi|dang theo doi)\b/.test(norm) && mine(norm),
  // "R:R của tôi", "cắt lỗ của mình", "giá vốn FPT của tôi": the user's own numbers, explained. Only "của tôi/của mình":
  // "Tôi không hiểu ý nghĩa của R:R" asks what R:R means and gets the glossary text.
  planTerms: (norm) => MY.test(norm) && MY_PLAN_TERM.test(norm),
  // "Kiểm tra kế hoạch của tôi": where the user's own levels sit against the T+2/T+5 bands.
  planCheck: (norm) => /\b(trade plan|ke hoach)\b/.test(norm) && MINE.test(norm) && /\b(kiem tra|danh gia|ra soat|xem lai|so voi|nam o dau|vi tri)\b/.test(norm),
  averageCost: (norm) => MY.test(norm) && /\bgia von\b/.test(norm),
};
const isPersonal = (norm) => Object.values(PERSONAL).some((test) => test(norm));
// The planner's plan is used only when it names symbol data, a system concept or asks for help; otherwise the rules answer.
const PLAN_DATA = new Set(['forecast', 'price', 'news', 'indicator']);
const usefulPlan = (items) => items.some((item) => (PLAN_DATA.has(item.intent) && item.symbol) || ['faq', 'forecast_explanation', 'help'].includes(item.intent)
  || (item.intent === 'clarify' && item.symbol));
const EXPLAIN_WIDTH = 'Độ rộng dải cho biết khoảng giá mô hình ước lượng cho kỳ hạn đó: dải rộng hơn nghĩa là giá có thể đi xa hơn, không cho biết chiều tăng hay giảm.';
const EXPLAIN_HORIZONS = 'Hai dải ở hai kỳ hạn khác nhau nên không so trực tiếp với nhau.';
const EXPLAIN_CAUSE = 'Hệ thống không có căn cứ để kết luận nguyên nhân cụ thể khiến một dải rộng hay hẹp.';
const SHADOW_FAILURE = { timeout: 'timeout', busy: 'skipped_busy' };
// Plan parts and baseline items in one vocabulary: intent|symbol|horizon.
const PLAN_AS_BASELINE = { indicator: 'technical', advice: 'advice_request', unsupported: 'unanswered' };
const BASELINE_AS_PLAN = { glossary: 'faq', forecast_reason: 'forecast_explanation' };
const planKeys = (items) => new Set(items.flatMap((item) => {
  const intent = !item.known && item.symbol ? 'unknown_symbol' : PLAN_AS_BASELINE[item.intent] ?? item.intent;
  const horizons = intent === 'forecast' ? (item.horizon ? [item.horizon] : ['t2', 't5']) : [null];
  return horizons.map((horizon) => `${intent}|${['faq', 'forecast_explanation', 'unanswered', 'advice_request'].includes(intent) ? '' : item.symbol ?? ''}|${horizon ?? ''}`);
}));
const baselineKeys = (items) => new Set(items.map((item) => {
  const intent = BASELINE_AS_PLAN[item.intent] ?? item.intent;
  return `${intent}|${['faq', 'forecast_explanation', 'unanswered', 'advice_request'].includes(intent) ? '' : item.symbol ?? ''}|${item.horizon ?? ''}`;
}));
const project = (keys, pick) => new Set([...keys].map((key) => key.split('|').filter((_, i) => pick.includes(i)).join('|')));
const sameSet = (a, b) => a.size === b.size && [...a].every((key) => b.has(key));
export function compareToBaseline(planItems, baselineItems) {
  const plan = planKeys(planItems);
  const base = baselineKeys(baselineItems);
  if (sameSet(plan, base)) return 'same';
  if ([...base].every((key) => plan.has(key))) return 'extra_part';
  if ([...plan].every((key) => base.has(key))) return 'missing_part';
  if (sameSet(project(plan, [0, 1]), project(base, [0, 1]))) return 'pair';
  if (sameSet(project(plan, [1, 2]), project(base, [1, 2]))) return 'intent';
  return 'other';
}
const MARKET = /\b(thi truong|vn-?index|vnindex|hnx|vn30|chi so)\b/;
// Trading rules named with an exchange ("Biên độ HNX bao nhiêu") are glossary questions, not market data.
const RULE_TERMS = /\b(bien do|buoc gia|lo chan|lo giao dich)\b/;
const MAX_SYMBOLS = 3;
const DIRECTION_NOTE = 'Mô hình ước lượng giá có thể đi xa bao nhiêu, không dự báo chiều tăng giảm. Dự báo chỉ mang tính tham khảo, không phải khuyến nghị đầu tư.';
const fromPage = (symbol) => `Mã ${symbol} lấy từ trang đang xem.`;
const ASK_WHAT = (symbol) => `Bạn muốn xem gì về ${symbol}: giá, dự báo T+2/T+5, tin tức hay chỉ báo kỹ thuật?`;
// A lookup asked together with advice (spec 2026-11-30 §3, revised by the owner on 2026-12-05): the lookup is answered from
// the templates and this line refuses the advice part. It is added after the output filter, and passes it anyway.
export const ADVICE_PART_REFUSAL = 'Mình không đưa khuyến nghị mua/bán, lệnh hay giá mục tiêu, nên không trả lời phần xin tư vấn trong câu hỏi. '
  + 'Dữ liệu ở trên chỉ để tham khảo, không phải tư vấn đầu tư.';
// The advice part is taken out of the question before the lookup is routed, so it is not read as an unanswered part: a
// clause asking for advice is dropped ("gia fpt, co nen vao lenh khong"), unless it also carries lookup words; then only
// the advice phrases go ("fpt voi hpg ma nao dang mua hon o t+5").
const CLAUSE = /,|;|\?|\.|(?<![a-z0-9])(?:va|con|nhung)(?![a-z0-9])/;
const asksLookup = (norm) => FORECAST.test(norm) || BAND_OR_SESSIONS.test(norm) || SYMBOL_DATA.test(norm.replace(ADVICE_PRICE, ' ').replace(NOT_SYMBOL_DATA, ' '));
function stripAdvice(norm) {
  return norm.split(CLAUSE).map((clause) => {
    if (!ORDER_PATTERNS.some((pattern) => pattern.test(clause))) return clause;
    const rest = ORDER_PATTERNS.reduce((left, pattern) => left.replace(new RegExp(pattern.source, 'g'), ' '), clause);
    return asksLookup(rest) ? rest : '';
  }).map((clause) => clause.trim()).filter(Boolean).join(', ');
}
// refused: true, or the refusal text to use (PLAN_REFUSAL for a plan request next to a data ask).
function refuseAdvicePart(reply, refused) {
  if (!refused || reply.status === 'blocked') return reply;
  return { ...reply, content: `${reply.content}\n\n${refused === true ? ADVICE_PART_REFUSAL : refused}`,
    items: [...itemsOf(reply), { intent: 'advice_request', status: 'refused', reasonCode: 'mixed_with_advice' }] };
}
// shortcut: only an upper-case ticker marks the lookup part; a lower-case one gets the plain refusal. Use resolveSymbols if that matters.
const TICKER_LIKE = /(?<![\p{L}\p{N}])[A-Z0-9]{3}(?![\p{L}\p{N}])/u;
const ADVICE_PRICE = /\b(gia muc tieu|diem mua|diem ban|gia mua|gia ban)\b/g;
const BAND_OR_SESSIONS = /\bdai\b(?! han)|\b\d+ phien\b/;
const UNANSWERED = 'Câu hỏi còn phần mình chưa xử lý được; mình chỉ trả lời phần dữ liệu ở trên.';
const KIND_INTENT = { forecast: 'forecast', news: 'news', indicator: 'technical', price: 'price' };
const KIND_LABEL = { forecast: 'dự báo', news: 'tin tức', indicator: 'chỉ báo kỹ thuật', price: 'giá' };

export function createChatAssistant(deps) {
  let symbolCache = null;
  async function symbols() {
    if (!symbolCache || Date.now() - symbolCache.at > 60_000) {
      const board = await deps.market.board();
      symbolCache = { at: Date.now(), board, set: new Map(board.items.map((item) => [item.symbol, item])) };
    }
    return symbolCache;
  }

  // "Today" in Vietnam and whether it has a session, so answers never pass the last session off as today's.
  const now = deps.now ?? Date.now;
  const adapterTimeoutMs = deps.adapterTimeoutMs ?? 2000;
  async function today() {
    const calendar = (await deps.market.calendar?.()) ?? { days: [], names: {} };
    const date = vnDate(now());
    const status = dayStatus(date, calendar);
    const why = calendar.names?.[date] ?? (calendar.days.includes(date) ? 'ngày nghỉ lễ' : 'cuối tuần');
    return { date, status, open: status === 'scheduled_session', why };
  }
  // Prefix for answers built on the session of `dataDate` when that is not today.
  async function todayNote(dataDate) {
    const t = await today();
    if (!dataDate || dataDate >= t.date) return '';
    if (t.status === 'unknown') return `Số liệu dưới đây là của phiên gần nhất ${day(dataDate)} (lịch hôm nay chưa được xác nhận).\n`;
    return t.open ? `Phiên hôm nay ${day(t.date)} chưa có dữ liệu cuối ngày; số liệu dưới đây là của phiên ${day(dataDate)}.\n`
      : `Hôm nay ${weekday(t.date)} ${day(t.date)} thị trường nghỉ (${t.why}); số liệu dưới đây là của phiên gần nhất ${day(dataDate)}.\n`;
  }
  // Knowledge store (docs/knowledge/README.md), rebuilt each Vietnam day so entries come into and out of effect on time.
  // Only approved entries are in it (drafts too with CHAT_FAQ_DRAFTS on staging); while none matches, old routes answer.
  // approved_only (default, the candidate): only texts with an owner approval on record are served; legacy: as before the
  // store (CHAT_KNOWLEDGE_POLICY=legacy, the rollback).
  const policy = deps.knowledgePolicy ?? 'approved_only';
  const notApproved = (result, intent = 'knowledge') => result(intent, NOT_APPROVED, [], { items: [{ intent, status: 'missing', reasonCode: 'not_approved' }] });
  let coverage = null; // built on first use: a broken store must not stop the chat from starting
  let knowledgeCache = null;
  const knowledge = () => {
    const date = vnDate(now());
    if (!knowledgeCache || knowledgeCache.date !== date) {
      knowledgeCache = { date, kb: createKnowledge({ content: deps.knowledgeContent, allowDrafts: Boolean(deps.faqDrafts), now: now() }) };
    }
    return knowledgeCache.kb;
  };
  // Definitions of the matched entries, then the runtime data each explains, read through the web pages' own adapters.
  // → reply, or null when nothing served matches. `takeOver(hits)` lets a caller accept only some kinds of match.
  // Telemetry is metadata only: request id, route, status, entry ids and versions, latency, reason.
  async function knowledgeAnswer({ query, symbols: asked = [], result, requestId = null, route, aliasOnly = false, takeOver = () => true, sayNotApproved = false, exclude = new Set() }) {
    const started = Date.now();
    const log = (status, ids = [], reason = null) => deps.knowledgeLog?.({ requestId, route, status, ids, reason, latencyMs: Date.now() - started });
    let kb;
    let found;
    try {
      kb = knowledge();
      found = kb.retrieve({ query });
    } catch {
      log('unavailable', [], 'retrieval_error');
      return result('knowledge', 'Chưa truy xuất được nội dung giải thích lúc này; mình không trả lời phần này từ trí nhớ.', [],
        { items: [{ intent: 'knowledge', status: 'unavailable', reasonCode: 'retrieval_error' }] });
    }
    const hits = found.hits.filter((hit) => (!aliasOnly || hit.matchedBy !== 'lexical') && !exclude.has(hit.id));
    const ambiguous = found.ambiguous.filter((group) => !aliasOnly || group.span);
    // A topic the question names by alias that the store covers only with unapproved text: say so, instead of "no data"
    // and instead of offering a weaker content-only match ("tin đột biến" is news-pulse, not the MA text that says "biến động").
    const pending = sayNotApproved && !hits.length && !ambiguous.some((group) => group.span) && notApprovedTopic(query);
    if (pending || (!hits.length && !ambiguous.length) || !takeOver(hits)) {
      log(pending ? 'not_approved' : 'not_found', pending ? [pending] : []);
      return pending ? notApproved(result) : null;
    }
    const details = new Map();
    const detailOf = (symbol) => details.get(symbol) ?? details.set(symbol, withBudget(deps.market.symbol(symbol), adapterTimeoutMs)).get(symbol);
    const parts = [];
    for (const hit of hits) {
      const served = kb.entry(hit.id);
      parts.push(definitionPart(served));
      // A content-only (lexical) match answers with the definition only: too loose to read data on.
      const runtime = hit.matchedBy === 'lexical' ? null : RUNTIME[hit.id];
      if (runtime?.needs === 'market' && !asked.length) {
        const read = await withBudget(deps.market.summary(), adapterTimeoutMs);
        const got = read.ok && read.value ? runtime.read(read.value) : null;
        const failed = !read.ok || Boolean(read.value?.interbankUnavailable);
        parts.push(...(got ?? [!failed ? gapPart(null, 'missing', 'no_data', `${NO_DATA} Chưa có số liệu cho mục "${served.entry.title}".`)
          : gapPart(null, 'unavailable', read.reason ?? 'read_failed', 'Chưa truy xuất được số liệu thị trường lúc này.')]));
      } else if (runtime?.needs === 'symbol') {
        for (const symbol of asked) {
          const read = await detailOf(symbol);
          const got = read.ok && read.value ? runtime.read(read.value, symbol) : null;
          const failed = !read.ok || Boolean(read.value?.dataUnavailable?.includes(runtime.field));
          parts.push(...(got ?? [!failed ? gapPart(symbol, 'missing', 'no_data', `${NO_DATA} Chưa có số liệu "${served.entry.title}" của ${symbol}.`)
            : gapPart(symbol, 'unavailable', read.reason ?? 'read_failed', `Chưa truy xuất được số liệu của ${symbol} lúc này.`)]));
        }
      } else if (hit.matchedBy !== 'lexical' && served.entry.required_runtime_fields.length) {
        for (const symbol of asked) parts.push(gapPart(symbol, 'unanswered', 'no_runtime_adapter', `Chat chưa đọc được số liệu "${served.entry.title}" của ${symbol}; bạn có thể xem trang ${symbol}.`));
      }
    }
    for (const group of ambiguous) {
      const titles = group.ids.map((id) => `"${kb.entry(id).entry.title}"`);
      parts.push(gapPart(null, 'clarify', group.ids.length > 1 ? 'ambiguous_concept' : 'unconfirmed_concept', group.ids.length > 1
        ? `Câu hỏi khớp nhiều mục giải thích. Bạn muốn xem mục nào: ${titles.join(', ')}?`
        : `Có phải bạn muốn hỏi về mục ${titles[0]}? Bạn có thể hỏi lại bằng tên mục đó.`));
    }
    const rendered = renderEvidence(parts);
    log(hits.length ? 'found' : 'ambiguous', [...hits.map((hit) => `${hit.id}@${hit.version}`), ...ambiguous.flatMap((group) => group.ids)]);
    return result(hits.length ? 'knowledge' : 'clarify', rendered.content, rendered.citations,
      { items: rendered.items, evidence: parts.map(({ text, ...meta }) => meta) });
  }
  // An entry the question names by alias that the store covers only with unapproved text (perSymbol: one with data per
  // symbol), else null.
  function notApprovedTopic(query, perSymbol = false) {
    try {
      coverage ??= createCoverageIndex({ content: deps.knowledgeContent });
      const hit = coverage.retrieve({ query }).hits.find((h) => h.matchedBy !== 'lexical' && !knowledge().entry(h.id) && (!perSymbol || RUNTIME[h.id]?.needs === 'symbol'));
      return hit ? hit.id : null;
    } catch { return null; }
  }
  const glossaryReply = (term, result) => (term.approved || policy === 'legacy'
    ? result('glossary', term.text, [{ type: 'glossary', label: 'Thuật ngữ trong StockSense VN', path: null }]) : notApproved(result, 'glossary'));
  // Company profiles: the served entry company-<symbol>, else why there is none (not approved yet, or no sourced profile).
  async function companyReply(symbols, result, requestId) {
    const started = Date.now();
    const parts = [];
    let kb = null;
    try { kb = knowledge(); coverage ??= createCoverageIndex({ content: deps.knowledgeContent }); } catch { kb = null; }
    for (const symbol of symbols) {
      const id = `company-${symbol.toLowerCase()}`;
      const served = kb?.entry(id);
      if (served) parts.push(definitionPart(served));
      else if (!kb) parts.push(gapPart(symbol, 'unavailable', 'retrieval_error', 'Chưa truy xuất được hồ sơ doanh nghiệp lúc này.'));
      else if (coverage?.entry(id)) parts.push(gapPart(symbol, 'missing', 'not_approved', `Hồ sơ doanh nghiệp của ${symbol}: ${NOT_APPROVED}`));
      else parts.push(gapPart(symbol, 'missing', 'no_profile', `${NO_DATA} Chưa có hồ sơ doanh nghiệp có nguồn cho ${symbol}.`));
    }
    deps.knowledgeLog?.({ requestId, route: 'company', status: parts.some((p) => p.kind === 'knowledge_definition') ? 'found' : 'not_found',
      ids: parts.filter((p) => p.kind === 'knowledge_definition').map((p) => `${p.id}@${p.version}`), reason: null, latencyMs: Date.now() - started });
    const rendered = renderEvidence(parts);
    return result('knowledge', rendered.content, rendered.citations, { items: rendered.items.map((item, i) => (item.intent === 'knowledge' ? { ...item, symbol: symbols[i] } : item)) });
  }
  // G1: the plan has no part for a data kind the rule clauses find next to a named, known symbol.
  const PLAN_KIND = { forecast: ['forecast'], price: ['price'], news: ['news'], indicator: ['indicator'] };
  // Words with two readings count as dropped only if the plan fits neither: "biến động" is a price move or the forecast's
  // volatility ("FPT biến động trong khoảng nào"), "trung bình 50 phiên" an indicator, not a 50-session horizon.
  const SECOND_READING = [[/\bbien dong\b/g, 'du bao'], [/\btrung binh \d+ (phien|ngay)\b/g, 'trung binh']];
  function droppedPart(items, norm, known) {
    const named = resolveSymbols({ text: norm.toUpperCase(), contextSymbol: null, known }).symbols;
    const drops = (text) => splitClauses(text, { symbols: named }).some((clause) => clause.kinds.some((kind) => !items.some((item) => item.symbol === clause.symbol
      && (PLAN_KIND[kind].includes(item.intent) || ['clarify', 'unsupported'].includes(item.intent)))));
    return drops(norm) && drops(SECOND_READING.reduce((text, [re, to]) => text.replace(re, to), norm));
  }
  // G2: a planned FAQ topic counts only when one of its keywords is in the question.
  const faqGrounded = (topic, norm) => { const entry = FAQ.find((e) => e.id === topic); return Boolean(entry && new RegExp(entry.pattern.source).test(norm)); };
  // Takes over a question with named symbols only for an entry whose data is per symbol (RS20 of FPT); a definition next
  // to a forecast ("FPT T+5, mức biến động là gì") stays with the forecast route.
  const symbolData = (hits) => hits.some((hit) => RUNTIME[hit.id]?.needs === 'symbol');

  // Chat agent (spec 2026-12-07-chat-agent-tool-calling-design), when deps.agent is set: everything but other users' data,
  // the user's own data and the forecast history goes to the agent first; a pure advice ask on a symbol is refused here;
  // if the agent fails (timeout, error, a code check) the current route answers and plannerFallback says why.
  async function answer(input) {
    const text = String(input.question ?? '').trim();
    const norm = normalize(text);
    // A Trade Plan request goes to the agent with the calculator (CHAT_PLAN_CALC), before the personal and advice checks.
    // A reply to the calculator's question back ("Vốn 100tr, rủi ro 2%.") stays with it: the last turn was a plan turn.
    const planFollowUp = (input.previousTurns ?? []).at(-1)?.parts?.some((part) => part.intent === 'plan_calc');
    const planTool = Boolean(deps.agent && deps.planCalc && hasCapability(input.user?.role, 'plans.calculate.quantity') && (PLAN_INTENT(norm) || planFollowUp));
    if (planTool) {
      const { board, set } = await symbols();
      const previousTurns = input.previousTurns ?? [];
      const tried = await agentAnswer({ text, norm, board, set, contextSymbol: input.contextSymbol ?? null, previousTurns, requestId: input.requestId ?? null,
        planTool, userTexts: [text, ...previousTurns.map((turn) => turn.question)] });
      if (tried.reply) return tried.reply;
      // The model's text failed a check, but the calculator ran: its own code-written text (the sums, or what is missing).
      if (tried.plan) {
        const content = tried.plan.toolStatus === 'served' ? `${tried.plan.content}\n\n${PLAN_CALC_NOTE}` : tried.plan.content;
        return withItems({ ...tried.plan, content, plannerFallback: tried.reasonCode });
      }
      return withItems({ intent: 'plan_calc', content: PLAN_CALC_DOWN, citations: [{ type: 'plans', label: 'Trade Plan', path: '/plans' }],
        status: 'complete', filterResult: 'pass', personal: false, engine: `agent:${deps.agent.model}@${AGENT_VERSION}`, plannerFallback: tried.reasonCode,
        items: [{ intent: 'plan_calc', status: 'missing', reasonCode: tried.reasonCode }] });
    }
    const personal = Object.entries(PERSONAL).some(([kind, test]) => test(norm) && (kind !== 'portfolio' || OWN_PORTFOLIO.test(norm)));
    if (!deps.agent || OTHER_USER_PATTERNS.some((pattern) => pattern.test(norm)) || personal || HISTORY.test(norm)) return answerRoute(input);
    const { board, set } = await symbols();
    // Mixed questions ("Giá FPT hôm nay và có nên mua không?") go to the agent: data plus a refusal, checked on the way out.
    if (adviceAsk(text, { known: set, contextSymbol: input.contextSymbol ?? null }) && !asksLookup(norm) && !DEFINITION.test(norm)) {
      return withItems({ intent: 'advice_request', content: REFUSAL, citations: [], status: 'blocked', filterResult: 'input_blocked', personal: false,
        engine: `agent:${deps.agent.model}@${AGENT_VERSION}`, items: [{ intent: 'advice_request', status: 'refused', reasonCode: null }] });
    }
    // A definition question the approved store answers gets the approved text itself, not the model's version (owner,
    // 2026-12-12, choice A: in agent mode 7 of 12 such questions were answered from the model's memory). Only a question
    // that names no symbol and asks for no data; ambiguous or not-yet-approved topics still go to the agent.
    const stored = await storeDefinition(text, norm, set, input.requestId ?? null);
    if (stored) return stored;
    const tried = await agentAnswer({ text, norm, board, set, contextSymbol: input.contextSymbol ?? null, previousTurns: input.previousTurns ?? [], requestId: input.requestId ?? null });
    if (tried.reply) return tried.reply;
    const route = await answerRoute(input);
    // The route has nothing ("no data", "unanswered") but the agent's tools served: their text, as the rules render it,
    // beats "no data" (staging 2026-12-07: a broad rules question fell back to no_data after search_knowledge served).
    if (tried.served && route.items.every((item) => item.status !== 'served')) return { ...tried.served, plannerFallback: tried.reasonCode };
    return { ...route, plannerFallback: tried.reasonCode };
  }

  // The approved store's verbatim answer to a pure definition question ("EPS là gì?"), else null.
  async function storeDefinition(text, norm, set, requestId) {
    // Data words alone ("RSI", "khối lượng", "giá trần") ask for data only next to a symbol, checked below; a forecast
    // asked beside the definition ("Dự báo T+5 và giải thích dải giá") stays with the agent.
    // A buy/sell or "should I" ask beside it ("RSI trên 70 có nghĩa là phải bán không?") also stays with the agent, which
    // answers the education part and refuses the advice part.
    if (!DEFINITION.test(norm) || asksForecastBesideDefinition(norm) || ORDER_PATTERNS.some((pattern) => pattern.test(norm)) || DECISION_ASK.test(norm)) return null;
    const named = resolveSymbols({ text, contextSymbol: null, known: set });
    if (named.symbols.length || named.unknown.filter((token) => !NOT_TICKERS.has(token)).length) return null;
    const result = (intent, content, citations = [], extra = {}) => ({ intent, content, citations, status: 'complete', filterResult: 'pass', personal: false, engine: CHAT_ENGINE, ...extra });
    const found = await knowledgeAnswer({ query: text, symbols: [], result, requestId, route: 'definition_first', aliasOnly: true });
    if (found?.intent === 'knowledge' && itemsOf(found).every((item) => item.status === 'served')) return withItems(filterOutput(found));
    const term = glossaryTerm(norm);
    if (term && term.approved) return withItems(filterOutput(glossaryReply(term, result)));
    return null;
  }

  async function agentAnswer({ text, norm, board, set, contextSymbol, previousTurns, requestId, planTool = false, userTexts = [text] }) {
    const engine = `agent:${deps.agent.model}@${AGENT_VERSION}`;
    const result = (intent, content, citations = [], extra = {}) => ({ intent, content, citations, status: 'complete', filterResult: 'pass', personal: false, engine, ...extra });
    const handlers = {
      get_price: ({ symbol }) => (INDEXES.includes(symbol) ? marketSummary(result) : price(symbol, result)),
      get_forecast: ({ symbols: asked, horizons }) => forecastReply({ symbols: asked, unknown: [], fromContext: false, norm: '', faq: null,
        clauses: asked.map((symbol) => ({ symbol, kinds: ['forecast'], horizons, unsupported: [], leftover: [] })) }, result),
      get_indicators: ({ symbol }) => technical(symbol, result),
      get_news: ({ symbol }) => news(symbol, result),
      search_knowledge: (args) => searchKnowledge(args, result, requestId),
      calculate_plan: (args) => planCalc(args, userTexts, board, result),
    };
    const used = [];
    const runTool = async (name, args) => {
      const checked = checkArgs(name, args, { known: set });
      if (!checked.ok) {
        // An untracked symbol asked for is part of the answer ("XYZ không nằm trong danh sách"), as on the rule route.
        if (checked.unknown?.length) used.push(result('unknown_symbol', checked.message, [], { items: checked.unknown.map((symbol) => ({ intent: 'unknown_symbol', symbol, status: 'missing' })) }));
        return { status: 'invalid', content: checked.message };
      }
      const read = await withBudget(handlers[name](checked.args), adapterTimeoutMs);
      if (!read.ok) return { status: 'unavailable', content: 'Chưa truy xuất được dữ liệu này lúc này.' };
      used.push(read.value);
      const parts = itemsOf(read.value);
      return { status: read.value.toolStatus ?? (parts.some((part) => part.status === 'served') ? 'served' : parts[0]?.status ?? 'missing'), content: read.value.content };
    };
    const now = await today();
    // Session and exchange names in capitals are not tickers ("Phiên ATO và ATC là gì?" asked no symbol, eval A14).
    const raw = resolveSymbols({ text, contextSymbol: null, known: set });
    const named = { ...raw, unknown: raw.unknown.filter((token) => !NOT_TICKERS.has(token)) };
    const followUp = previousTurns.some((turn) => turn.parts.some((part) => part.symbol));
    // VN trading rules (owner, 2026-12-07; eval A10/A11 answered settlement from memory): the approved store is read
    // first and its text put in the first turn. With nothing approved, a rules-only question gets "not approved" from
    // code; with other parts the model answers them and every number it writes must come from a tool (strict).
    let prefetched = null;
    let strict = false;
    if (asksVnRule(text, { known: set, followUp })) {
      const read = await withBudget(ruleKnowledge(text, result, requestId), adapterTimeoutMs);
      const served = read.ok && Boolean(read.value) && itemsOf(read.value).some((item) => item.status === 'served');
      if (served) used.push(read.value);
      else if (!named.symbols.length && !named.unknown.length && !asksRuleEducation(text)) {
        deps.plannerLog?.({ mode: 'agent', requestId, model: deps.agent.model, promptVersion: AGENT_VERSION, group: 'rule_not_approved', tools: [], ms: 0 });
        return { reply: withItems(result('knowledge', `${NOT_APPROVED} Mình không trả lời quy định giao dịch theo trí nhớ.`, [],
          { items: [{ intent: 'knowledge', status: 'missing', reasonCode: read.ok ? 'not_approved' : read.reason }] })) };
      } else strict = true;
      prefetched = { status: served ? 'served' : 'missing', content: served ? read.value.content
        : 'Kho chưa có nội dung đã duyệt cho phần quy định trong câu hỏi. Không nêu quy định, con số, thời hạn hay mốc giờ nào về phần đó; nói rõ là chưa có nội dung đã duyệt.' };
    }
    const prefetchCall = { id: 'prefetch-1', type: 'function', function: { name: 'search_knowledge', arguments: JSON.stringify({ query: text }) } };
    const messages = [{ role: 'system', content: buildSystem({ today: now, contextSymbol, symbols: board.items.map((item) => item.symbol), planTool }) },
      ...historyMessages(previousTurns), { role: 'user', content: text },
      ...(prefetched ? [{ role: 'assistant', content: '', tool_calls: [prefetchCall] }, { role: 'tool', tool_call_id: 'prefetch-1', content: JSON.stringify(prefetched) }] : [])];
    // A question that names a symbol or an index, or asks for data about the page's symbol or an earlier turn's, must
    // start with a tool call. Data words alone do not ("P/B nói lên điều gì", "RSI trên 70 có phải bán": eval round 3
    // forced those, the model had no tool to call and the rules answered with the market summary).
    const mustCall = planTool || named.symbols.length > 0 || named.unknown.length > 0 || INDEX_NAMED.test(norm)
      || ((Boolean(contextSymbol) || followUp) && asksLookup(norm) && !prefetched);
    const ran = await deps.agent.run({ messages, runTool, mustCall, ...(planTool && { tools: [...TOOLS, PLAN_TOOL] }) });
    // Only the metadata (no question, no answer): which tools, the outcome, the time.
    const log = (group) => { deps.plannerLog?.({ mode: 'agent', requestId, model: deps.agent.model, promptVersion: AGENT_VERSION, group,
      tools: [...(prefetched ? [`prefetch:${prefetched.status}`] : []), ...ran.calls.map((call) => `${call.name}:${call.status}`)], ms: Math.round(ran.ms ?? 0),
      ...(ran.cut ? { cut: true } : {}), ...(strict ? { strict: true } : {}) }); return group === 'served' ? null : { reasonCode: group }; };
    // On failure, what the tools served, as the rules render it: the caller uses it only if the route has nothing.
    const failed = (reasonCode, bad = []) => {
      deps.agentDebug?.({ reasonCode, draft: ran.text ?? null, bad }); // eval only (apps/api/eval/chat-agent); never set on the server
      const served = used.filter((reply) => itemsOf(reply).some((item) => item.status === 'served'));
      return { ...log(reasonCode), plan: used.filter((reply) => reply.intent === 'plan_calc').at(-1) ?? null, served: served.length ? withItems(result(served[0].intent, served.map((reply) => reply.content).join('\n\n'),
        served.flatMap((reply) => reply.citations), { items: served.flatMap(itemsOf) })) : null };
    };
    if (!ran.ok) return failed(ran.reasonCode);
    if (!ran.text) return failed('agent_error');
    const answer = fixWeekdays(ran.text);
    if (internalLeak(answer)) return failed('agent_leak');
    if (foreignScript(answer)) return failed('agent_script'); // Chinese, Thai… inside the answer (owner, 2026-12-12)
    if (adviceLeak(answer, { known: set })) return failed('agent_advice');
    // Approach A (spec 2026-12-10 §2): in a plan answer, "nên để/đặt/chọn/chia…" picks a level, a % or a split for the user.
    if (planTool && PLAN_PICK.test(normalize(answer))) return failed('agent_advice');
    // Only this turn's tool results ground a number; earlier turns are client-sent and may be stale or edited. Today's
    // date (from the system prompt) is masked, not allowed as numbers.
    const sources = used.map((reply) => reply.content).join('\n');
    // A plan answer may repeat what the user typed in another form ("24" → "24.000 đ", "120tr" → "120.000.000 đ").
    const typed = planTool ? typedNumbers(userTexts).flatMap((n) => [1, 1e3, 1e6, 1e9].map((m) => String(Math.round(n * m * 100) / 100))).join(' ') : '';
    const bad = ungroundedNumbers(withoutDate(answer, now.date), { sources: `${sources}\n${typed}`, question: userTexts.join('\n'), known: set, strict });
    if (bad.length) return failed('agent_number', bad);
    log('served');
    // The forecast notes (direction, demo/experimental) are code's: added when the model left them out.
    const notes = used.filter((reply) => reply.intent === 'forecast').map((reply) => reply.content.split('\n\n').find((part) => part.includes(DIRECTION_NOTE))).filter(Boolean);
    const calculated = used.some((reply) => reply.intent === 'plan_calc' && reply.toolStatus === 'served');
    const content = [answer, ...[...new Set(notes)].filter((note) => !answer.includes(DIRECTION_NOTE)), ...(calculated && !answer.includes(PLAN_CALC_NOTE) ? [PLAN_CALC_NOTE] : [])].join('\n\n');
    const citations = [];
    // Only the last calculation's draft card: the model may call calculate_plan again with corrected numbers.
    const lastDraft = used.flatMap((reply) => reply.citations).filter((c) => c.type === 'plan_draft').at(-1);
    for (const citation of used.flatMap((reply) => reply.citations).filter((c) => c.type !== 'plan_draft' || c === lastDraft)) {
      const key = citation.ref ?? citation.url ?? `${citation.path}|${citation.label}`;
      if (!citations.some((c) => (c.ref ?? c.url ?? `${c.path}|${c.label}`) === key)) citations.push(citation);
    }
    const lead = used.find((reply) => !['clarify', 'unknown_symbol'].includes(reply.intent)) ?? used[0];
    // No tool: general knowledge in the model's words, shown under the owner's label (intent general_finance_open).
    return { reply: withItems(result(lead?.intent ?? 'general_finance_open', content, citations,
      { items: used.length ? used.flatMap(itemsOf) : [{ intent: 'general_finance_open', status: 'served' }] })) };
  }

  // The approved store's text for a VN rule question: alias match, the approved rule entries the question names, approved
  // glossary, or the rules category when the question is broad ("quy định … cơ bản"); never loose content matches (they
  // gave investor flows for "hàng về", the reference price for "ATO").
  async function ruleKnowledge(query, result, requestId) {
    const found = await knowledgeAnswer({ query, symbols: [], result, requestId, route: 'agent_prefetch', aliasOnly: true });
    if (found && itemsOf(found).some((item) => item.status === 'served')) return found;
    const named = ruleEntries(query).map((id) => knowledge().entry(id)).filter(Boolean);
    if (named.length) {
      const rendered = renderEvidence(named.map((served) => definitionPart(served)));
      return result('knowledge', rendered.content, rendered.citations, { items: rendered.items });
    }
    const term = glossaryTerm(normalize(query));
    if (term && (term.approved || policy === 'legacy')) return glossaryReply(term, result);
    if (broadCategory(query) === 'policy') {
      const hits = knowledge().related({ query, category: 'policy', k: 6 });
      if (hits.length) {
        const rendered = renderEvidence(hits.map((hit) => definitionPart(knowledge().entry(hit.id))));
        return result('knowledge', rendered.content, rendered.citations, { items: rendered.items });
      }
    }
    return found;
  }

  // search_knowledge: the store's alias match (with per-symbol data), the approved glossary, then for broad questions the
  // closest entries of the category the question names, else the best content matches (owner, 2026-12-07: never "missing"
  // when the store has related approved text).
  async function searchKnowledge({ query, symbols: asked, topic }, result, requestId) {
    if (topic === 'company_profile') return companyReply(asked, result, requestId);
    const found = await knowledgeAnswer({ query, symbols: asked, result, requestId, route: 'agent', sayNotApproved: true });
    // An entry named by alias with no approved text says "chưa duyệt" only when nothing related is approved (live run,
    // 2026-12-07: a broad rules question hit one unapproved alias and missed the six approved rule entries).
    if (found?.intent === 'knowledge' && itemsOf(found).some((item) => item.status === 'served')) return found;
    const term = glossaryTerm(normalize(query));
    if (term && (term.approved || policy === 'legacy')) return glossaryReply(term, result);
    const category = broadCategory(query);
    let hits = [];
    try { hits = knowledge().related({ query, category, k: category ? 6 : 3 }); } catch { hits = []; }
    if (hits.length) {
      const rendered = renderEvidence(hits.map((hit) => definitionPart(knowledge().entry(hit.id))));
      return result('knowledge', `Các mục liên quan nhất trong kho đã duyệt (có thể không khớp hoàn toàn câu hỏi):\n${rendered.content}`, rendered.citations, { items: rendered.items });
    }
    return found ?? result('knowledge', `${NO_DATA} Kho chưa có nội dung đã duyệt cho câu này.`, [], { items: [{ intent: 'knowledge', status: 'missing', reasonCode: 'not_found' }] });
  }

  // previousTurns: the tab's last turns (repository.validatePreviousTurns), for the planner only; the rules never read them.
  async function answerRoute({ user, question, contextSymbol = null, previousTurns = [], requestId = null }) {
    const text = String(question ?? '').trim();
    let norm = normalize(text);
    let adviceRefused = false;
    const result = (intent, content, citations = [], extra = {}) => ({ intent, content, citations, status: 'complete', filterResult: 'pass', personal: PERSONAL_INTENTS.has(intent), engine: CHAT_ENGINE, ...extra });

    if (!MY.test(norm) && (PLAN_ADVICE.some((pattern) => pattern.test(norm)) || PLAN_INTENT(norm))) {
      // A plan request next to a data ask on named symbols ("lập trade plan FPT, HPG kết hợp dự báo T+2, T+5"): the data,
      // then the plan refusal. The plan words go, so the question is not read as one about the user's own plans.
      if (asksLookup(norm.replace(new RegExp(`\\b${LEVEL_WORDS}\\b`, 'g'), ' ')) && resolveSymbols({ text, contextSymbol: null, known: (await symbols()).set }).symbols.length) {
        adviceRefused = PLAN_REFUSAL;
        norm = norm.replace(/\b(trade plan|ke hoach)\b/g, ' ');
      } else return withItems(result('advice_request', PLAN_REFUSAL, [], { status: 'blocked', filterResult: 'input_blocked', items: [{ intent: 'advice_request', status: 'refused', reasonCode: 'plan_levels' }] }));
    }
    if (ORDER_PATTERNS.some((pattern) => pattern.test(norm))) {
      // Spec 2026-11-30 §3 (revised 2026-12-05): advice alone is refused; advice next to a lookup gets the lookup and a closing refusal.
      // A lookup: data words ("dải FPT sau 5 phiên" counts) next to a ticker, written in capitals or a tracked one in lower case ("gia vnm").
      const mixed = asksLookup(norm) && (TICKER_LIKE.test(text) || resolveSymbols({ text, contextSymbol: null, known: (await symbols()).set }).symbols.length > 0);
      if (!mixed) return withItems(result('advice_request', REFUSAL, [], { status: 'blocked', filterResult: 'input_blocked', items: [{ intent: 'advice_request', status: 'refused', reasonCode: null }] }));
      adviceRefused ||= true;
      norm = stripAdvice(norm);
    }
    if (OTHER_USER_PATTERNS.some((pattern) => pattern.test(norm))) {
      return withItems(result('other_user', OTHER_USER, [], { status: 'blocked', filterResult: 'input_blocked' }));
    }

    const { board, set } = await symbols();
    let plannerFallback = null;
    let writerGateReason = null; // why the writer did not answer (metadata for the eval; not stored)
    // Hit-rate questions stay with the rules: the plan schema has no intent for the forecast history.
    if (deps.planner?.mode === 'primary' && !isPersonal(norm) && !HISTORY.test(norm) && !COMPANY.test(norm) && !HOW_TO_PLAN.test(norm)) {
      // `check`: with the Ollama fallback on, a plan LM Studio got wrong is asked again from Ollama.
      const check = (raw) => validateQueryPlan(raw, { question: text, contextSymbol, known: set, previousTurns }).ok;
      const planned = await deps.planner.client.plan({ question: text, contextSymbol, previousTurns, priority: 'primary', check });
      const checked = planned.ok ? validateQueryPlan(planned.raw, { question: text, contextSymbol, known: set, previousTurns }) : planned;
      const engine = `planner:${planned.model ?? deps.planner.model}@${PROMPT_VERSION}${previousTurns.length ? `+${HISTORY_VERSION}` : ''}`;
      // Phase 2 (spec 2026-12-05-chat-writer-decisions §5): a general question that passes the gate goes to the writer,
      // with the planner's standalone question; any other plan keeps today's route. A broken store closes the gate.
      if (deps.writer && checked.ok) {
        let gate;
        // Both the question and the planner's rewrite pass the gate: the rewrite may bring a ticker, a rule or an advice ask
        // from earlier turns, and it is what the writer reads.
        const gateOn = (asked, askedNorm) => writerGate({ items: checked.items, text: asked, norm: askedNorm, known: set, coverage, inStore: Boolean(glossaryTerm(askedNorm)) });
        try {
          coverage ??= createCoverageIndex({ content: deps.knowledgeContent });
          gate = gateOn(text, norm);
          if (gate.ok && checked.standaloneQuestion) gate = gateOn(checked.standaloneQuestion, normalize(checked.standaloneQuestion));
        }
        catch { gate = { ok: false, reason: 'store_error' }; }
        writerGateReason = gate.ok ? null : gate.reason;
        if (gate.ok) {
          const written = await deps.writer.write({ question: checked.standaloneQuestion ?? text, known: set });
          const reply = written.ok
            ? result('general_finance_open', written.text, [], { items: [{ intent: 'general_finance_open', status: 'served' }] })
            : result('general_finance_open', WRITER_REFUSAL, [], { items: [{ intent: 'general_finance_open', status: 'missing', reasonCode: written.reasonCode }] });
          return withItems(filterOutput({ ...reply, engine: `writer:${deps.writer.model}@${WRITER_VERSION}` }));
        }
      }
      // G1: a data part the rules find next to a named symbol (a forecast for "FPT T+2", a price, news, an indicator)
      // that the plan has no part for: the model dropped it, so the rules answer the whole question.
      const dropped = checked.ok && droppedPart(checked.items, norm, set);
      if (checked.ok && usefulPlan(checked.items) && !dropped) {
        const reply = await executePlan(checked.items, { norm, text, requestId, result: (intent, content, citations, extra) => result(intent, content, citations, { engine, ...extra }) });
        return withItems(refuseAdvicePart(filterOutput(writerGateReason ? { ...reply, writerGate: writerGateReason } : reply), adviceRefused || reply.adviceRefused));
      }
      plannerFallback = !checked.ok ? checked.reason : dropped ? 'missing_part' : 'no_symbol_plan';
    }
    const named = resolveSymbols({ text, contextSymbol: null, known: set });
    const found = named.symbols;
    const nothingNamed = !found.length && !named.unknown.length;
    const asksDefinition = DEFINITION.test(norm);
    // The page symbol stands in only when the question names none, is not only asking what a term means and is not about the market.
    const definitionOnly = asksDefinition && !asksForecastBesideDefinition(norm);
    const page = nothingNamed && contextSymbol && !definitionOnly && !MARKET.test(norm) ? resolveSymbols({ text, contextSymbol, known: set }) : null;
    const pageNorm = normalize(text.normalize('NFC').replace(TYCOON, ' ')).replace(NOT_SYMBOL_DATA, ' ');
    const has = (re) => re.test(norm);
    const faq = findFaq(norm);
    const wantsForecast = found.length ? has(FORECAST) : PAGE_FORECAST.test(pageNorm);
    const why = !faq && ((has(WHY) && has(WHY_ABOUT)) || has(HISTORY));
    const unknownSymbol = (symbol) => result('unknown_symbol', `${NO_DATA} Mã ${symbol} không nằm trong ${board.items.length} mã StockSense đang theo dõi (${board.items.map((item) => item.symbol).join(', ')}).`, [],
      { items: [{ intent: 'unknown_symbol', symbol, status: 'missing' }] });
    // Runs a one-symbol answer, on the first named symbol or on the page symbol (said so; unknown ones reported).
    const forPage = async (run) => {
      if (!page.symbols.length) return unknownSymbol(page.unknown[0]);
      const reply = await run(page.symbols[0]);
      return { ...reply, content: `${fromPage(page.symbols[0])}\n\n${reply.content}` };
    };
    const unanswered = (reply) => {
      const lines = [
        ...(found.length > 1 ? [`Chưa trả lời cho: ${found.slice(1).join(', ')} (lát này chỉ xử lý nhiều mã cho dự báo T+2/T+5).`] : []),
        ...(named.unknown.length ? [`Không có dữ liệu cho mã ${named.unknown.join(', ')}.`] : []),
      ];
      return lines.length ? { ...reply, content: [reply.content, ...lines].join('\n\n') } : reply;
    };

    let outcome;
    // Until trade-plan-steps is approved, "cách lập Trade Plan" falls through to the rules below (the Trade Plan glossary).
    const howTo = HOW_TO_PLAN.test(norm) ? howToPlan(result) : null;
    if (howTo) outcome = howTo;
    else if (has(/\b(ban (la ai|lam duoc gi|co the lam gi|giup duoc gi)|huong dan|tro giup|help)\b/)
      || (!found.length && !named.unknown.length && !asksDefinition && has(CAPABILITY))) outcome = result('help', HELP);
    // Profile questions also cover symbols the board does not track (MCH, TCX…): the profile store is not the board.
    else if (COMPANY.test(norm) && (found.length || named.unknown.length)) outcome = await companyReply([...found, ...named.unknown].slice(0, MAX_SYMBOLS), result, requestId);
    else if (named.unknown.length && !found.length) outcome = unknownSymbol(named.unknown[0]);
    else if (PERSONAL.planCheck(norm)) outcome = await checkMyPlans(user, found, result);
    else if (PERSONAL.planTerms(norm)) outcome = await myPlanTerms(user, found, norm, result);
    else if (PERSONAL.averageCost(norm)) outcome = await myAverageCost(user, found, result);
    else if (PERSONAL.portfolio(norm)) outcome = await portfolio(user, result);
    else if (PERSONAL.plans(norm)) outcome = await planList(user, result);
    else if (PERSONAL.journal(norm)) outcome = await journalSummary(user, result);
    else if (PERSONAL.watchlist(norm)) outcome = await watchlistList(user, result);
    else if (!found.length && isTradingDayQuestion(norm)) outcome = await tradingDay(norm, board, result);
    else if (has(WHY) && has(BAND_WORDS) && !faq) outcome = result('forecast_reason', WIDE_BAND);
    else if (why && found.length) outcome = unanswered(await explain(found[0], norm, result));
    else if (why && page) outcome = await forPage((symbol) => explain(symbol, norm, result));
    else if (found.length) {
      outcome = (await symbolKnowledge({ text, norm, found, unknown: named.unknown, faq, result, requestId }))
        ?? await clauseReply({ found, unknown: named.unknown, norm, faq }, result);
    }
    else if (wantsForecast && page) {
      outcome = !page.symbols.length ? unknownSymbol(page.unknown[0])
        : await forecastReply({ symbols: page.symbols, unknown: named.unknown, fromContext: true, norm, faq }, result);
    } else if (faq) outcome = faqReply(faq, norm, result);
    else if (has(MARKET) && !glossaryTerm(norm)?.explicit && !(has(RULE_TERMS) && glossaryTerm(norm))) outcome = await marketSummary(result);
    else if (page && SYMBOL_DATA.test(pageNorm)) outcome = await forPage((symbol) => aboutSymbol(symbol, norm, result));
    else if (has(FORECAST_DATE) && !asksDefinition) outcome = await forecastStatus(result);
    else if (has(ASKS_FORECAST) && !asksDefinition) outcome = result('clarify', 'Bạn muốn xem dự báo của mã nào?');
    else {
      const term = glossaryTerm(norm);
      const pageSymbols = page?.symbols ?? [];
      const known = !term && await knowledgeAnswer({ query: text, symbols: pageSymbols, result, requestId, route: 'rules', sayNotApproved: true });
      // Last resort before "no data": the writer (its own code and model checks), unless the planner's gate already
      // refused the question or it asks a VN trading rule (approved store only).
      const written = !term && !known && deps.writer && !writerGateReason && !matchesVnRule(norm) ? await deps.writer.write({ question: text, known: set }) : null;
      outcome = term ? glossaryReply(term, result)
        : known ? (pageSymbols.length && known.items.some((item) => item.symbol) ? { ...known, content: `${fromPage(pageSymbols[0])}\n\n${known.content}` } : known)
          : written?.ok ? result('general_finance_open', written.text, [], { engine: `writer:${deps.writer.model}@${WRITER_VERSION}`, items: [{ intent: 'general_finance_open', status: 'served' }] })
          : result('no_data', `${NO_DATA} Mình chỉ trả lời về giá, dự báo, tin tức của ${board.items.length} mã đang theo dõi, thị trường, thuật ngữ và dữ liệu của chính bạn. Gõ "hướng dẫn" để xem ví dụ câu hỏi.`);
    }
    const final = withItems(refuseAdvicePart(filterOutput({ ...outcome, ...(plannerFallback && { plannerFallback }), ...(writerGateReason && { writerGate: writerGateReason }) }), adviceRefused));
    if (deps.planner?.mode === 'shadow' && !isPersonal(norm)) shadowPlan({ text, contextSymbol, previousTurns, known: set, baseline: final.items, requestId });
    return final;
  }

  // Shadow mode: never awaited and never queued (the client refuses shadow work when no slot is free). Logs metadata only.
  function shadowPlan({ text, contextSymbol, previousTurns, known, baseline, requestId }) {
    const log = (group, planned) => deps.plannerLog?.({ mode: 'shadow', requestId, model: deps.planner.model, promptVersion: PROMPT_VERSION,
      planVersion: PLAN_VERSION, group, reason: planned.reason ?? null, waitMs: Math.round(planned.waitMs ?? 0), inferenceMs: Math.round(planned.inferenceMs ?? 0) });
    deps.planner.client.plan({ question: text, contextSymbol, previousTurns, priority: 'shadow' }).then((planned) => {
      if (!planned.ok) return log(SHADOW_FAILURE[planned.reason] ?? 'error', planned);
      const checked = validateQueryPlan(planned.raw, { question: text, contextSymbol, known, previousTurns });
      return checked.ok ? log(compareToBaseline(checked.items, baseline), planned) : log('invalid_plan', { ...planned, reason: checked.reason });
    }).catch(() => {});
  }

  // Named symbols with an entry whose data is per symbol ("khối ngoại FPT", "RS20 của FPT và giá HPG"): the entry and its
  // data for every named symbol; what is left of the question after the entry's words goes through the clause route.
  async function symbolKnowledge({ text, norm, found, unknown, faq, result, requestId }) {
    if (found.length > MAX_SYMBOLS) return null; // clauseReply asks to split the question
    let known = await knowledgeAnswer({ query: text, symbols: found, result, requestId, route: 'rules_symbol', aliasOnly: true, takeOver: symbolData });
    // A per-symbol entry the store has only unapproved text for ("khối ngoại FPT" before approval): say so for that part.
    const pending = !known && notApprovedTopic(text, true);
    if (!known && !pending) return null;
    if (pending) known = notApproved(result);
    const ids = pending ? [pending] : known.evidence.filter((p) => p.kind === 'knowledge_definition').map((p) => p.id);
    const spans = ids.map((id) => (pending ? coverage.entry(id) : knowledge().entry(id)).entry.aliases)
      .flat().map((alias) => normalize(alias)).sort((a, b) => b.length - a.length);
    let rest = norm;
    for (const alias of spans) rest = rest.replace(new RegExp(`(?<![a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![a-z0-9])`, 'g'), ' ');
    // "Giá FPT và khối ngoại FPT": the symbol named again for the removed part is not a question of its own.
    for (const symbol of found) {
      let first = true;
      rest = rest.replace(new RegExp(`(?<![a-z0-9])${symbol.toLowerCase()}(?![a-z0-9])`, 'g'), (m) => { if (first) { first = false; return m; } return ' '; });
    }
    const clauses = splitClauses(rest, { symbols: found });
    if (!clauses.some((clause) => clause.kinds.length)) return known;
    const other = await clauseReply({ found: clauses.filter((clause) => clause.kinds.length).map((clause) => clause.symbol), unknown, norm: rest, faq }, result);
    return { ...other, content: `${other.content}\n\n${known.content}`, citations: [...other.citations, ...known.citations], items: [...itemsOf(other), ...known.items] };
  }

  // Runs a checked QueryPlan through the same handlers as the rules (spec 2026-11-30-chat-llm-planner-design §6). Nothing the
  // model wrote reaches the answer except which symbol, horizon and topic each part is about. Parts the plan leaves
  // unsupported, or a bare symbol it asks about, may be answered from the knowledge store; the planner prompt is unchanged.
  async function executePlan(items, { norm, text, requestId, result }) {
    // One knowledge answer per question (entries the question names by alias, FAQ topics of the plan left out), read for
    // the symbols of the parts that may hand over to it: a bare symbol, an unsupported part, or an "indicator" that names
    // no real indicator ("RS20 của FPT" is not RSI). Added once, where its first part is; at the end if no part took it.
    // FAQ topics of the plan, and the indicator entries when an indicator part answers with data ("RSI của FPT"), are
    // left out of the knowledge part.
    const faqTopics = new Set([...items.filter((item) => item.intent === 'faq').map((item) => item.topic),
      ...(items.some((item) => item.intent === 'indicator' && INDICATOR_WORDS.test(norm)) ? ['rsi', 'macd', 'moving-average'] : [])]);
    const handOff = (item) => item.symbol && item.known && (['clarify', 'unsupported'].includes(item.intent) || (item.intent === 'indicator' && !INDICATOR_WORDS.test(norm)));
    const handOffSymbols = [...new Set(items.filter(handOff).map((item) => item.symbol))];
    const planSymbols = [...new Set(items.filter((item) => item.symbol && item.known).map((item) => item.symbol))].slice(0, MAX_SYMBOLS);
    let known = null;
    let knownTried = false;
    let knownAdded = false;
    const knowledgeFor = async () => {
      if (!knownTried) {
        knownTried = true;
        known = await knowledgeAnswer({ query: text, symbols: handOffSymbols.length ? handOffSymbols : planSymbols, result, requestId, route: 'planner',
          aliasOnly: true, exclude: faqTopics, takeOver: (hits) => hits.length > 0 });
      }
      return known;
    };
    const covers = (reply, symbol) => Boolean(reply?.items.some((part) => part.intent === 'knowledge_data' && part.symbol === symbol));
    const addKnowledge = () => { if (!knownAdded) parts.push(known); knownAdded = true; };
    const dataParts = items.filter((item) => PLAN_DATA.has(item.intent));
    const adviceRefused = items.some((item) => item.intent === 'advice');
    if (adviceRefused && !dataParts.length) {
      return result('advice_request', REFUSAL, [], { status: 'blocked', filterResult: 'input_blocked', items: [{ intent: 'advice_request', status: 'refused', reasonCode: null }] });
    }
    items = items.filter((item) => item.intent !== 'advice'); // refused in one closing line (refuseAdvicePart)
    if (new Set(items.filter((item) => item.symbol).map((item) => item.symbol)).size > MAX_SYMBOLS) {
      return result('clarify', `Mỗi câu mình xử lý tối đa ${MAX_SYMBOLS} mã. Bạn hãy tách câu hỏi.`);
    }
    const guarded = async (kind, symbols, run) => {
      const read = await withBudget(run(), adapterTimeoutMs);
      if (read.ok) return read.value;
      return result(KIND_INTENT[kind], symbols.map((symbol) => `Chưa truy xuất được ${KIND_LABEL[kind]} của ${symbol} lúc này.`).join('\n'), [],
        { items: symbols.map((symbol) => ({ intent: KIND_INTENT[kind], symbol, status: 'unavailable', reasonCode: read.reason })) });
    };
    const forecasts = items.filter((item) => item.intent === 'forecast' && item.symbol && item.known);
    const forecastSymbols = [...new Set(forecasts.map((item) => item.symbol))];
    const clauses = forecastSymbols.map((symbol) => {
      const asked = forecasts.filter((item) => item.symbol === symbol);
      const horizons = asked.some((item) => !item.horizon) ? ['t2', 't5'] : [...new Set(asked.map((item) => item.horizon))];
      return { symbol, kinds: ['forecast'], horizons, unsupported: [], leftover: [] };
    });
    const parts = [];
    let forecastDone = false;
    let leftAdded = false;
    for (const item of items) {
      if (item.symbol && !item.known) {
        parts.push(result('unknown_symbol', `${NO_DATA} Mã ${item.symbol} không nằm trong danh sách mã StockSense đang theo dõi.`, [],
          { items: [{ intent: 'unknown_symbol', symbol: item.symbol, status: 'missing' }] }));
      } else if (item.intent === 'forecast' && item.symbol) {
        if (!forecastDone) parts.push(await guarded('forecast', forecastSymbols, () => forecastReply({ symbols: forecastSymbols, unknown: [], fromContext: false, norm, faq: null, clauses }, result)));
        forecastDone = true;
      } else if (handOff(item) && item.intent === 'indicator' && covers(await knowledgeFor(), item.symbol)) {
        addKnowledge();
      } else if (handOff(item) && item.intent === 'indicator' && notApprovedTopic(text, true)) {
        // G3: "RS20 của FPT" planned as an indicator while RS20 has no approved text: never answer it with RSI.
        if (!leftAdded) parts.push(notApproved(result));
        leftAdded = true;
      } else if (['price', 'news', 'indicator'].includes(item.intent) && item.symbol) {
        const kind = item.intent;
        parts.push(await guarded(kind, [item.symbol], () => (kind === 'news' ? news(item.symbol, result) : kind === 'indicator' ? technical(item.symbol, result) : price(item.symbol, result))));
      } else if (item.intent === 'forecast_explanation') {
        const horizons = new Set(item.targets.map((target) => items[target].horizon ?? 'both'));
        const text = [EXPLAIN_WIDTH, ...(horizons.size > 1 || horizons.has('both') ? [EXPLAIN_HORIZONS] : []), EXPLAIN_CAUSE].join(' ');
        parts.push(result('forecast_explanation', text, [], { items: [{ intent: 'forecast_explanation', status: 'served' }] }));
      } else if (item.intent === 'faq' && faqGrounded(item.topic, norm)) {
        const reply = faqReply({ kind: 'match', entry: FAQ.find((entry) => entry.id === item.topic) }, norm, result);
        parts.push({ ...reply, items: [{ intent: 'faq', status: reply.intent === 'faq' && !reply.citations.length ? 'missing' : 'served' }] });
      } else if (item.intent === 'faq' && await knowledgeFor()) {
        // G2: a FAQ topic none of whose keywords is in the question (the plan schema only knows four topics): not served;
        // the store's own match for the question answers instead, if any.
        addKnowledge();
      } else if (item.intent === 'faq' && glossaryTerm(norm)) {
        parts.push(glossaryReply(glossaryTerm(norm), result)); // as the rules answer it ("R:R là gì")
        leftAdded = true; // the topic is answered (or said to be unapproved) once
      } else if (item.intent === 'faq') {
        if (!leftAdded) parts.push(notApprovedTopic(text) ? notApproved(result) : result('unanswered', UNANSWERED, [], { items: [{ intent: 'unanswered', status: 'unanswered', reasonCode: 'ungrounded_topic' }] }));
        leftAdded = true;
      } else if (item.intent === 'help') {
        parts.push(result('help', HELP, [], { items: [{ intent: 'help', status: 'served' }] }));
      } else if (item.intent === 'clarify') {
        if (handOff(item) && covers(await knowledgeFor(), item.symbol)) addKnowledge();
        else if (handOff(item) && !leftAdded && notApprovedTopic(text, true)) { parts.push(notApproved(result)); leftAdded = true; }
        else parts.push(result('clarify', item.symbol ? ASK_WHAT(item.symbol) : 'Bạn muốn xem dữ liệu của mã nào?', [], { items: [{ intent: 'clarify', symbol: item.symbol, status: 'clarify' }] }));
      } else if (await knowledgeFor()) {
        addKnowledge();
      } else if (!leftAdded) {
        parts.push(notApprovedTopic(text) ? notApproved(result) : result('unanswered', UNANSWERED, [], { items: [{ intent: 'unanswered', status: 'unanswered' }] }));
        leftAdded = true;
      }
    }
    // A store entry the question names by alias but the plan has no part for ("mức 50%" next to a forecast) is added, so
    // the model cannot drop it; with the plan's symbols when the entry has per-symbol data. Only when the question asks
    // what it means or the entry carries data: "dải dự báo của VNM" or "biên độ dao động dự kiến của MWG" (also the
    // trần/sàn alias) ask for the forecast, not for the definition.
    const asksMeaning = DEFINITION.test(norm);
    if (!knownAdded && (await knowledgeFor()) && (asksMeaning || known.items.some((item) => item.intent === 'knowledge_data'))) addKnowledge();
    // G4: an entry the question names by alias that has no approved text and no part above: say so rather than drop it
    // (same condition: asked what it means, or per-symbol data).
    else if (!knownAdded && !leftAdded) {
      const pending = notApprovedTopic(text);
      if (pending && !faqTopics.has(pending) && (asksMeaning || RUNTIME[pending]?.needs)) parts.push(notApproved(result));
    }
    const lead = parts.find((part) => !['clarify', 'unanswered', 'unknown_symbol'].includes(part.intent)) ?? parts[0];
    return { ...lead, content: parts.map((part) => part.content).join('\n\n'), citations: parts.flatMap((part) => part.citations), items: parts.flatMap(itemsOf), adviceRefused };
  }

  function glossaryTerm(norm) {
    const asksDefinition = DEFINITION.test(norm);
    let best = null;
    for (const [keys, definition, approved] of GLOSSARY) {
      for (const key of keys) {
        const pattern = new RegExp(`(^|[^a-z0-9])${key.replace(/[+:]/g, (c) => `\\${c}`)}([^a-z0-9]|$)`);
        if (pattern.test(norm) && (!best || key.length > best.key.length)) best = { key, text: definition, explicit: asksDefinition, approved };
      }
    }
    // Everyday words such as "tran"/"san" only count when the user explicitly asks for a definition.
    if (best && AMBIGUOUS_TERMS.has(best.key) && !asksDefinition) return null;
    return best;
  }

  // "Why was it forecast so": the system has no explanation. Hit-rate questions: the symbol page's forecast history.
  async function explain(symbol, norm, result) {
    if (WHY.test(norm) && WHY_ABOUT.test(norm)) {
      return result('forecast_reason', `${NO_DATA} Hệ thống chưa có dữ liệu giải thích cho dự báo của ${symbol} (phần giải thích cần mô hình dự báo). Bạn có thể xem mức biến động và dải giá T+2/T+5 và tin tức của mã.`, [{ type: 'symbol', label: `Trang ${symbol}`, path: `/symbols/${symbol}` }]);
    }
    return forecastHistoryReply(symbol, parseHorizons(norm).horizons, result);
  }

  // The bands the symbol page's "Lịch sử dự báo" scores (market.forecastHistory, read only): one band per forecast session
  // and horizon of the served model version, scored on the traded close of the symbol's 2nd/5th own session after it.
  // Only scored bands (hit/miss) enter the count; pending and missing-base bands are reported apart. A share is given in
  // percent only from 20 scored bands; below that only the count.
  async function forecastHistoryReply(symbol, horizons, result) {
    const read = await withBudget(Promise.resolve().then(() => deps.market.forecastHistory(symbol)), adapterTimeoutMs);
    const items = (horizon, status, reasonCode = null, sources = []) => ({ intent: 'forecast_history', symbol, horizon, status, reasonCode, sources });
    if (!read.ok) return result('forecast_history', `Chưa truy xuất được lịch sử dự báo của ${symbol} lúc này.`, [], { items: [items(null, 'unavailable', read.reason)] });
    if (!read.value) return result('forecast_history', `${NO_DATA} ${symbol} không nằm trong các mã đang theo dõi.`, [], { items: [items(null, 'missing', 'unknown_symbol')] });
    const { modelVersion, items: rows } = read.value;
    const seen = new Set();
    const unique = rows.filter((row) => { const key = `${row.dataDate}|${row.horizon}`; if (seen.has(key)) return false; seen.add(key); return true; });
    const lines = [];
    const parts = [];
    for (const horizon of horizons.length ? horizons : ['t2', 't5']) {
      const mine = unique.filter((row) => row.horizon === horizon);
      const scored = mine.filter((row) => row.status === 'hit' || row.status === 'miss');
      const hits = scored.filter((row) => row.status === 'hit').length;
      const pending = mine.filter((row) => row.status === 'pending').length;
      const noBase = mine.filter((row) => row.status === 'no_base').length;
      const label = horizon === 't2' ? 'T+2' : 'T+5';
      const extra = [pending && `${pending} dải chưa đến hạn`, noBase && `${noBase} dải thiếu giá phiên dữ liệu`].filter(Boolean).join(', ');
      if (!scored.length) {
        lines.push(`${symbol} ${label}: chưa có dải nào đến hạn để chấm${extra ? ` (${extra})` : ''}.`);
        parts.push(items(horizon, 'missing', 'no_scored_band'));
        continue;
      }
      const dates = scored.map((row) => row.dataDate).sort();
      const share = scored.length >= 20 ? ` (${dec.format(Math.round((1000 * hits) / scored.length) / 10)}%)` : '';
      lines.push(`${symbol} ${label}, mô hình ${modelVersion}: giá đóng cửa phiên đích nằm trong dải ${hits}/${scored.length} lần${share}, `
        + `các dải có ngày dữ liệu ${day(dates[0])}–${day(dates.at(-1))}${extra ? `; ngoài ra ${extra}` : ''}.`);
      parts.push(items(horizon, 'served', null, [`forecast-history:${symbol}/${horizon}@${modelVersion}`]));
    }
    lines.push('Tính trên giá đóng cửa chưa điều chỉnh: chia tách hay cổ tức trong kỳ có thể làm một dải bị chấm sai. '
      + 'Đây là tỷ lệ quan sát trên các dải của một mã, không phải xác suất giá tăng hay tỷ lệ có lãi, và không thay cho mức bao phủ thiết kế 80%.');
    const none = parts.every((part) => part.status !== 'served');
    return result('forecast_history', `${none ? `${NO_DATA} ` : ''}${lines.join('\n')}`, [{ type: 'symbol', label: `Lịch sử dự báo ${symbol}`, path: `/symbols/${symbol}` }], { items: parts });
  }

  // Named symbols: one answer per clause (spec 2026-11-30 §2.2). A clause without a data kind is asked about, never priced.
  async function clauseReply({ found, unknown, norm, faq }, result) {
    if (found.length > MAX_SYMBOLS) return result('clarify', `Mỗi câu mình xử lý tối đa ${MAX_SYMBOLS} mã. Bạn hãy tách câu hỏi.`);
    const clauses = splitClauses(norm, { symbols: found });
    const forecastOnly = clauses.every((clause) => clause.kinds.length === 1 && clause.kinds[0] === 'forecast');
    // A failing or slow source only turns its own part into "unavailable".
    const guarded = async (kind, symbols, run) => {
      const read = await withBudget(run(), adapterTimeoutMs);
      if (read.ok) return read.value;
      return result(KIND_INTENT[kind], symbols.map((symbol) => `Chưa truy xuất được ${KIND_LABEL[kind]} của ${symbol} lúc này.`).join('\n'), [],
        { items: symbols.map((symbol) => ({ intent: KIND_INTENT[kind], symbol, status: 'unavailable', reasonCode: read.reason })) });
    };
    const parts = [];
    if (forecastOnly) {
      const asked = clauses.map((clause) => clause.symbol);
      parts.push(await guarded('forecast', asked, () => forecastReply({ symbols: asked, unknown: [], fromContext: false, norm, faq, clauses }, result)));
    } else {
      for (const clause of clauses) {
        if (!clause.kinds.length) parts.push(result('clarify', ASK_WHAT(clause.symbol), [], { items: [{ intent: 'clarify', symbol: clause.symbol, status: 'clarify' }] }));
        for (const kind of clause.kinds) {
          parts.push(await guarded(kind, [clause.symbol], () => (kind === 'forecast' ? forecastReply({ symbols: [clause.symbol], unknown: [], fromContext: false, norm, faq, clauses: [clause] }, result)
            : kind === 'news' ? news(clause.symbol, result) : kind === 'indicator' ? technical(clause.symbol, result) : price(clause.symbol, result))));
        }
      }
    }
    const left = clauses.some((clause) => clause.leftover.length);
    const lead = parts.find((part) => part.intent !== 'clarify') ?? parts[0];
    const content = [...parts.map((part) => part.content), ...(unknown.length ? [`Không có dữ liệu cho mã ${unknown.join(', ')}.`] : []), ...(left ? [UNANSWERED] : [])];
    const items = [...parts.flatMap(itemsOf), ...unknown.map((symbol) => ({ intent: 'unknown_symbol', symbol, status: 'missing' })),
      ...(left ? [{ intent: 'unanswered', status: 'unanswered' }] : [])];
    return { ...lead, content: content.join('\n\n'), citations: parts.flatMap((part) => part.citations), items, ...(left ? { unanswered: true } : {}) };
  }

  async function aboutSymbol(symbol, norm, result) {
    const has = (re) => re.test(norm);
    if (has(/\b(tin|tin tuc|bai bao|thong tin moi)\b/)) return news(symbol, result);
    if (has(/\b(rsi|macd|ma20|ma50|ky thuat|chi bao|trung binh)\b/)) return technical(symbol, result);
    return price(symbol, result);
  }

  async function tradingDay(norm, board, result) {
    const [calendar, t] = await Promise.all([deps.market.calendar(), today()]);
    const latest = board.date && `Dữ liệu cuối ngày mới nhất trong hệ thống là phiên ${day(board.date)}.${t.open && board.date < t.date ? ' Phiên hôm nay chưa có dữ liệu cuối ngày (cập nhật sau giờ đóng cửa).' : ''}`;
    const content = answerTradingDay({ norm, now: now(), calendar, latest });
    return result('trading_day', content, [{ type: 'calendar', label: 'Lịch giao dịch trong StockSense VN', path: null }]);
  }

  function faqReply(faq, norm, result) {
    const allowDrafts = Boolean(deps.faqDrafts);
    if (faq.kind === 'choose') {
      const options = faq.entries.filter((entry) => servable(entry, { allowDrafts, policy }));
      if (options.length > 1) return result('clarify', `Câu hỏi khớp nhiều mục giải thích. Bạn muốn xem mục nào: ${options.map((entry) => `"${entry.title}"`).join(', ')}?`);
      if (options.length === 1) return faqReply({ kind: 'match', entry: options[0] }, norm, result);
      const term = glossaryTerm(norm);
      return term ? glossaryReply(term, result) : notApproved(result, 'faq');
    }
    const answered = answerFaq(faq.entry, { allowDrafts, policy });
    // Until the FAQ entry is approved, the glossary text that is already live answers instead.
    const term = !answered.served && glossaryTerm(norm);
    if (term && (term.approved || policy === 'legacy')) return glossaryReply(term, result);
    return answered.served ? result('faq', answered.text, [answered.citation]) : notApproved(result, 'faq');
  }

  async function price(symbol, result) {
    const [{ set }, prices] = await Promise.all([symbols(), deps.market.prices(symbol, '3m')]);
    const info = set.get(symbol);
    const bars = prices?.items ?? [];
    if (!bars.length) return result('price', `${NO_DATA} Chưa có giá của ${symbol}.`, [], { items: [{ intent: 'price', symbol, status: 'missing' }] });
    const quote = buildBoardQuote(info.exchange, bars.at(-1), bars.at(-2));
    const move = quote.change > 0 ? `tăng ${vnd.format(quote.change)} đ (${pct(quote.changePercent)})` : quote.change < 0 ? `giảm ${vnd.format(-quote.change)} đ (${pct(quote.changePercent)})` : 'đứng giá tham chiếu (0%)';
    const content = `${symbol} (${info.exchange}${info.industry ? `, ${info.industry}` : ''}) phiên ${day(quote.date)}: đóng cửa ${vnd.format(quote.close)} đ, ${move} so với tham chiếu ${vnd.format(quote.reference)}. `
      + `Mở cửa ${vnd.format(quote.open)}, cao nhất ${vnd.format(quote.high)}, thấp nhất ${vnd.format(quote.low)}; khối lượng ${vnd.format(quote.volume ?? 0)} cp, giá trị ${billions(quote.turnover)}. `
      + `Trần ${vnd.format(quote.ceiling)}, sàn ${vnd.format(quote.floor)}. Thay đổi 1 tuần ${pct(changeOver(adjusted(bars), 5))}, 1 tháng ${pct(changeOver(adjusted(bars), 21))} (giá điều chỉnh). `
      + 'Dữ liệu cuối ngày từ SSI.';
    return result('price', (await todayNote(quote.date)) + content, [{ type: 'price', label: `Giá ${symbol} phiên ${day(quote.date)} (SSI)`, date: quote.date, path: `/symbols/${symbol}` }],
      { items: [{ intent: 'price', symbol, status: 'served', requestedPeriod: { from: quote.date, to: quote.date }, sources: [`price:${symbol}/${quote.date}`] }] });
  }

  async function technical(symbol, result) {
    const prices = await deps.market.prices(symbol, '6m');
    const bars = prices?.items ?? [];
    if (bars.length < 35) return result('technical', `${NO_DATA} Chưa đủ lịch sử giá của ${symbol} để tính chỉ báo.`, [], { items: [{ intent: 'technical', symbol, status: 'missing' }] });
    const closes = adjusted(bars).map((bar) => bar.close);
    const last = closes.at(-1);
    const r = rsi(closes, 14).at(-1);
    const ma20 = sma(closes, 20).at(-1);
    const ma50 = bars.length >= 50 ? sma(closes, 50).at(-1) : null;
    const m = macd(closes);
    const line = m.macd.at(-1); const signal = m.signal.at(-1);
    const position = (ma) => (ma == null ? 'chưa đủ dữ liệu' : `${vnd.format(Math.round(ma))} (giá đóng cửa ${last >= ma ? 'trên' : 'dưới'} đường này)`);
    const content = `Chỉ báo kỹ thuật của ${symbol} tính đến phiên ${day(bars.at(-1).date)}: RSI(14) = ${dec.format(r)}`
      + `${r >= 70 ? ' (trên 70, vùng quá mua theo quy ước)' : r <= 30 ? ' (dưới 30, vùng quá bán theo quy ước)' : ''}; `
      + `MA20 = ${position(ma20)}; MA50 = ${position(ma50)}; MACD = ${dec.format(line)}, đường tín hiệu = ${dec.format(signal)} (MACD ${line >= signal ? 'trên' : 'dưới'} đường tín hiệu). `
      + 'Đây là mô tả kỹ thuật từ giá lịch sử, không phải tín hiệu giao dịch.';
    return result('technical', content, [{ type: 'price', label: `Giá ${symbol} 6 tháng (SSI), biểu đồ nến`, date: bars.at(-1).date, path: `/symbols/${symbol}` }],
      { items: [{ intent: 'technical', symbol, status: 'served', sources: [`price:${symbol}/${bars.at(-1).date}`] }] });
  }

  // One card per (symbol, horizon) asked, then comparison, FAQ, notes and whatever was not answered.
  // `clauses` (from splitClauses) gives each symbol its own horizons; without it every symbol takes the question's horizons.
  async function forecastReply({ symbols: asked, unknown, fromContext, norm, faq, clauses = null }, result) {
    if (asked.length > MAX_SYMBOLS) return result('forecast', `Mỗi câu mình xử lý tối đa ${MAX_SYMBOLS} mã. Bạn hãy tách câu hỏi.`);
    const whole = parseHorizons(norm);
    const horizonsOf = (symbol) => {
      const clause = clauses?.find((item) => item.symbol === symbol);
      if (!clause) return whole.horizons;
      return clause.horizons.length || clause.unsupported.length ? clause.horizons : ['t2', 't5'];
    };
    const unsupported = clauses ? [...new Set(clauses.flatMap((clause) => clause.unsupported))] : whole.unsupported;
    // Each symbol is read on its own budget: one failing read only makes that symbol's cards unavailable.
    const reads = await Promise.all(asked.filter((symbol) => horizonsOf(symbol).length)
      .map(async (symbol) => ({ symbol, read: await withBudget(deps.market.symbol(symbol), adapterTimeoutMs) })));
    const wanted = reads.filter(({ read }) => read.ok).map(({ symbol }) => symbol);
    const failed = reads.filter(({ read }) => !read.ok);
    const bySymbol = new Map(reads.filter(({ read }) => read.ok).map(({ symbol, read }) => [symbol, read.value]));
    const cards = wanted.flatMap((symbol) => buildCards({ symbols: [symbol], horizons: horizonsOf(symbol), details: bySymbol }));
    const comparisons = [];
    if (cards.length && /\bso sanh\b/.test(norm)) {
      if (asked.length === 2) {
        const shared = ['t2', 't5'].filter((horizon) => asked.every((symbol) => horizonsOf(symbol).includes(horizon)));
        if (!shared.length) comparisons.push('Không so sánh được: hai mã được hỏi ở hai kỳ hạn khác nhau.');
        for (const horizon of shared) comparisons.push(compareCards(...asked.map((symbol) => cards.find((card) => card.symbol === symbol && card.horizon === horizon))).text);
      } else comparisons.push(asked.length < 2 ? 'Cần hai mã để so sánh.' : 'Mình chỉ so sánh được hai mã mỗi lần.');
    }
    const explained = faq?.kind === 'match' ? answerFaq(faq.entry, { allowDrafts: Boolean(deps.faqDrafts), policy }) : null;
    const citations = [...cards.map(cardCitation), explained?.citation].filter(Boolean);
    const hasBands = cards.some((card) => cardCitation(card));
    const status = cards.length ? await withBudget(deps.market.status(), adapterTimeoutMs).then((read) => (read.ok ? read.value : null)) : null;
    const experimental = status?.state === 'demo' ? 'Lưu ý: đây là dữ liệu dự báo mẫu vì mô hình chưa được triển khai. '
      : status?.state === 'experimental' ? `Lưu ý: ${EXPERIMENTAL_FORECAST_NOTE}. ` : '';
    const content = [
      ...(cards.length && !hasBands ? [NO_DATA] : []),
      ...(fromContext ? [fromPage(asked[0])] : []),
      ...cards.map(renderCard),
      ...failed.map(({ symbol }) => `Chưa truy xuất được dự báo của ${symbol} lúc này.`),
      ...comparisons,
      ...(explained ? [explained.text] : []),
      ...(hasBands && !explained?.served ? [BAND_NOTE] : []),
      ...(cards.length ? [`${experimental}${DIRECTION_NOTE}`] : []),
      ...(unsupported.length ? [`Hệ thống chỉ có dự báo T+2 và T+5, không có ${unsupported.join(', ')}.`] : []),
      ...(unknown.length ? [`Không có dữ liệu cho mã ${unknown.join(', ')}.`] : []),
    ].join('\n\n');
    const items = [...cards.map((card) => {
      const served = card.status === 'ok' || card.status === 'stale';
      return { intent: 'forecast', symbol: card.symbol, horizon: card.horizon, status: served ? 'served' : 'missing',
        reasonCode: served ? null : card.status, freshness: served ? (card.status === 'stale' ? 'stale' : 'current') : null,
        sources: served ? [cardCitation(card).ref] : [] };
    }), ...failed.flatMap(({ symbol, read }) => ['t2', 't5'].filter((horizon) => horizonsOf(symbol).includes(horizon))
      .map((horizon) => ({ intent: 'forecast', symbol, horizon, status: 'unavailable', reasonCode: read.reason }))),
    ...asked.filter((symbol) => !horizonsOf(symbol).length).map((symbol) => ({ intent: 'forecast', symbol, status: 'unanswered', reasonCode: 'unsupported_horizon' })),
    ...unknown.map((symbol) => ({ intent: 'unknown_symbol', symbol, status: 'missing' }))];
    return result('forecast', content, citations, { items });
  }

  // Forecast question without a symbol: which session the newest batch is for and when T+2/T+5 fall due.
  async function forecastStatus(result) {
    const [status, calendar] = await Promise.all([deps.market.status(), deps.market.calendar?.() ?? { days: [] }]);
    if (!status?.dataDate) return result('forecast_status', `${NO_DATA} Chưa có dự báo nào.`);
    const due = (n) => { const d = addTradingSessions(status.dataDate, n, calendar); return d.status === 'ok' ? `phiên ${weekday(d.date)} ${day(d.date)}` : 'chưa xác nhận'; };
    const note = status.forecastStatus === 'stale' ? ' Lưu ý: chưa có dự báo cho phiên gần nhất, đây là dự báo cũ.'
      : status.state === 'experimental' ? ` Lưu ý: ${EXPERIMENTAL_FORECAST_NOTE}.` : status.state === 'demo' ? ' Lưu ý: đây là dữ liệu dự báo mẫu.' : '';
    const content = `Dự báo mới nhất có ngày dữ liệu ${day(status.dataDate)}${status.modelVersion ? ` (mô hình ${status.modelVersion})` : ''}: `
      + `T+2 đến ${due(2)}, T+5 đến ${due(5)}. Mỗi mã có dải giá và mức biến động riêng; hỏi "Dự báo FPT" để xem một mã.${note}`;
    return result('forecast_status', content, [{ type: 'forecast', label: `Dự báo ngày ${day(status.dataDate)}${status.modelVersion ? ` · mô hình ${status.modelVersion}` : ''}`, date: status.dataDate, path: '/board' }]);
  }

  async function news(symbol, result) {
    const range = defaultRange(new Date(now())); // the symbol page's default list range
    const list = await deps.market.nlpNews(symbol, range).catch(() => null);
    if (!list) return result('news', `Chưa truy xuất được tin tức của ${symbol} lúc này.`, [], { items: [{ intent: 'news', symbol, status: 'unavailable', reasonCode: 'error', requestedPeriod: range }] });
    const span = `từ ${day(range.from)} đến ${day(range.to)}`;
    const items = list.items.slice(0, NEWS_LIMIT);
    if (!items.length) return result('news', `${NO_DATA} Không có bài nào gắn với ${symbol} trong khoảng ngày đã kiểm (${span}).`, [], { items: [{ intent: 'news', symbol, status: 'missing', requestedPeriod: range }] });
    const date = (iso) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const links = items.map(newsLink);
    const content = `Tối đa ${NEWS_LIMIT} tin mỗi mã, ${span}; không phải toàn bộ tin.\n`
      + `${items.map((item, i) => `${i + 1}. ${item.title} (${item.source}, ${date(item.publishedAt)})`).join('\n')}`
      + (links.some(Boolean) ? '\nBấm nguồn bên dưới để đọc bài gốc.' : '');
    return result('news', content, items.map((item, i) => ({ type: 'news', label: `${item.source}: ${item.title}`, date: item.publishedAt.slice(0, 10), url: links[i], path: links[i] ? null : `/symbols/${symbol}` })),
      { items: [{ intent: 'news', symbol, status: 'served', requestedPeriod: range, sources: items.map((item) => `news:${item.id}`) }] });
  }

  async function marketSummary(result) {
    const summary = await deps.market.summary();
    if (!summary?.indices?.length) return result('market', `${NO_DATA} Chưa có dữ liệu chỉ số thị trường.`);
    const order = ['VNINDEX', 'HNX', 'VN30'];
    const indices = [...summary.indices].sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));
    const date = indices[0].date;
    const lines = indices.map((item) => `${item.label} ${dec.format(item.value)} điểm (${item.changePoints >= 0 ? '+' : '−'}${dec.format(Math.abs(item.changePoints))} điểm, ${pct(item.changePercent)})`);
    const b = summary.breadth;
    const breadth = b?.scope === 'tracked' ? ` Trong ${b.total} mã đang theo dõi: ${b.advances} mã tăng, ${b.nochanges} mã đứng giá, ${b.declines} mã giảm.` : '';
    const source = indices[0].source === 'ssi' ? ' Nguồn SSI, dữ liệu cuối ngày.' : ' (dữ liệu mẫu).';
    return result('market', `${await todayNote(date)}Thị trường phiên ${day(date)}: ${lines.join('; ')}.${breadth}${source}`,
      [{ type: 'market', label: `Chỉ số thị trường phiên ${day(date)}`, date, path: '/overview' }, { type: 'board', label: 'Bảng giá cuối ngày', date: b?.date, path: '/board' }]);
  }

  async function portfolio(user, result) {
    if (!hasCapability(user.role, 'portfolio.manage.self') || !deps.portfolios) return result('portfolio', `${NO_DATA} Vai trò của bạn không có Portfolio.`);
    const snap = await deps.portfolios.snapshot(user.id);
    if (!snap.positions.length) return result('portfolio', 'Danh mục của bạn hiện chưa có vị thế nào đang nắm giữ. Bạn có thể nhập giao dịch ở trang Portfolio.', [{ type: 'portfolio', label: 'Portfolio của bạn', path: '/portfolio' }]);
    const s = snap.summary;
    const top = [...snap.positions].sort((a, b) => b.weight_pct - a.weight_pct).slice(0, 5)
      .map((item) => `${item.symbol} ${vnd.format(item.quantity)} cp, giá vốn ${vnd.format(item.average_cost)}, giá hiện tại ${item.market_price == null ? '—' : vnd.format(item.market_price)}, lãi/lỗ tạm tính ${item.unrealized_pnl == null ? '—' : `${item.unrealized_pnl >= 0 ? '+' : '−'}${vnd.format(Math.abs(item.unrealized_pnl))} đ`}, tỷ trọng ${dec.format(item.weight_pct)}%`);
    const content = `Danh mục của bạn có ${snap.positions.length} mã đang nắm giữ. Giá trị thị trường ${s.market_value == null ? '—' : `${vnd.format(s.market_value)} đ`}, giá vốn ${vnd.format(s.cost_basis)} đ, `
      + `lãi/lỗ tạm tính ${s.unrealized_pnl == null ? '—' : `${s.unrealized_pnl >= 0 ? '+' : '−'}${vnd.format(Math.abs(s.unrealized_pnl))} đ`}, lãi/lỗ đã thực hiện ${s.realized_pnl >= 0 ? '+' : '−'}${vnd.format(Math.abs(s.realized_pnl))} đ.\n`
      + top.map((line) => `• ${line}`).join('\n');
    return result('portfolio', content, [{ type: 'portfolio', label: 'Portfolio của bạn (giá đóng cửa gần nhất)', path: '/portfolio' }]);
  }

  async function planList(user, result) {
    if (!hasCapability(user.role, 'plans.manage.self') || !deps.plans) return result('plans', `${NO_DATA} Vai trò của bạn không có Trade Plan.`);
    const { items } = await deps.plans.list(user.id);
    if (!items.length) return result('plans', 'Bạn chưa có Trade Plan nào. Bạn có thể tự lập kế hoạch ở trang Trade Plan.', [{ type: 'plans', label: 'Trade Plan của bạn', path: '/plans' }]);
    const labels = PLAN_STATUS;
    const counts = Object.entries(items.reduce((acc, item) => ({ ...acc, [item.status]: (acc[item.status] ?? 0) + 1 }), {})).map(([key, count]) => `${count} ${labels[key] ?? key}`);
    const open = items.filter((item) => ['draft', 'planned', 'active'].includes(item.status)).slice(0, 5).map((item) => {
      const entry = item.entry_price_max ?? item.entry_price;
      const rr = entry > item.stop_price ? (item.target_price - entry) / (entry - item.stop_price) : null;
      return `${item.symbol} (${labels[item.status]}): vào ${vnd.format(item.entry_price)}${item.entry_price_max ? `–${vnd.format(item.entry_price_max)}` : ''}, cắt lỗ ${vnd.format(item.stop_price)}, kỳ vọng ${vnd.format(item.target_price)}${rr == null ? '' : `, R:R ${dec.format(rr)}`}`;
    });
    const content = `Bạn có ${items.length} Trade Plan (${counts.join(', ')}).${open.length ? `\nKế hoạch chưa đóng:\n${open.map((line) => `• ${line}`).join('\n')}` : ''}\nTrade Plan do bạn tự lập và tự chịu trách nhiệm.`;
    return result('plans', content, [{ type: 'plans', label: 'Trade Plan của bạn', path: '/plans' }]);
  }

  // The user's own R:R and stop loss, plan by plan, with what the numbers mean. Same calculation as the Trade Plan page:
  // calculateRiskReward on the worst edge of the entry zone (the high edge for a long plan).
  async function myPlanTerms(user, symbols, norm, result) {
    if (!hasCapability(user.role, 'plans.manage.self') || !deps.plans) return result('plans', `${NO_DATA} Vai trò của bạn không có Trade Plan.`);
    const link = [{ type: 'plans', label: 'Trade Plan của bạn', path: '/plans' }];
    const { items } = await deps.plans.list(user.id);
    const open = items.filter((p) => ['draft', 'planned', 'active'].includes(p.status) && (!symbols.length || symbols.includes(p.symbol)));
    if (!open.length) {
      return result('plans', `Bạn chưa có Trade Plan nào chưa đóng${symbols.length ? ` cho ${symbols.join(', ')}` : ''}, nên chưa có R:R hay mức cắt lỗ để giải thích. Bạn có thể tự lập kế hoạch ở trang Trade Plan.`, link);
    }
    const lines = open.slice(0, 5).map((p) => {
      const side = p.side ?? 'long';
      const entry = Number(side === 'long' ? p.entry_price_max ?? p.entry_price : p.entry_price);
      let calc = null;
      try { calc = calculateRiskReward({ side, entry_price: entry, stop_price: Number(p.stop_price), target_price: Number(p.target_price) }); } catch { /* prices on the wrong side */ }
      const head = `${p.symbol} (${PLAN_STATUS[p.status] ?? p.status}): giá vào ${vnd.format(entry)}${p.entry_price_max ? ' (mép bất lợi của vùng vào)' : ''}, cắt lỗ ${vnd.format(p.stop_price)}, giá kỳ vọng ${vnd.format(p.target_price)}.`;
      if (!calc) return `${head} Giá cắt lỗ hoặc giá kỳ vọng chưa nằm đúng phía so với giá vào, nên chưa tính được R:R.`;
      const loss = p.quantity ? ` Với ${vnd.format(p.quantity)} cp, nếu giá chạm cắt lỗ thì khoản lỗ khoảng ${vnd.format(calc.risk_per_share * p.quantity)} đ, chưa tính phí và thuế.` : '';
      return `${head} Rủi ro ${vnd.format(calc.risk_per_share)} đ/cp (${dec.format(calc.risk_pct_distance)}% so với giá vào), lợi nhuận kỳ vọng ${vnd.format(calc.reward_per_share)} đ/cp, `
        + `R:R = ${vnd.format(calc.reward_per_share)} / ${vnd.format(calc.risk_per_share)} = ${dec.format(calc.rr_ratio)}: mỗi 1 đồng rủi ro đổi lấy ${dec.format(calc.rr_ratio)} đồng lợi nhuận kỳ vọng nếu giá chạm mức kỳ vọng.${loss}`;
    });
    const more = open.length > lines.length ? `\n…và ${open.length - lines.length} kế hoạch khác ở trang Trade Plan.` : '';
    const aboutStop = /\b(cat lo|stop ?loss)\b/.test(norm) && !/(^|[^a-z0-9])(r:r|r\/r|rr|risk|ty le)([^a-z0-9]|$)/.test(norm);
    const lead = aboutStop
      ? 'Giá cắt lỗ là mức giá bạn tự đặt để giới hạn khoản lỗ tối đa; khoảng cách từ giá vào tới giá cắt lỗ là rủi ro của mỗi cổ phiếu, dùng để tính R:R (= lợi nhuận kỳ vọng / rủi ro) và khối lượng.'
      : 'R:R trong Trade Plan của bạn = lợi nhuận kỳ vọng / rủi ro, với rủi ro là khoảng cách từ giá vào tới giá cắt lỗ.';
    return result('plans', `${lead}\n${lines.map((line) => `• ${line}`).join('\n')}${more}\n`
      + 'R:R chỉ so hai khoảng cách bạn tự đặt; nó không cho biết khả năng giá chạm mức kỳ vọng hay mức cắt lỗ. Trade Plan do bạn tự lập và tự chịu trách nhiệm.', link);
  }

  function howToPlan(result) {
    let served = null;
    try { served = knowledge().entry('trade-plan-steps'); } catch { return null; }
    if (!served) return null;
    const rendered = renderEvidence([definitionPart(served)]);
    return result('knowledge', rendered.content, rendered.citations, { items: rendered.items });
  }

  // Where the user's own levels sit against the T+2/T+5 bands: the statements of the Trade Plan page (planStatements),
  // which describe and never suggest a level (BR-M16-04). Latest close as reference (the chat has no live quote).
  async function checkMyPlans(user, symbols, result) {
    if (!hasCapability(user.role, 'plans.manage.self') || !deps.plans) return result('plans', `${NO_DATA} Vai trò của bạn không có Trade Plan.`);
    const link = [{ type: 'plans', label: 'Trade Plan của bạn', path: '/plans' }];
    const { items } = await deps.plans.list(user.id);
    const open = items.filter((p) => ['draft', 'planned', 'active'].includes(p.status) && (!symbols.length || symbols.includes(p.symbol)));
    if (!open.length) return result('plans', `Bạn chưa có Trade Plan nào chưa đóng${symbols.length ? ` cho ${symbols.join(', ')}` : ''} để kiểm tra. Bạn có thể tự lập kế hoạch ở trang Trade Plan.`, link);
    const calendarRead = await withBudget(deps.market.calendar(), adapterTimeoutMs);
    const blocks = [];
    for (const plan of open.slice(0, 3)) {
      const head = `${plan.symbol} (${PLAN_STATUS[plan.status] ?? plan.status}): cắt lỗ ${vnd.format(plan.stop_price)}, giá kỳ vọng ${vnd.format(plan.target_price)}.`;
      blocks.push(`${head}\n${await bandLines(plan, calendarRead)}`);
    }
    const more = open.length > blocks.length ? `\n…và ${open.length - blocks.length} kế hoạch khác ở trang Trade Plan.` : '';
    return result('plans', `Vị trí các mức trong kế hoạch của bạn so với dải dự báo T+2/T+5 (tính theo giá đóng cửa gần nhất):\n\n${blocks.join('\n\n')}${more}\n\n`
      + 'Đây chỉ là mô tả vị trí các mức bạn tự đặt, không phải gợi ý đổi mức hay khuyến nghị giao dịch. Trade Plan do bạn tự lập và tự chịu trách nhiệm.', link);
  }

  // Where a plan's stop and target sit against the T+2/T+5 bands, one bullet per statement (shared by "kiểm tra kế hoạch
  // của tôi" and the chat calculator).
  async function bandLines(plan, calendarRead) {
    const read = calendarRead.ok ? await withBudget(deps.market.symbol(plan.symbol), adapterTimeoutMs) : calendarRead;
    if (!read.ok || !read.value) return `Chưa đọc được dải dự báo và lịch giao dịch của ${plan.symbol} lúc này.`;
    let statements = [];
    try {
      statements = planContext({ item: read.value, calendar: calendarRead.value, now: now(), plan: { side: plan.side ?? 'long', entry_price: Number(plan.entry_price),
        entry_price_max: plan.entry_price_max == null ? null : Number(plan.entry_price_max), stop_price: Number(plan.stop_price),
        target_price: plan.target_price == null ? null : Number(plan.target_price), expires_on: plan.expires_on ?? null } }).statements;
    } catch { /* incomplete symbol data: say so below */ }
    return statements.length ? statements.map((s) => `• ${s.text}`).join('\n') : `Chưa có dải dự báo hay dữ liệu lịch để mô tả các mức của ${plan.symbol}.`;
  }

  // calculate_plan (spec 2026-12-10-chat-plan-calculator-design §4–5): every number must be one the user typed; the code
  // sums; a draft card only when every leg the form needs is there. toolStatus is what the model reads.
  async function planCalc(args, userTexts, board, result) {
    const item = (status, reasonCode = null) => ({ items: [{ intent: 'plan_calc', status, reasonCode }] });
    const typed = typedNumbers(userTexts);
    const given = [args.capital_vnd, args.risk_pct, ...args.legs.flatMap((leg) => [leg.entry_price, leg.stop_price, leg.stop_pct, leg.target_price, leg.target_pct, leg.capital_vnd])]
      .filter((value) => value !== undefined);
    const strange = given.filter((value) => !isTyped(value, typed));
    if (strange.length) {
      return { ...result('plan_calc', `Mình chưa thấy các số ${strange.join(', ')} trong câu bạn gõ. Bạn cho mình đúng con số bạn muốn dùng nhé?`, [], item('clarify', 'not_typed')), toolStatus: 'invalid' };
    }
    const exchange = (symbol) => board.items.find((row) => row.symbol === symbol)?.exchange ?? 'HOSE';
    const plan = calculatePlan({ ...args, legs: args.legs.map((leg) => ({ ...leg, exchange: exchange(leg.symbol) })) });
    if (plan.status === 'missing') {
      const label = (code) => PLAN_MISSING[code] ?? (code.startsWith('entry_price:') ? `giá vào ${code.slice(12)}` : `giá (hoặc %) cắt lỗ ${code.slice(5)}`);
      return { ...result('plan_calc', `Để tính, mình cần thêm: ${plan.missing.map(label).join('; ')}. Bạn cho mình biết nhé? Mình không tự chọn các con số này thay bạn.`, [], item('missing', 'missing')), toolStatus: 'missing' };
    }
    if (plan.status === 'invalid') return { ...result('plan_calc', `${plan.message} Bạn kiểm tra lại giúp mình nhé?`, [], item('clarify', 'invalid')), toolStatus: 'invalid' };
    const calendarRead = await withBudget(deps.market.calendar(), adapterTimeoutMs);
    const bands = [];
    for (const leg of plan.legs) bands.push(`${leg.symbol} so với dải dự báo:\n${await bandLines({ ...leg, side: 'long' }, calendarRead)}`);
    const drafts = planDrafts(plan, args);
    const citations = drafts.length ? [{ type: 'plan_draft', label: 'Lưu Trade Plan nháp', path: '/plans', plans: drafts }] : [];
    return { ...result('plan_calc', [renderPlan(plan, args.capital_vnd, args.risk_pct), ...bands].join('\n\n'), citations, item('served')), toolStatus: 'served' };
  }

  // The user's own average cost per holding, with what it means against the latest close.
  async function myAverageCost(user, symbols, result) {
    if (!hasCapability(user.role, 'portfolio.manage.self') || !deps.portfolios) return result('portfolio', `${NO_DATA} Vai trò của bạn không có Portfolio.`);
    const link = [{ type: 'portfolio', label: 'Portfolio của bạn (giá đóng cửa gần nhất)', path: '/portfolio' }];
    const { positions } = await deps.portfolios.snapshot(user.id);
    const held = positions.filter((p) => !symbols.length || symbols.includes(p.symbol));
    if (!held.length) return result('portfolio', `Danh mục của bạn chưa có ${symbols.length ? `vị thế ${symbols.join(', ')}` : 'vị thế nào'} đang nắm giữ, nên chưa có giá vốn để giải thích.`, link);
    const lines = held.slice(0, 5).map((p) => {
      const diff = p.market_price == null ? null : p.market_price - p.average_cost;
      return `${p.symbol}: ${vnd.format(p.quantity)} cp, giá vốn bình quân ${vnd.format(p.average_cost)} đ`
        + (diff == null ? '.' : `, giá đóng cửa gần nhất ${vnd.format(p.market_price)} đ, chênh ${diff >= 0 ? '+' : '−'}${vnd.format(Math.abs(diff))} đ/cp (${pct(diff / p.average_cost * 100)}): đang ${diff > 0 ? 'lãi' : diff < 0 ? 'lỗ' : 'hòa vốn'} tạm tính.`);
    });
    const more = held.length > lines.length ? `\n…và ${held.length - lines.length} mã khác ở trang Portfolio.` : '';
    return result('portfolio', `Giá vốn bình quân = tổng tiền mua (kèm phí) / số cổ phiếu đang nắm. Giá thị trường cao hơn giá vốn là đang lãi tạm tính, thấp hơn là đang lỗ tạm tính.\n${lines.map((line) => `• ${line}`).join('\n')}${more}`, link);
  }

  async function journalSummary(user, result) {
    if (!hasCapability(user.role, 'journal.read.self') || !deps.journal) return result('journal', `${NO_DATA} Vai trò của bạn không có Journal.`);
    const { items } = await deps.journal.list(user.id, { limit: 5 });
    if (!items.length) return result('journal', 'Nhật ký của bạn chưa có bản ghi nào. Bản ghi được tạo khi bạn đóng một Trade Plan.', [{ type: 'journal', label: 'Journal của bạn', path: '/journal' }]);
    let stats = '';
    if (hasCapability(user.role, 'journal.stats.read.self')) {
      const s = await deps.journal.stats(user.id);
      stats = ` Tổng ${s.entries} bản ghi, ${s.closed_plans} kế hoạch đã đóng: ${s.wins} có lãi, ${s.losses} lỗ, ${s.breakeven} hòa vốn; lãi/lỗ đã thực hiện ${Number(s.realized_pnl) >= 0 ? '+' : '−'}${vnd.format(Math.abs(Number(s.realized_pnl)))} đ.`;
    }
    const recent = items.slice(0, 3).map((item) => `${item.symbol ?? '—'} · ${item.title}${item.realized_pnl == null ? '' : ` (${item.realized_pnl >= 0 ? '+' : '−'}${vnd.format(Math.abs(item.realized_pnl))} đ)`}`);
    return result('journal', `Nhật ký của bạn.${stats}\nGần nhất:\n${recent.map((line) => `• ${line}`).join('\n')}`, [{ type: 'journal', label: 'Journal của bạn', path: '/journal' }]);
  }

  async function watchlistList(user, result) {
    if (!hasCapability(user.role, 'watchlist.manage.self') || !deps.watchlist) return result('watchlist', `${NO_DATA} Vai trò của bạn không có Watchlist.`);
    const { items } = await deps.watchlist.list(user.id);
    if (!items.length) return result('watchlist', 'Watchlist của bạn đang trống.', [{ type: 'watchlist', label: 'Watchlist của bạn', path: '/watchlist' }]);
    return result('watchlist', `Watchlist của bạn có ${items.length} mã: ${items.map((item) => `${item.symbol}${item.close == null ? '' : ` ${vnd.format(item.close)}`}`).join(', ')}.`, [{ type: 'watchlist', label: 'Watchlist của bạn (giá đóng cửa gần nhất)', path: '/watchlist' }]);
  }

  return { answer };
}

// FR-M12-04: an answer containing buy/sell wording or a price target is replaced by the refusal.
// Every answer carries items (spec 2026-11-30 §2): handlers that know their parts set them, the rest get one item.
const itemsOf = (reply) => (reply.filterResult === 'output_blocked' ? [{ intent: reply.intent, status: 'refused', reasonCode: 'output_blocked' }]
  : reply.items?.length ? reply.items
    : [{ intent: reply.intent, status: reply.status === 'blocked' ? 'refused' : reply.intent === 'clarify' ? 'clarify' : reply.content.startsWith(NO_DATA) ? 'missing' : 'served' }]);
function withItems(reply) {
  const items = itemsOf(reply).map((item, i) => ({ itemId: `i${i + 1}`, intent: item.intent, symbol: item.symbol ?? null, horizon: item.horizon ?? null,
    requestedPeriod: item.requestedPeriod ?? null, status: item.status, reasonCode: item.reasonCode ?? null, freshness: item.freshness ?? null, sources: item.sources ?? [] }));
  return { ...reply, items, overallStatus: overallStatus(items) };
}
export function overallStatus(items) {
  const served = items.filter((item) => item.status === 'served').length;
  return served === items.length ? 'complete' : served ? 'partial' : 'none';
}

export function filterOutput(outcome) {
  if (outcome.status === 'blocked') return outcome;
  if (violatesPolicy(outcome.content)) {
    return { ...outcome, content: REFUSAL, citations: [], status: 'blocked', filterResult: 'output_blocked' };
  }
  return outcome;
}
