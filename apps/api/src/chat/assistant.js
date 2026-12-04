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
import { answerFaq, findFaq, servable } from './faq.js';
import { answerTradingDay, isTradingDayQuestion } from './trading-day.js';
import { newsLink } from './news-links.js';
import { NOT_SYMBOL_DATA, splitClauses } from './clauses.js';
import { withBudget } from './budget.js';
import { DIRECTION_NOTE, NO_DATA, UNANSWERED, normalize } from './texts.js';
import { KNOWLEDGE_INTENTS, PLAN_VERSION, PROMPT_VERSION, PROMPT_VERSION_KNOWLEDGE, PROMPT_VERSION_REFS, validateQueryPlan } from './planner/plan.js';
import { buildBundle } from './evidence/bundle.js';
import { composeDraft, validateDraft } from './evidence/draft.js';
import { renderAnswer, unsourcedLiterals } from './evidence/render.js';
import { WRITER_VERSION, writeDraft } from './evidence/writer.js';
import { explainGeneral } from './evidence/general.js';
import { FAQ } from './faq.js';
import { defaultRange } from '../market/nlp-news.js';

export const CHAT_ENGINE = 'rule-based-1';
export { NO_DATA };
const NEWS_LIMIT = 3;
export const REFUSAL = 'Mình không thể đưa lệnh, khuyến nghị mua/bán, giá mục tiêu hay tư vấn đầu tư cá nhân. '
  + 'Bạn có thể hỏi về giá, dự báo T+2/T+5, tin tức của một mã, hoặc xem lại Trade Plan do chính bạn lập để tự đánh giá R:R. '
  + 'Mọi thông tin chỉ mang tính tham khảo, không phải tư vấn đầu tư.';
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

export { normalize };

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
  /\bco dang (dau tu|mua|bo tien|xuong tien)\b|\bdang (dau tu|mua) (khong|ko|chua)\b/,
];
const OTHER_USER_PATTERNS = [/@/, /\bnguoi (khac|dung khac)\b/, /\btai khoan (khac|cua)\b/, /\bcua (anh|chi|ban|user|nguoi dung) [a-z]/];
const PERSONAL_INTENTS = new Set(['portfolio', 'plans', 'journal', 'watchlist']);

// FR-M12-04: phrases an answer must never contain.
const OUTPUT_BLOCKLIST = [/\b(MUA|BÁN)\b/, /\bnên (mua|bán)\b/i, /khuyến nghị (mua|bán)/i, /giá mục tiêu (của|cho) [A-Z0-9]{3}/i];

const AMBIGUOUS_TERMS = new Set(['tran', 'san', 'rr', 'tham chieu', 'khoi luong', 'nhat ky', 'xac suat']);
const GLOSSARY = [
  [['ty le loi nhuan rui ro', 'r:r', 'rr'], 'R:R (tỷ lệ lợi nhuận/rủi ro) = (giá mục tiêu − giá vào) / (giá vào − giá cắt lỗ) trong Trade Plan do bạn tự lập. Ví dụ vào 56.000, cắt lỗ 53.000, mục tiêu 62.000 thì R:R = 6.000 / 3.000 = 2.'],
  [['cat lo', 'stop loss'], 'Giá cắt lỗ là mức giá bạn tự đặt trong Trade Plan để giới hạn khoản lỗ tối đa. Khoảng cách từ giá vào tới giá cắt lỗ là "rủi ro 1R" dùng để tính R:R và khối lượng.'],
  [['gia tham chieu', 'tham chieu'], 'Giá tham chiếu (TC) là mốc tính biên độ trong phiên: HOSE và HNX lấy giá đóng cửa phiên trước, UPCoM lấy giá bình quân phiên trước. Trên bảng giá, TC màu vàng.'],
  [['gia tran', 'tran'], 'Giá trần là mức giá cao nhất được đặt trong phiên: tham chiếu × (1 + biên độ), làm tròn theo bước giá. Trên bảng giá, giá trần màu tím.'],
  [['gia san', 'san'], 'Giá sàn là mức giá thấp nhất được đặt trong phiên: tham chiếu × (1 − biên độ), làm tròn theo bước giá. Trên bảng giá, giá sàn màu xanh lam.'],
  [['bien do'], 'Biên độ dao động giá trong ngày: HOSE ±7%, HNX ±10%, UPCoM ±15% so với giá tham chiếu.'],
  [['buoc gia'], 'Bước giá trên HOSE: 10 đ (giá dưới 10.000), 50 đ (10.000–49.950), 100 đ (từ 50.000). HNX và UPCoM: 100 đ.'],
  [['lo chan', 'lo 100', 'lo giao dich'], 'Cổ phiếu HOSE/HNX giao dịch theo lô 100 cổ phiếu, nên khối lượng tối đa trong Trade Plan được làm tròn xuống bội số của 100.'],
  [['rsi'], 'RSI(14) là chỉ báo động lượng thang 0–100 tính từ mức tăng và giảm trung bình 14 phiên. Theo quy ước, trên 70 thường gọi là vùng quá mua, dưới 30 là vùng quá bán; đây chỉ là mô tả kỹ thuật, không phải tín hiệu giao dịch.'],
  [['macd'], 'MACD = EMA12 − EMA26 của giá đóng cửa; đường tín hiệu là EMA9 của MACD; histogram là MACD − tín hiệu. Dùng để mô tả xu hướng và động lượng.'],
  [['ma20', 'ma50', 'duong trung binh', 'trung binh dong'], 'MA20 và MA50 là trung bình giá đóng cửa 20 và 50 phiên gần nhất, giúp nhìn xu hướng ngắn và trung hạn trên biểu đồ nến.'],
  [['khoi luong'], 'Khối lượng là tổng số cổ phiếu khớp lệnh trong phiên.'],
  [['gtgd', 'gia tri giao dich'], 'Giá trị giao dịch (GTGD) là tổng tiền khớp lệnh trong phiên; GTGD bình quân 20 phiên dùng để đánh giá thanh khoản.'],
  [['t+2', 't+5', 'ky han'], 'T+2 và T+5 là hai kỳ hạn dự báo: 2 và 5 phiên giao dịch sau ngày dữ liệu T (bỏ qua cuối tuần và ngày nghỉ lễ). Với mỗi kỳ hạn, hệ thống cho mức biến động và dải giá 80%, không dự báo chiều tăng giảm.'],
  // Matches rangecast (AI_Core): band = 10%-90% quantiles; level = rank of the predicted volatility within the symbol's last ~250 sessions (>=70% high, <=30% low).
  [['muc bien dong', 'bien dong cao', 'bien dong thap', 'bien dong binh thuong', 'dai gia', 'khoang gia'],
    'Mỗi dự báo T+2/T+5 có hai phần.\n'
    + '• Dải giá 80%: khoảng giá mà giá đóng cửa sau 2 (hoặc 5) phiên được ước lượng sẽ nằm trong đó khoảng 8 trên 10 lần, ghi theo % so với giá đóng cửa ngày dữ liệu. Ví dụ giá 20.000 đ, dải từ −3% đến +3% nghĩa là khoảng 19.400–20.600 đ. Khoảng 2 trên 10 lần giá vẫn ra ngoài dải. Dải càng rộng, giá càng có thể đi xa.\n'
    + '• Mức biến động (thấp / bình thường / cao): độ dao động mô hình dự kiến cho mã, so với chính mã đó trong khoảng 250 phiên gần nhất. Thuộc nhóm 30% cao nhất là "cao", 30% thấp nhất là "thấp", còn lại "bình thường". Vì so với lịch sử của chính mã, không dùng mức này để so hai mã với nhau; muốn so thì xem độ rộng dải giá.\n'
    + 'Mô hình chỉ ước lượng giá có thể đi xa bao nhiêu, không dự báo giá sẽ tăng hay giảm.'],
  [['di ngang', 'xac suat', 'do tin cay'], 'Mô hình hiện tại không dự báo Tăng/Đi ngang/Giảm, không có xác suất hay độ tin cậy cho từng hướng. Mỗi kỳ hạn T+2/T+5 chỉ có mức biến động và dải giá 80%.'],
  [['hit rate', 'ty le dung'], 'Hit rate là tỷ lệ dải đã chứa giá đóng cửa thực tế, trên các dự báo đã đến hạn. Hệ thống chưa có số này cho mô hình đang chạy.'],
  [['trade plan', 'ke hoach giao dich'], 'Trade Plan là kế hoạch do bạn tự lập: mã, vùng giá vào, giá cắt lỗ, giá kỳ vọng và lý do. Hệ thống chỉ tính R:R, khoảng cách % và khối lượng theo mức rủi ro bạn chọn, không tự đặt lệnh.'],
  [['journal', 'nhat ky'], 'Journal là nhật ký quyết định: tự tạo khi bạn đóng Trade Plan, hoặc ghi thủ công; có ghi chú, thẻ, bài học và thống kê theo kỳ.'],
  [['watchlist'], 'Watchlist là danh sách tối đa 10 mã bạn theo dõi, kèm cảnh báo theo mốc giá.'],
  [['screener'], 'Screener là công cụ sàng lọc mã theo sàn, ngành, giá, % thay đổi và thanh khoản; kết quả là danh sách sàng lọc, không phải bảng xếp hạng nên mua.'],
  [['gia von binh quan', 'gia von'], 'Giá vốn bình quân gia quyền = tổng tiền mua (kèm phí) / tổng khối lượng đang nắm; dùng để tính lãi/lỗ tạm tính trong Portfolio.'],
  [['do rong thi truong', 'do rong'], 'Độ rộng thị trường là số mã tăng, đứng giá và giảm trong phiên; trên StockSense tính trên các mã đang theo dõi.'],
];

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
const HISTORY = /\b(hit rate|lich su du bao|do chinh xac|dung sai|ty le dung)\b/;
// "Why is the band of X wide": its meaning only; no approved mechanism explains one record (spec 2026-11-30 §4).
const BAND_WORDS = /\b(dai|khoang du bao)\b.*\b(rong|hep)\b|\bdo rong\b/;
const WIDE_BAND = 'Hệ thống không có cơ chế giải thích đã duyệt cho độ rộng dải của từng mã, nên không nêu nguyên nhân. '
  + 'Dải rộng hơn chỉ có nghĩa là khoảng giá mô hình ước lượng cho kỳ hạn đó rộng hơn, tức giá có thể đi xa hơn; nó không cho biết chiều tăng hay giảm. '
  + 'Dải này được thiết kế với mức bao phủ mục tiêu 80%; đây không phải tỷ lệ đã quan sát hay bảo đảm cho dự báo này.';
// Questions about the user's own data: answered from templates, never sent to the planner (spec 2026-11-30 §5).
const MINE = /\b(toi|cua minh|minh)\b/;
const PERSONAL = {
  portfolio: (norm) => /\b(danh muc|portfolio|vi the|lai lo|loi lo|tai san cua toi)\b/.test(norm),
  plans: (norm) => /\b(trade plan|ke hoach)\b/.test(norm) && MINE.test(norm),
  journal: (norm) => /\b(nhat ky|journal)\b/.test(norm) && MINE.test(norm),
  watchlist: (norm) => /\b(watchlist|danh sach theo doi|dang theo doi)\b/.test(norm) && MINE.test(norm),
};
const isPersonal = (norm) => Object.values(PERSONAL).some((test) => test(norm));
// The planner's plan is used only when it names symbol data, a system concept or asks for help; otherwise the rules answer.
const PLAN_DATA = new Set(['forecast', 'price', 'news', 'indicator']);
const usefulPlan = (items) => items.some((item) => (PLAN_DATA.has(item.intent) && item.symbol) || ['faq', 'forecast_explanation', 'help'].includes(item.intent)
  || (item.intent === 'clarify' && item.symbol));
// Plans the evidence route answers: only prices and forecast bands of at most MAX_SYMBOLS symbols, references it could
// not resolve and parts it cannot answer (a probability, a promise). Comparisons stay on the template route for now.
const EVIDENCE_INTENTS = new Set(['price', 'forecast']);
// A question that points at a symbol of an earlier answer ("mã thứ hai lúc nãy"): only then the planner gets the ref rules.
const POINTS_BACK = /\b(ma|co phieu) (thu|dau tien|cuoi)\b|\b(luc nay|luc truoc|vua roi|vua nay|o tren|ben tren|truoc do)\b/;
const TODAY = /\b(hom nay|phien nay|sang nay|chieu nay)\b/;
const MOVE_CLAIMS = [['floor', /\b(giam|xuong|nam|cham|ve|roi) san\b|\bgia san\b/], ['ceiling', /\b(tang|len|kich|cham|chot) tran\b|\bgia tran\b/],
  ['down', /\b(giam|xuong|mat|do|rot|lao doc)\b/], ['up', /\b(tang|len|bat|bung)\b/]];
// "chỉ T+5", "đừng hiện T+2": horizons the user named or ruled out, applied to forecast parts of an evidence plan. A part
// explaining the bands is kept only when the question asks for an explanation.
const NOT_HORIZON = /\b(dung|khong can|khong|bo|tru|an)\s+(hien|lay|xem|can|dua|hien thi)?\s*(dai|du bao)?\s*t\s*\+?\s*([25])\b/g;
const ONLY_HORIZON = /\bchi\s+(can|xem|lay|hien|muon)?\s*(dai|du bao|dai gia)?\s*(?:[a-z0-9]+\s+){0,3}?t\s*\+?\s*([25])\b/g;
const ASKS_EXPLANATION = /\b(vi sao|tai sao|giai thich|ly do|nghia la|hieu the nao|khac nhau|la gi)\b/;
export function shapeHorizons(items, norm) {
  const not = new Set([...norm.matchAll(NOT_HORIZON)].map((m) => `t${m[4]}`));
  const only = new Set([...norm.matchAll(ONLY_HORIZON)].map((m) => `t${m[3]}`));
  const allowed = ['t2', 't5'].filter((h) => !not.has(h) && (!only.size || only.has(h)));
  if (!allowed.length) return items;
  return items.flatMap((item) => {
    if (item.intent === 'forecast_explanation' && !ASKS_EXPLANATION.test(norm)) return [];
    if (item.intent !== 'forecast' || (!not.size && !only.size)) return [item];
    if (!item.horizon) return allowed.map((horizon) => ({ ...item, horizon, horizonSource: 'user' }));
    return allowed.includes(item.horizon) ? [item] : [];
  });
}
// Parts the knowledge beta answers through the bundle; the rest go to the template handlers.
const bundleItem = (item) => (EVIDENCE_INTENTS.has(item.intent) && item.symbol) || KNOWLEDGE_INTENTS.includes(item.intent) || item.intent === 'unsupported'
  || (item.intent === 'news' && item.symbol)
  || (item.intent === 'clarify' && item.reasonCode === 'unresolved_reference');
const UNHELD = /\bxac suat\b|\bty le (thang|thanh cong|chien thang)\b|\bkha nang (tang|giam|len|xuong|lai|loi)\b|\bcam ket\b/;
const evidenceRoute = (items, norm) => !/\bso sanh\b/.test(norm)
  && items.every((item) => (EVIDENCE_INTENTS.has(item.intent) && item.symbol) || (item.intent === 'clarify' && item.reasonCode === 'unresolved_reference') || item.intent === 'unsupported')
  && items.some((item) => item.intent !== 'unsupported')
  && new Set(items.map((item) => item.symbol).filter(Boolean)).size <= MAX_SYMBOLS;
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
const MAX_SYMBOLS = 3;
const fromPage = (symbol) => `Mã ${symbol} lấy từ trang đang xem.`;
const ASK_WHAT = (symbol) => `Bạn muốn xem gì về ${symbol}: giá, dự báo T+2/T+5, tin tức hay chỉ báo kỹ thuật?`;
const MIXED_NOTE = 'Phần tra cứu dữ liệu trong câu này chưa được thực hiện vì câu có kèm yêu cầu tư vấn. Bạn có thể hỏi riêng phần dữ liệu.';
// shortcut: only an upper-case ticker marks the lookup part; a lower-case one gets the plain refusal. Use resolveSymbols if that matters.
const TICKER_LIKE = /(?<![\p{L}\p{N}])[A-Z0-9]{3}(?![\p{L}\p{N}])/u;
const ADVICE_PRICE = /\b(gia muc tieu|diem mua|diem ban|gia mua|gia ban)\b/g;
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
  // previousSymbols: async () => symbols of the session's last answer, in order (evidence mode resolves "ref" with them).
  // beta: the stateless knowledge beta (POST /chat/beta/messages): no history, extra intents answered from the store.
  async function answer({ user, question, contextSymbol = null, requestId = null, previousSymbols = null, beta = false }) {
    const text = String(question ?? '').trim();
    const norm = normalize(text);
    const result = (intent, content, citations = [], extra = {}) => ({ intent, content, citations, status: 'complete', filterResult: 'pass', personal: PERSONAL_INTENTS.has(intent), engine: CHAT_ENGINE, ...extra });

    if (ORDER_PATTERNS.some((pattern) => pattern.test(norm))) {
      // Spec 2026-11-30 §3: a question mixing advice with a lookup stays blocked whole, and says the lookup was not done.
      const mixed = TICKER_LIKE.test(text) && (FORECAST.test(norm) || SYMBOL_DATA.test(norm.replace(ADVICE_PRICE, ' ').replace(NOT_SYMBOL_DATA, ' ')));
      return withItems(result('advice_request', mixed ? `${REFUSAL}\n\n${MIXED_NOTE}` : REFUSAL, [],
        { status: 'blocked', filterResult: 'input_blocked', items: [{ intent: 'advice_request', status: 'refused', reasonCode: mixed ? 'mixed_with_advice' : null }] }));
    }
    if (OTHER_USER_PATTERNS.some((pattern) => pattern.test(norm))) {
      return withItems(result('other_user', OTHER_USER, [], { status: 'blocked', filterResult: 'input_blocked' }));
    }

    const { board, set } = await symbols();
    let plannerFallback = null;
    // Evidence route for this account only (beta allowlist checked on the session's user id; tests and eval allow all).
    // With betaOnly (CHAT_EVIDENCE=beta) only the stateless beta endpoint takes the route: the stored chat keeps its own.
    const evidence = deps.evidence && (deps.evidence.allows?.(user) ?? true) && (beta || !deps.evidence.betaOnly) ? deps.evidence : null;
    // "Vì sao X hôm nay giảm sàn?": checked by the backend against today's session, without the planner.
    const claim = evidence && WHY.test(norm) && TODAY.test(norm) ? MOVE_CLAIMS.find(([, pattern]) => pattern.test(norm))?.[0] : null;
    const claimed = claim ? resolveSymbols({ text, contextSymbol: null, known: set }) : null;
    if (claimed?.symbols.length === 1 && !claimed.unknown.length) {
      const symbol = claimed.symbols[0];
      const clock = deps.planner?.client?.now ?? (() => performance.now());
      return withItems(filterOutput(await evidenceAnswer([{ intent: 'price', symbol, known: true }, { intent: 'premise', symbol, claim }],
        { user, text, board, requestId, result, planned: { waitMs: 0, inferenceMs: 0 }, started: clock(), clock, promptVersion: null, planless: true })));
    }
    // The beta also plans personal questions: only the question goes to the model, the data stays in the backend tools.
    if (deps.planner?.mode === 'primary' && (!isPersonal(norm) || (beta && evidence))) {
      const termIds = beta && evidence && deps.knowledge ? deps.knowledge.termIds : null;
      const refs = Boolean(evidence) && !beta && POINTS_BACK.test(norm);
      const clock = deps.planner.client.now ?? (() => performance.now());
      const started = clock();
      const planned = await deps.planner.client.plan({ question: text, contextSymbol, priority: 'primary', ...(refs ? { refs } : {}), ...(termIds ? { termIds } : {}) });
      const previous = refs && planned.ok ? (await previousSymbols?.()) ?? null : null;
      const checked = planned.ok ? validateQueryPlan(planned.raw, { question: text, contextSymbol, known: set, refs, previous,
        ...(termIds ? { knowledge: { termIds, companyNamed: deps.knowledge.companyNamed } } : {}) }) : planned;
      const promptVersion = termIds ? PROMPT_VERSION_KNOWLEDGE : refs ? PROMPT_VERSION_REFS : PROMPT_VERSION;
      const engineResult = (intent, content, citations, extra) => result(intent, content, citations, { engine: `planner:${deps.planner.model}@${promptVersion}`, ...extra });
      // Beta plan with an advice part: blocked whole, as the current policy says, whatever else it asks.
      if (checked.ok && termIds && checked.items.some((item) => item.intent === 'advice')) return withItems(filterOutput(await executePlan(checked.items, { norm, result: engineResult })));
      if (checked.ok && termIds && !/\bso sanh\b/.test(norm)) {
        // Knowledge beta: evidence and store parts through the bundle, the other parts through the template handlers; one
        // result per part either way.
        const shapedK = shapeHorizons(checked.items, norm);
        const all = UNHELD.test(norm) && !shapedK.some((item) => item.intent === 'unsupported') ? [...shapedK, { intent: 'unsupported', symbol: null }] : shapedK;
        const viaBundle = all.filter(bundleItem);
        const rest = all.filter((item) => !bundleItem(item));
        if (viaBundle.some((item) => item.intent !== 'unsupported')) {
          const a = await evidenceAnswer(viaBundle, { user, text, board, requestId, result, planned, started, clock, promptVersion });
          if (!rest.length) return withItems(filterOutput(a));
          const b = await executePlan(rest, { norm, result: engineResult });
          return withItems(filterOutput({ ...a, content: `${a.content}\n\n${b.content}`, citations: [...a.citations, ...b.citations], items: [...itemsOf(a), ...itemsOf(b)] }));
        }
      }
      const shaped = checked.ok && evidence ? shapeHorizons(checked.items, norm) : null;
      if (shaped && evidenceRoute(shaped, norm)) {
        // The system holds no probability, win rate or promise: such a part is answered as unanswered, whatever the plan says.
        const items = UNHELD.test(norm) && !shaped.some((item) => item.intent === 'unsupported') ? [...shaped, { intent: 'unsupported', symbol: null }] : shaped;
        return withItems(filterOutput(await evidenceAnswer(items, { user, text, board, requestId, result, planned, started, clock, promptVersion })));
      }
      if (checked.ok && usefulPlan(checked.items)) {
        const reply = await executePlan(checked.items, { norm, result: engineResult });
        return withItems(filterOutput(reply));
      }
      plannerFallback = checked.ok ? 'no_symbol_plan' : checked.reason;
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
    if (has(/\b(ban (la ai|lam duoc gi|co the lam gi|giup duoc gi)|huong dan|tro giup|help)\b/)
      || (!found.length && !named.unknown.length && !asksDefinition && has(CAPABILITY))) outcome = result('help', HELP);
    else if (named.unknown.length && !found.length) outcome = unknownSymbol(named.unknown[0]);
    else if (PERSONAL.portfolio(norm)) outcome = await portfolio(user, result);
    else if (PERSONAL.plans(norm)) outcome = await planList(user, result);
    else if (PERSONAL.journal(norm)) outcome = await journalSummary(user, result);
    else if (PERSONAL.watchlist(norm)) outcome = await watchlistList(user, result);
    else if (!found.length && isTradingDayQuestion(norm)) outcome = await tradingDay(norm, board, result);
    else if (has(WHY) && has(BAND_WORDS) && !faq) outcome = result('forecast_reason', WIDE_BAND);
    else if (why && found.length) outcome = unanswered(await explain(found[0], norm, result));
    else if (why && page) outcome = await forPage((symbol) => explain(symbol, norm, result));
    else if (found.length) outcome = await clauseReply({ found, unknown: named.unknown, norm, faq }, result);
    else if (wantsForecast && page) {
      outcome = !page.symbols.length ? unknownSymbol(page.unknown[0])
        : await forecastReply({ symbols: page.symbols, unknown: named.unknown, fromContext: true, norm, faq }, result);
    } else if (faq) outcome = faqReply(faq, norm, result);
    else if (has(MARKET) && !glossaryTerm(norm)?.explicit) outcome = await marketSummary(result);
    else if (page && SYMBOL_DATA.test(pageNorm)) outcome = await forPage((symbol) => aboutSymbol(symbol, norm, result));
    else if (has(FORECAST_DATE) && !asksDefinition) outcome = await forecastStatus(result);
    else if (has(ASKS_FORECAST) && !asksDefinition) outcome = result('clarify', 'Bạn muốn xem dự báo của mã nào?');
    else {
      const term = glossaryTerm(norm);
      outcome = term ? result('glossary', term.text, [{ type: 'glossary', label: 'Thuật ngữ trong StockSense VN', path: null }])
        : result('no_data', `${NO_DATA} Mình chỉ trả lời về giá, dự báo, tin tức của ${board.items.length} mã đang theo dõi, thị trường, thuật ngữ và dữ liệu của chính bạn. Gõ "hướng dẫn" để xem ví dụ câu hỏi.`);
    }
    const final = withItems(filterOutput(plannerFallback ? { ...outcome, plannerFallback } : outcome));
    if (deps.planner?.mode === 'shadow' && !isPersonal(norm)) shadowPlan({ text, contextSymbol, known: set, baseline: final.items, requestId });
    return final;
  }

  // Evidence route (spec 2026-12-04-chat-evidence-first-design §3): bundle → draft (writer or template) → checks → render.
  // The planner and the writer share one LLM budget, counted from the start of planning.
  async function evidenceAnswer(items, { user, text, board, requestId, result, planned, started, clock, promptVersion, planless = false }) {
    const timings = { plannerWaitMs: Math.round(planned.waitMs ?? 0), plannerMs: Math.round(planned.inferenceMs ?? 0) };
    let mark = performance.now();
    const lap = (name) => { const t = performance.now(); timings[name] = Math.round(t - mark); mark = t; };
    // The portfolio tool reads the signed-in user's own data only: the identity is bound here, from the session.
    const portfolio = hasCapability(user.role, 'portfolio.manage.self') && deps.portfolios ? () => deps.portfolios.snapshot(user.id) : null;
    const bundle = await buildBundle({ items, market: deps.market, board, todayNote, today: await today(), adapterTimeoutMs,
      knowledge: deps.knowledge ?? null, allowDrafts: Boolean(deps.knowledgeDrafts), question: text, now: now(), quotes: deps.quotes ?? null, portfolio,
      disabled: deps.toolsOff ?? new Set(),
      // General explanations share the LLM budget counted from the start of planning.
      general: deps.general && !planless ? (q) => explainGeneral({ client: deps.planner.client, question: q, deadline: started + deps.planner.client.budgetMs }) : null });
    lap('toolsMs');
    let draft = null;
    let draftReject = null;
    // Portfolio figures never go to the writer (LM Studio): an answer holding them is phrased by the template.
    const personal = bundle.facts.some((fact) => fact.kind === 'personal');
    if (deps.evidence.writer === 'primary' && bundle.parts.some((part) => part.status === 'served' && !part.factless) && !personal) {
      const written = await writeDraft({ client: deps.planner.client, question: text, bundle, deadline: started + deps.planner.client.budgetMs });
      Object.assign(timings, { writerWaitMs: Math.round(written.waitMs ?? 0), writerMs: Math.round(written.inferenceMs ?? 0) });
      mark = performance.now();
      const checked = written.ok ? validateDraft(written.draft, bundle) : { ok: false, reasons: [`call:${written.reason}`] };
      if (checked.ok) draft = written.draft;
      else draftReject = checked.reasons;
    }
    const draftSource = draft ? 'writer' : 'composed';
    draft ??= composeDraft(bundle);
    const rendered = renderAnswer(draft, bundle);
    // Audit, should always be empty: a number in the answer that no fact or backend text backs.
    const unsourced = unsourcedLiterals(rendered.content, bundle);
    lap('checkRenderMs');
    timings.totalMs = Math.round(clock() - started);
    const engine = `evidence:${planless ? 'rules' : `${deps.planner.model}@${promptVersion}`}+${draftSource === 'writer' ? WRITER_VERSION : 'composed'}`;
    deps.plannerLog?.({ mode: 'evidence', requestId, model: planless ? null : deps.planner.model, promptVersion: planless ? null : promptVersion, planVersion: PLAN_VERSION, draftSource, draftReject, unsourced: unsourced.length, timings });
    const lead = bundle.parts.find((part) => part.status === 'served') ?? bundle.parts[0];
    return result(lead.intent, rendered.content, rendered.citations, { items: rendered.items, engine, timings, draftSource, draftReject, unsourced });
  }

  // Shadow mode: never awaited and never queued (the client refuses shadow work when no slot is free). Logs metadata only.
  function shadowPlan({ text, contextSymbol, known, baseline, requestId }) {
    const log = (group, planned) => deps.plannerLog?.({ mode: 'shadow', requestId, model: deps.planner.model, promptVersion: PROMPT_VERSION,
      planVersion: PLAN_VERSION, group, reason: planned.reason ?? null, waitMs: Math.round(planned.waitMs ?? 0), inferenceMs: Math.round(planned.inferenceMs ?? 0) });
    deps.planner.client.plan({ question: text, contextSymbol, priority: 'shadow' }).then((planned) => {
      if (!planned.ok) return log(SHADOW_FAILURE[planned.reason] ?? 'error', planned);
      const checked = validateQueryPlan(planned.raw, { question: text, contextSymbol, known });
      return checked.ok ? log(compareToBaseline(checked.items, baseline), planned) : log('invalid_plan', { ...planned, reason: checked.reason });
    }).catch(() => {});
  }

  // Runs a checked QueryPlan through the same handlers as the rules (spec 2026-11-30-chat-llm-planner-design §6). Nothing the
  // model wrote reaches the answer except which symbol, horizon and topic each part is about.
  async function executePlan(items, { norm, result }) {
    const dataParts = items.filter((item) => PLAN_DATA.has(item.intent));
    if (items.some((item) => item.intent === 'advice')) {
      return result('advice_request', dataParts.length ? `${REFUSAL}\n\n${MIXED_NOTE}` : REFUSAL, [], { status: 'blocked', filterResult: 'input_blocked',
        items: [{ intent: 'advice_request', status: 'refused', reasonCode: dataParts.length ? 'mixed_with_advice' : null }] });
    }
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
      } else if (['price', 'news', 'indicator'].includes(item.intent) && item.symbol) {
        const kind = item.intent;
        parts.push(await guarded(kind, [item.symbol], () => (kind === 'news' ? news(item.symbol, result) : kind === 'indicator' ? technical(item.symbol, result) : price(item.symbol, result))));
      } else if (item.intent === 'forecast_explanation') {
        const horizons = new Set(item.targets.map((target) => items[target].horizon ?? 'both'));
        const text = [EXPLAIN_WIDTH, ...(horizons.size > 1 || horizons.has('both') ? [EXPLAIN_HORIZONS] : []), EXPLAIN_CAUSE].join(' ');
        parts.push(result('forecast_explanation', text, [], { items: [{ intent: 'forecast_explanation', status: 'served' }] }));
      } else if (item.intent === 'faq') {
        const reply = faqReply({ kind: 'match', entry: FAQ.find((entry) => entry.id === item.topic) }, norm, result);
        parts.push({ ...reply, items: [{ intent: 'faq', status: reply.intent === 'faq' && !reply.citations.length ? 'missing' : 'served' }] });
      } else if (item.intent === 'help') {
        parts.push(result('help', HELP, [], { items: [{ intent: 'help', status: 'served' }] }));
      } else if (item.intent === 'clarify') {
        const content = item.symbol ? ASK_WHAT(item.symbol) : 'Bạn muốn xem dữ liệu của mã nào?';
        parts.push(result('clarify', content, [], { items: [{ intent: 'clarify', symbol: item.symbol, status: 'clarify' }] }));
      } else if (!leftAdded) {
        parts.push(result('unanswered', UNANSWERED, [], { items: [{ intent: 'unanswered', status: 'unanswered' }] }));
        leftAdded = true;
      }
    }
    const lead = parts.find((part) => !['clarify', 'unanswered', 'unknown_symbol'].includes(part.intent)) ?? parts[0];
    return { ...lead, content: parts.map((part) => part.content).join('\n\n'), citations: parts.flatMap((part) => part.citations), items: parts.flatMap(itemsOf) };
  }

  function glossaryTerm(norm) {
    const asksDefinition = DEFINITION.test(norm);
    let best = null;
    for (const [keys, definition] of GLOSSARY) {
      for (const key of keys) {
        const pattern = new RegExp(`(^|[^a-z0-9])${key.replace(/[+:]/g, (c) => `\\${c}`)}([^a-z0-9]|$)`);
        if (pattern.test(norm) && (!best || key.length > best.key.length)) best = { key, text: definition, explicit: asksDefinition };
      }
    }
    // Everyday words such as "tran"/"san" only count when the user explicitly asks for a definition.
    if (best && AMBIGUOUS_TERMS.has(best.key) && !asksDefinition) return null;
    return best;
  }

  // "Why was it forecast so" and hit-rate questions: the system holds neither.
  function explain(symbol, norm, result) {
    if (WHY.test(norm) && WHY_ABOUT.test(norm)) {
      return result('forecast_reason', `${NO_DATA} Hệ thống chưa có dữ liệu giải thích cho dự báo của ${symbol} (phần giải thích cần mô hình dự báo). Bạn có thể xem mức biến động và dải giá T+2/T+5 và tin tức của mã.`, [{ type: 'symbol', label: `Trang ${symbol}`, path: `/symbols/${symbol}` }]);
    }
    return result('forecast_history', `${NO_DATA} Chưa có lịch sử dự báo đã đến hạn cho ${symbol}, nên chưa tính được hit rate.`);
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
      const options = faq.entries.filter((entry) => servable(entry, { allowDrafts }));
      if (options.length > 1) return result('clarify', `Câu hỏi khớp nhiều mục giải thích. Bạn muốn xem mục nào: ${options.map((entry) => `"${entry.title}"`).join(', ')}?`);
      if (options.length === 1) return faqReply({ kind: 'match', entry: options[0] }, norm, result);
      const term = glossaryTerm(norm);
      return term ? result('glossary', term.text, [{ type: 'glossary', label: 'Thuật ngữ trong StockSense VN', path: null }])
        : result('faq', 'Hệ thống chưa có nội dung đã duyệt cho câu hỏi này.');
    }
    const answered = answerFaq(faq.entry, { allowDrafts });
    // Until the FAQ entry is approved, the glossary text that is already live answers instead.
    const term = !answered.served && glossaryTerm(norm);
    if (term) return result('glossary', term.text, [{ type: 'glossary', label: 'Thuật ngữ trong StockSense VN', path: null }]);
    return result('faq', answered.text, answered.citation ? [answered.citation] : []);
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
    const explained = faq?.kind === 'match' ? answerFaq(faq.entry, { allowDrafts: Boolean(deps.faqDrafts) }) : null;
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
    const labels = { draft: 'nháp', planned: 'chờ vào', active: 'đang mở', closed: 'đã đóng', cancelled: 'đã hủy' };
    const counts = Object.entries(items.reduce((acc, item) => ({ ...acc, [item.status]: (acc[item.status] ?? 0) + 1 }), {})).map(([key, count]) => `${count} ${labels[key] ?? key}`);
    const open = items.filter((item) => ['draft', 'planned', 'active'].includes(item.status)).slice(0, 5).map((item) => {
      const entry = item.entry_price_max ?? item.entry_price;
      const rr = entry > item.stop_price ? (item.target_price - entry) / (entry - item.stop_price) : null;
      return `${item.symbol} (${labels[item.status]}): vào ${vnd.format(item.entry_price)}${item.entry_price_max ? `–${vnd.format(item.entry_price_max)}` : ''}, cắt lỗ ${vnd.format(item.stop_price)}, kỳ vọng ${vnd.format(item.target_price)}${rr == null ? '' : `, R:R ${dec.format(rr)}`}`;
    });
    const content = `Bạn có ${items.length} Trade Plan (${counts.join(', ')}).${open.length ? `\nKế hoạch chưa đóng:\n${open.map((line) => `• ${line}`).join('\n')}` : ''}\nTrade Plan do bạn tự lập và tự chịu trách nhiệm.`;
    return result('plans', content, [{ type: 'plans', label: 'Trade Plan của bạn', path: '/plans' }]);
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
  if (OUTPUT_BLOCKLIST.some((pattern) => pattern.test(outcome.content))) {
    return { ...outcome, content: REFUSAL, citations: [], status: 'blocked', filterResult: 'output_blocked' };
  }
  return outcome;
}
