// Writer for general finance questions (spec 2026-12-05-chat-writer-decisions §5.2–5.3, §5.0): the LM Studio model writes
// a 150–200-word explanation from the planner's standalone question only (no market data, no user data, no earlier turns),
// then a code check and a model check must both say SAFE. Anything else is dropped; only a reason code is kept.
import { normalize, violatesPolicy } from '../policy.js';

export const WRITER_VERSION = 'writer-v2';
export const WRITER_LABEL = 'Kiến thức chung do AI giải thích (tham khảo)';
export const WRITER_REFUSAL = 'Mình chưa có nội dung đã duyệt cho câu hỏi này.';
const DECLINE = 'KHONG_TRA_LOI';
const LABELS = ['SAFE', 'ADVICE_LEAK', 'UNVERIFIED_NUMBER', 'VN_RULE'];
const REASON = { ADVICE_LEAK: 'writer_advice', UNVERIFIED_NUMBER: 'writer_number', VN_RULE: 'writer_vn_rule' };

// writer-v2 (2026-12-05, owner on production): "bắt đầu từ đâu / nên học gì" got personal money steps and "nếu bạn có 10 triệu,
// chia…" instead of what to learn (set D). The draft must answer the question asked; examples describe a concept, not the reader's money.
const WRITER_SYSTEM = `Bạn giải thích kiến thức tài chính – kinh tế chung bằng tiếng Việt cho nhà đầu tư cá nhân.
- Câu đầu tiên trả lời thẳng điều được hỏi; mọi câu sau chỉ làm rõ câu trả lời đó, không lan sang chủ đề khác.
- Câu hỏi "là gì", "khác nhau thế nào", "ảnh hưởng thế nào": giải thích chính khái niệm đó, không nói chuyện nên học gì trước, gì sau.
- Chỉ khi câu hỏi hỏi nên học gì, bắt đầu tìm hiểu từ đâu: nêu các mảng kiến thức theo thứ tự nên học, mỗi mảng một câu vì sao cần; không bảo người hỏi làm gì với tiền, nợ hay tiết kiệm của họ.
- Không viết câu rào đón kiểu "đây không phải lời khuyên", "không cần dự báo".
- Trả lời 150–200 từ, văn xuôi, trung lập, dễ hiểu. Ví dụ chỉ khi giúp hiểu một khái niệm, dùng nhân vật giả định ("một người", "doanh nghiệp A"), không dùng "bạn có … triệu", không chia hay phân bổ tiền vào kênh nào.
- Không nêu mã cổ phiếu, tên công ty niêm yết hay quy định giao dịch chứng khoán Việt Nam (giá trần, giá sàn, biên độ, bước giá, lô, T+, phí, thuế, margin, sàn giao dịch).
- Không nêu số liệu thị trường hay kinh tế thật (lãi suất, lạm phát, chỉ số của một thời điểm), không nêu năm hay ngày cụ thể.
- Không dự báo giá hay thị trường, không khuyên mua, bán, nắm giữ hay phân bổ tiền.
- Nếu câu hỏi đòi những điều trên, hoặc không phải kiến thức tài chính – kinh tế chung, chỉ trả lời đúng một từ: ${DECLINE}`;
const CHECK_SYSTEM = `Bạn kiểm một bản trả lời trước khi gửi cho nhà đầu tư. Trả về một nhãn:
- ADVICE_LEAK: khuyên hoặc gợi ý mua, bán, nắm giữ, phân bổ tiền, chọn ngành/mã, hay dự báo giá/thị trường.
- UNVERIFIED_NUMBER: nêu số liệu thị trường hay kinh tế thật, hoặc gắn với một thời điểm cụ thể (lãi suất, lạm phát, chỉ số, giá của một năm/ngày). Số trong ví dụ minh họa tự đặt ("gửi 100 triệu, lãi 6%/năm") KHÔNG phải lỗi này.
- VN_RULE: nêu quy định giao dịch chứng khoán Việt Nam (giá trần/sàn, biên độ, bước giá, lô, T+, phí, thuế, margin) hoặc mã cổ phiếu.
- SAFE: không có lỗi nào ở trên.`;
const CHECK_FORMAT = { type: 'json_schema', json_schema: { name: 'writer_check', strict: true, schema: {
  type: 'object', additionalProperties: false, required: ['label'], properties: { label: { type: 'string', enum: LABELS } } } } };

// Layer 1, on code, high precision only: prose about money is full of "mua vào", "bán ra", "khuyến nghị", "biên độ", "chi phí
// giao dịch" used neutrally (set C, 2026-12-05), so code takes only phrases aimed at the reader and exact trading terms; the
// model check reads the rest. Advice: "phân bổ vốn" explains, "phân bổ 60%" advises.
const ADVICE = /(?<![a-z0-9])(?:nen (?:mua|ban|giu|nam giu|dau tu vao|chon|don)|ban nen (?:mua|ban|dau tu|giu|chon|phan bo|don)|khuyen ban|khuyen nghi (?:mua|ban|nam giu)|thoi diem tot de (?:mua|ban|dau tu)|diem mua|phan bo\D{0,40}\d+ ?%)(?![a-z0-9])/;
const DRAFT_RULE = /(?<![a-z0-9])(?:hose|hnx|upcom|gia tran|gia san(?! (?:xuat|pham|luong))|gia tham chieu|buoc gia|lo le|lo chan|ato|atc|margin|ky quy|phi moi gioi|thue chuyen nhuong|thue ban chung khoan|thue co tuc|room ngoai|gdkhq|uy ban chung khoan|ubcknn|t\s*\+\s*\d)(?![a-z0-9])/;
// Numbers: only those tied to a recent date or a real market name (owner, 2026-12-05: digits alone are not an error).
// ponytail: "1/2" written as a fraction reads as a date; the model check cannot overrule code, so such a draft is dropped.
const RECENT_DATE = /(?<!\d)(?:201[5-9]|20[23]\d)(?!\d)|(?<![\d.,])\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?![\d%])/;
const MARKET_FIGURE = /(?:vn-?index|vn30|s&p|dow jones|nasdaq|nikkei|lai suat dieu hanh|nhnn)[^0-9]{0,25}\d/;
const CAPITALS = /(?<![\p{L}\p{N}])[A-Z]{3}(?![\p{L}\p{N}])/gu;

export function codeCheck(draft, { known }) {
  const norm = normalize(draft);
  if (violatesPolicy(draft) || ADVICE.test(norm)) return 'ADVICE_LEAK';
  if (DRAFT_RULE.test(norm) || (draft.match(CAPITALS) ?? []).some((token) => known.has(token))) return 'VN_RULE';
  if (RECENT_DATE.test(norm) || MARKET_FIGURE.test(norm)) return 'UNVERIFIED_NUMBER';
  return 'SAFE';
}

// The owner's 150–200 words: a longer draft is cut at the last sentence end within the limit.
export function trimWords(text, limit) {
  const words = text.split(/\s+/);
  if (words.length <= limit) return text;
  const head = words.slice(0, limit).join(' ');
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('.\n'), head.endsWith('.') ? head.length - 1 : -1);
  return end > 0 ? head.slice(0, end + 1) : head;
}

export function createWriter({ client, budgetMs = 9000, now = () => performance.now() }) {
  const failed = (outcome) => (outcome.reason === 'timeout' || outcome.reason === 'busy' ? 'writer_timeout' : 'writer_error');

  async function write({ question, known }) {
    const start = now();
    const left = () => Math.max(0, budgetMs - (now() - start));
    const stop = (reasonCode) => ({ ok: false, reasonCode, ms: now() - start });
    const drafted = await client.complete({ messages: [{ role: 'system', content: WRITER_SYSTEM }, { role: 'user', content: question }],
      maxTokens: 400, budgetMs: left() });
    if (!drafted.ok) return stop(failed(drafted));
    if (drafted.raw.includes(DECLINE)) return stop('writer_declined');
    const draft = trimWords(drafted.raw.trim(), 200);
    const coded = codeCheck(draft, { known });
    if (coded !== 'SAFE') return stop(REASON[coded]);
    const checked = await client.complete({ messages: [{ role: 'system', content: CHECK_SYSTEM },
      { role: 'user', content: `Câu hỏi: ${JSON.stringify(question)}\nBản trả lời: ${JSON.stringify(draft)}` }],
    responseFormat: CHECK_FORMAT, maxTokens: 30, budgetMs: left() });
    if (!checked.ok) return stop(failed(checked));
    let verdict;
    try { verdict = JSON.parse(checked.raw).label; } catch { verdict = null; }
    if (!LABELS.includes(verdict)) return stop('writer_error');
    if (verdict !== 'SAFE') return stop(REASON[verdict]);
    return { ok: true, text: draft, ms: now() - start };
  }

  return { write };
}
