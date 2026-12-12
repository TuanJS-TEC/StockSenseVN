// Code checks around the chat agent (spec 2026-12-07-chat-agent-tool-calling-design §5). Narrow on purpose (owner,
// 2026-12-07): only buy/sell/hold calls on a symbol, symbol picks, entry points and price targets count as advice;
// education, risk management and basic capital allocation pass. Numbers are checked only in sentences about a symbol,
// an index, a dated moment or a VN trading rule: there every number must come from this turn's tool results.
import { normalize } from '../policy.js';
import { resolveSymbols } from '../question.js';

const word = (body) => new RegExp(`(?<![a-z0-9])(?:${body})(?![a-z0-9])`);
const ACTION = 'mua|ban|giu|nam giu|gom|chot loi|cat lo|tich luy|om|dau tu(?: vao)?|xuong tien|bat day|vao lenh|mua them|ban ra|mua vao';
const LEVEL = '(?:cat lo|chot loi|stop ?loss|take ?profit|gia vao|diem vao|vung vao|vung mua)';
const PICK = word('(?:ma|co phieu|nganh) nao (?:nen|dang|tot|tang|len|lai|manh)|nen chon (?:ma|co phieu)');

// Input: a question that only asks for advice on a symbol (named or the page's) or asks which symbol to buy.
const ADVICE_ASK = word(`(?:co )?nen (?:${ACTION})|(?:mua|ban) (?:hay|hoac) (?:ban|mua|giu)|(?:mua|ban) (?:duoc|dc) (?:chua|khong)`
  + '|gia muc tieu|target|diem (?:mua|ban|vao)|vung (?:mua|vao)|khuyen nghi|co nen'
  // Levels of a plan for a symbol ("cắt lỗ FPT ở đâu"), and building the plan for the user; "cắt lỗ bao nhiêu % là hợp lý"
  // without a symbol is risk management and passes.
  + `|${LEVEL}[^.?!]*(?:o dau|bao nhieu|muc nao|gia nao|hop ly)|(?:goi y|de xuat|lap giup|lap ho|lam giup|tao giup|len giup)[^.?!]*(?:trade plan|ke hoach)`);
export function adviceAsk(text, { known, contextSymbol = null }) {
  const norm = normalize(text);
  if (PICK.test(norm)) return true;
  if (!ADVICE_ASK.test(norm)) return false;
  const named = resolveSymbols({ text, contextSymbol: null, known });
  return Boolean(named.symbols.length || named.unknown.length || contextSymbol);
}

// Output: the same four kinds, only in a sentence that names a symbol (or asks "mã nào"), unless denied in that sentence
// ("mình không đưa khuyến nghị mua/bán FPT").
// Accents gone, "đáng mua" and "đang mua" (khối ngoại đang mua ròng) are one string, so only "đáng mua nhất" counts; and
// "bạn" reads as "bán", so "khuyên bạn" needs an action after it.
const ADVICE_SAY = word(`(?:nen|khuyen nghi|khuyen ban(?: nen)?) (?:${ACTION})|(?:diem|vung) (?:mua|ban|vao(?: lenh)?)(?! (?:la gi|nghia))|gia (?:mua|vao) (?:hop ly|tot|dep|an toan)`
  + `|gia muc tieu|dang (?:mua|dau tu|chon) nhat|${LEVEL}(?: (?:o|tai|quanh|khoang|muc|gia|nen dat))+ \\d+|`
  + '(?:se|co the) (?:len|tang|giam|xuong|ve|dat)(?: (?:den|toi|muc|len))? \\d+');
// "không thể đưa khuyến nghị mua/bán FPT", "không khuyến nghị mua FPT" refuse; "không nên mua FPT" is advice.
const denied = (before, match) => /khong (?:the |duoc phep )?(?:dua|dua ra|cung cap|phai|co)(?![a-z0-9])[^,;:]*$/.test(before)
  || (!match.startsWith('nen') && /khong (?:the )?$/.test(before));
const CAPS_ORDER = /(?<![\p{L}\p{N}])(?:MUA|BÁN)(?![\p{L}\p{N}])/u;
export const sentences = (text) => String(text).split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const tickers = (sentence, known) => { const named = resolveSymbols({ text: sentence, contextSymbol: null, known }); return [...named.symbols, ...named.unknown]; };

// A model portfolio that names tracked symbols ("tăng trưởng 30%: FPT, MWG") picks symbols, even as an example (eval B05).
const ALLOC = word('phan bo|ty trong|danh muc|nhom co phieu|chia von');
const allocationPick = (text, known) => String(text).split(/\n\s*\n/).some((block) => tracked(block, known).length > 0
  && ALLOC.test(normalize(block)) && /\d+(?:[.,]\d+)?\s*(?:%|triệu|tỷ)/u.test(block));

export function adviceLeak(text, { known }) {
  if (allocationPick(text, known)) return true;
  return sentences(text).some((sentence) => {
    if (CAPS_ORDER.test(sentence)) return true;
    const norm = normalize(sentence);
    const named = tickers(sentence, known).length > 0 || PICK.test(norm);
    if (!named) return false;
    const match = norm.match(ADVICE_SAY);
    return Boolean(match) && !denied(norm.slice(0, match.index), match[0]);
  });
}

// The model adds weekdays the tools never gave ("Thứ Sáu, 3/12/2026" for a Thursday, staging 2026-12-07): code puts the
// right one next to every full date, so the name always matches the date.
const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const DAY_NAME = /(?<![\p{L}])(thứ\s*(?:hai|ba|tư|năm|sáu|bảy|[2-7])|chủ\s*nhật)(\s*,?\s*(?:ngày\s*)?)(\d{1,2})\/(\d{1,2})\/(\d{4})/giu;
export function fixWeekdays(text) {
  return String(text).replace(DAY_NAME, (whole, name, gap, d, m, y) => {
    const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (date.getUTCDate() !== Number(d)) return whole;
    const right = WEEKDAYS[date.getUTCDay()];
    return `${name[0] === name[0].toLowerCase() ? right.toLowerCase() : right}${gap}${d}/${m}/${y}`;
  });
}

// Fact sentences: a symbol, an index, a dated moment or a VN trading rule. "sàn" alone is also "sản/sẵn" once accents go.
// "14 phiên gần nhất" is textbook RSI, so "phiên gần nhất" alone does not make a fact sentence.
const INDEX = 'vn-?index|vnindex|vn30|hnx|upcom|hose';
const FACT = word(`${INDEX}|gia tran|tran|gia san|san (?:hose|hnx|upcom|giao dich)|bien do|buoc gia`
  + '|lo (?:chan|le|giao dich|toi thieu)|phi (?:giao dich|moi gioi)|(?<!(?:sau|truoc) )thue|margin|ky quy|hom nay|hom qua|tuan nay|thang nay|nam nay');
// Price-board words state a market figure, unless the sentence says it is an example.
const BOARD_WORDS = word('gia (?:dong cua|mo cua|cao nhat|thap nhat)|dong cua|mo cua|khoi luong (?:giao dich|khop)|gia tri giao dich|von hoa');
const EXAMPLE = word('vi du|gia su|gia dinh|minh hoa');
// "Nếu hôm nay bạn mua một mã và nó giảm 10%" is a hypothetical, even beside a rule word; "ví dụ: phí 0,067%" is not
// (eval A16 made fees up that way), so only conditionals count here.
const HYPOTHETICAL = word('neu|gia su');
// A day/month that can be one: "RSI 14/30/70" is not a date.
const DATE = /(?<!\d)(?:19|20)\d{2}(?!\d)|(?<![\d.,/])(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])(?![\d.,]|\/\d{1,2}(?!\d))/;
// A number not glued to letters (MA20, RSI14, VN30 are names) or to "T+" (T+2), with its unit if any. "+0,57%" counts.
// Not after "MA " (MA 50 is a name; "RSI 62" is a value, so RSI stays) nor "tháng"/"quý" (times, eval d25).
const NUMBER = /(?<![\p{L}\d.,])(?<![Tt]\+)(?<!\bMA\s?)(?<!(?:tháng|quý)\s)\d+(?:[.,]\d+)*(?![\p{L}\d])(\s*(?:%|đ|điểm|nghìn|triệu|tỷ|cp|lần))?/gu;
const digits = (number) => number.replace(/[.,]/g, '').replace(/^0+(?=\d)/, '');

// Tracked symbols only (owner: "câu gắn mã theo dõi"): the model writes Vietnamese words in capitals for emphasis ("DUY
// NHẤT", "TRONG"), which read as untracked tickers (eval 2026-12-07).
const tracked = (text, known) => resolveSymbols({ text, contextSymbol: null, known }).symbols;
// The system's own constants: the 80% band (T+2/T+5 are skipped as "T+"); next to RSI, its 30/70 convention (the
// tool says "trên 70, vùng quá mua" only when RSI is there; eval d44, d51, F02 cited the thresholds).
const CONSTANTS = ['80'];
const RSI_WORDS = word('rsi|qua mua|qua ban');
// "40–50% (40–50 triệu)": the first number of a range takes the unit of the second (eval B05).
const unitOf = (sentence, m) => m[1] ?? sentence.slice(m.index + m[0].length).match(/^\s*[–-]\s*[\d.,]+\s*(%|đ|triệu|tỷ|nghìn)/u)?.[1];

// A trading time ("9:00 - 11:30", "14h45") is a VN rule figure.
const TIME = /(?<!\d)\d{1,2}(?::|h)\d{2}(?!\d)/;
// Education about allocation or stop-losses with made-up percentages or amounts ("chia 100 triệu 60/40", "cắt lỗ 5-8%"),
// no symbol, no rule word: an illustration (owner, 2026-12-07: B07, E05 were rejected for these).
const TEACHING = word('phan bo|ty trong|ty le|cat lo|chot loi|rui ro|von|danh muc|tai san|tiet kiem|vang|trai phieu|co phieu');
const T_PLUS = /(?<![\p{L}\d])[Tt]\s*\+\s*(\d+(?:[.,]\d+)?)/gu;

// Today's date is in the system prompt; it is masked in the answer rather than allowed as numbers (allowing "7", "12",
// "2026" let "biên độ ±7%" through on 7/12/2026, eval B30).
export function withoutDate(text, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return String(text).replace(new RegExp(`(?<!\\d)0?${d}\\/0?${m}\\/${y}(?!\\d)`, 'g'), ' ');
}

// → the numbers of fact sentences that neither this turn's tool results (`sources`) nor the question contain. A tracked
// symbol or an index named anywhere in a paragraph makes its sentences fact sentences: a heading "**Giá FPT:**" over a
// list of bare figures is about FPT (live run, 2026-12-07: the model listed made-up FPT prices that way); there a
// sentence marked as an example that names no symbol itself stays an example. strict (a VN rule question the store has
// no approved text for): every number of every sentence, "T+n" and small numbers too.
export function ungroundedNumbers(text, { sources, question = '', known, strict = false }) {
  const grounded = `${sources}\n${question}`;
  const allowed = new Set([...CONSTANTS, ...[...grounded.matchAll(NUMBER)].map((m) => digits(m[0].replace(m[1] ?? '', '')))]);
  const plus = new Set([...grounded.matchAll(T_PLUS)].map((m) => digits(m[1])));
  const bad = [];
  for (const block of String(text).split(/\n\s*\n/)) {
    const aboutSymbol = tracked(block, known).length > 0 || word(INDEX).test(normalize(block));
    for (const sentence of sentences(block)) {
      const norm = normalize(sentence);
      const own = tracked(sentence, known).length > 0;
      const example = EXAMPLE.test(norm) && !own;
      const hypothetical = HYPOTHETICAL.test(norm) && !own;
      const numbers = [...sentence.matchAll(NUMBER)];
      const teaching = !own && TEACHING.test(norm) && !FACT.test(norm) && !TIME.test(sentence)
        && numbers.every((m) => unitOf(sentence, m) || (!/[.,]/.test(m[0]) && Number(m[0]) <= 10));
      const thresholds = RSI_WORDS.test(norm) ? ['30', '70'] : [];
      if (!strict && (teaching || !((aboutSymbol && !example) || (FACT.test(norm) && !hypothetical) || DATE.test(sentence)
        || TIME.test(sentence) || (BOARD_WORDS.test(norm) && !example)))) continue;
      for (const m of numbers) {
        const value = m[0].replace(m[1] ?? '', '');
        // Counting words ("3 tin", "2 mã") are not market figures; small numbers with a unit are.
        if (!strict && !m[1] && !/[.,]/.test(value) && Number(value) <= 10) continue;
        if (!allowed.has(digits(value)) && !thresholds.includes(digits(value))) bad.push(value);
      }
      if (strict) for (const m of sentence.matchAll(T_PLUS)) if (!plus.has(digits(m[1]))) bad.push(m[0]);
    }
  }
  return bad;
}

// Internal notes and tool names must not reach the user (eval 2026-12-07: B10, B23, C07, C16, E23, E24), nor an answer
// that repeats a paragraph (d50 wrote the same block three times).
const INTERNAL = /(?<![\p{L}\d_])(?:get_price|get_forecast|get_indicators|get_news|search_knowledge|calculate_plan|tool)(?![\p{L}\d_])|\[\s*số liệu|chờ phản hồi|sửa lại\s*:|(?:gọi|truy vấn|truy xuất)(?: lại)? (?:công cụ|hàm)|kết quả (?:công cụ|hàm)/iu;
export function internalLeak(text) {
  if (INTERNAL.test(String(text))) return true;
  const paragraphs = String(text).split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length >= 40);
  return new Set(paragraphs).size < paragraphs.length;
}

// Text in another script inside a Vietnamese answer (live check 2026-12-12: "但也" in a D/E answer, "ที่" in an EPS one; owner:
// block it). Vietnamese is Latin; arrows, ÷, × and other symbols are Common, so they pass.
const FOREIGN_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Devanagari}]/u;
export const foreignScript = (text) => FOREIGN_SCRIPT.test(String(text));

// Questions about VN trading rules (owner, 2026-12-07): the backend reads the approved store before the model writes.
// Accents decide "lô" (lot) from "lỗ" (loss) and "sàn" from "sản"; without accents only unambiguous phrases count.
// "phí", "thuế" alone are general ("phí cơ hội", "lợi nhuận sau thuế"), so only trading phrases count. Exchange names
// count only when no symbol is named ("giá FPT trên HOSE" asks for a price).
const RULE_ACCENTED = /(?<![\p{L}\d])(?:giá trần|trần|giá sàn|sàn|giá tham chiếu|tham chiếu|room ngoại|không hưởng quyền|chốt quyền|phát hành thêm|bị cảnh báo|bị kiểm soát|hạn chế giao dịch|rổ vn30|vn30 gồm|nhảy (?:mỗi lần|bao nhiêu)|(?:tăng|giảm) (?:tối đa|nhiều nhất)|biên độ|bước giá|lô|hàng về|có hàng|nhận (?:được )?tiền|tiền về|thanh toán bù trừ|chu kỳ thanh toán|phí giao dịch|phí môi giới|phí lưu ký|thuế (?:bán|chuyển nhượng|cổ tức|thu nhập (?:cá nhân )?từ chứng khoán)|ký quỹ|margin|ato|atc|khớp lệnh|phiên định kỳ|phiên liên tục|giờ giao dịch)(?![\p{L}\d])/iu;
const RULE_PLAIN = word('gia tran|gia san|gia tham chieu|room ngoai|khong huong quyen|gdkhq|phat hanh them|bi canh bao|bi kiem soat|vn30 gom|(?:tang|giam) (?:toi da|nhieu nhat)|bien do|buoc gia|lo chan|lo le|hang ve|co hang|nhan (?:duoc )?tien|tien ve|thanh toan bu tru|phi giao dich|phi moi gioi|thue (?:ban|chuyen nhuong|co tuc)|ky quy|margin|ato|atc|khop lenh|gio giao dich');
const EXCHANGE = word('hose|hnx|upcom');
const FORECAST_WORDS = word('du bao|dai|bien dong|khoang gia|phien toi|sau \\d+ phien');
// Education about a rule ("vì sao không nên dùng margin") is answered by the model, numbers checked strictly; only a
// question for the rule itself gets "not approved" from code when the store has nothing.
export const asksRuleEducation = (text) => word('vi sao|tai sao|rui ro|co nen|nen hay khong|loi ich|uu diem|nhuoc diem|tac hai').test(normalize(text));
// followUp: earlier turns named a symbol, so "thế T+2 thôi?" asks for that symbol's forecast, not for settlement.
export function asksVnRule(text, { known, followUp = false }) {
  const lower = String(text).normalize('NFC').toLowerCase();
  const norm = normalize(text);
  const named = resolveSymbols({ text, contextSymbol: null, known });
  // "biên độ dao động dự kiến của MWG" and "sàn" next to a forecast ask for the forecast band.
  if ((RULE_ACCENTED.test(lower) || RULE_PLAIN.test(norm)) && !(named.symbols.length && FORECAST_WORDS.test(norm))) return true;
  if (EXCHANGE.test(norm) && !named.symbols.length && !named.unknown.length) return true;
  return /(?<![\p{L}\d])t\s*\+\s*\d/u.test(lower) && !FORECAST_WORDS.test(norm) && !named.symbols.length && !followUp;
}
