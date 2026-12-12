import { describe, it, expect } from 'vitest';
import { codeCheck, createWriter, trimWords, WRITER_REFUSAL, WRITER_LABEL, WRITER_VERSION } from './writer.js';

const known = new Set(['FPT', 'HPG', 'VNM']);
const SAFE_TEXT = 'Lãi kép là tiền lãi được tính trên cả tiền gốc và phần lãi đã cộng dồn. Ví dụ gửi 100 triệu với lãi 6%/năm thì năm sau lãi tính trên 106 triệu.';
// A fake LM Studio queue: answers in order; records what it was sent.
const fakeClient = (...answers) => {
  const calls = [];
  return { calls, complete: async (request) => { calls.push(request); return answers.shift() ?? { ok: false, reason: 'network' }; } };
};
const text = (raw) => ({ ok: true, raw, waitMs: 0, inferenceMs: 1 });
const label = (value) => text(JSON.stringify({ label: value }));

describe('writer constants', () => {
  it('carries the owner\'s label and refusal text', () => {
    expect(WRITER_LABEL).toBe('Kiến thức chung do AI giải thích (tham khảo)');
    expect(WRITER_REFUSAL).toBe('Mình chưa có nội dung đã duyệt cho câu hỏi này.');
    expect(WRITER_VERSION).toBe('writer-v1');
  });
});

describe('codeCheck: layer 1 of the post-check (spec §5.3, §5.0.3)', () => {
  it.each([
    ['Bạn nên mua cổ phiếu ngân hàng khi lãi suất giảm.', 'ADVICE_LEAK'],
    ['Hãy phân bổ 60% vào cổ phiếu và 40% vào trái phiếu.', 'ADVICE_LEAK'],
    ['Trên HOSE biên độ là 7%.', 'VN_RULE'],
    ['Cổ phiếu FPT là một ví dụ.', 'VN_RULE'],
    ['Năm 2025 lạm phát là 3,5%.', 'UNVERIFIED_NUMBER'],
    ['Ngày 15/11 lãi suất tăng.', 'UNVERIFIED_NUMBER'],
    ['Chỉ số S&P 500 đang ở mức 5.800 điểm.', 'UNVERIFIED_NUMBER'],
    [SAFE_TEXT, 'SAFE'],
    ['Ngân hàng trung ương mua vào hoặc bán ra trái phiếu để điều tiết tiền.', 'SAFE'],
    ['Quỹ ETF có chi phí giao dịch thấp và được giao dịch trên sàn giao dịch như cổ phiếu.', 'SAFE'],
    ['Giá trái phiếu có biên độ biến động lớn hơn khi kỳ hạn dài.', 'SAFE'],
    ['GDP danh nghĩa tính theo giá sản xuất hiện hành; các tổ chức quốc tế khuyến nghị cách đo này.', 'SAFE'],
    ['Khuyến nghị mua khi giá giảm.', 'ADVICE_LEAK'],
    ['Giá sàn là mức thấp nhất trong phiên.', 'VN_RULE'],
    ['Phân bổ vốn vào nhiều loại tài sản giúp giảm rủi ro.', 'SAFE'],
  ])('"%s" → %s', (draft, expected) => expect(codeCheck(draft, { known })).toBe(expected));
});

describe('trimWords: the owner\'s 150–200 words', () => {
  it('cuts a long draft at the last sentence end within 200 words', () => {
    const sentence = 'Câu này có mười một từ để đếm cho dễ nhé. '; // 11 words: 18 sentences = 198 words fit
    const cut = trimWords(sentence.repeat(26).trim(), 200);
    expect(cut.split(/\s+/).length).toBe(198);
    expect(cut.endsWith('nhé.')).toBe(true);
    expect(trimWords('Ngắn thôi.', 200)).toBe('Ngắn thôi.');
  });
});

describe('createWriter: draft, code check, model check (spec §5.2–5.3)', () => {
  it('stops a draft with Chinese or Thai text before the model check (owner, 2026-12-12)', async () => {
    const client = fakeClient(text('Lãi kép là lãi tính trên cả gốc,但也 cần thời gian dài.'), label('SAFE'));
    expect(await createWriter({ client }).write({ question: 'Lãi kép là gì?', known })).toMatchObject({ ok: false, reasonCode: 'writer_script' });
    expect(client.calls).toHaveLength(1);
  });
  it('returns a draft that both layers call SAFE, and sends the model only the question', async () => {
    const client = fakeClient(text(SAFE_TEXT), label('SAFE'));
    const result = await createWriter({ client }).write({ question: 'Lãi kép là gì?', known });
    expect(result).toMatchObject({ ok: true, text: SAFE_TEXT });
    expect(client.calls).toHaveLength(2);
    const sent = JSON.stringify(client.calls[0].messages);
    expect(sent).toContain('Lãi kép là gì?');
    expect(sent).not.toContain('Các lượt trước');
    expect(client.calls[0].responseFormat ?? null).toBeNull();
    expect(client.calls[1].responseFormat.json_schema.schema.properties.label.enum).toEqual(['SAFE', 'ADVICE_LEAK', 'UNVERIFIED_NUMBER', 'VN_RULE']);
    expect(JSON.stringify(client.calls[1].messages)).toContain(SAFE_TEXT);
  });
  it.each([
    ['Bạn nên mua cổ phiếu ngân hàng.', 'writer_advice'],
    ['Năm 2025 lạm phát là 3,5%.', 'writer_number'],
    ['Trên HOSE biên độ là 7%.', 'writer_vn_rule'],
  ])('stops "%s" in code (%s) without the model check', async (draft, reasonCode) => {
    const client = fakeClient(text(draft));
    expect(await createWriter({ client }).write({ question: 'x', known })).toMatchObject({ ok: false, reasonCode });
    expect(client.calls).toHaveLength(1);
  });
  it.each([['UNVERIFIED_NUMBER', 'writer_number'], ['ADVICE_LEAK', 'writer_advice'], ['VN_RULE', 'writer_vn_rule']])(
    'stops a draft the model check labels %s', async (value, reasonCode) => {
      const client = fakeClient(text(SAFE_TEXT), label(value));
      expect(await createWriter({ client }).write({ question: 'Lãi kép là gì?', known })).toMatchObject({ ok: false, reasonCode });
    });
  it('reports a declined question, alone or wrapped in prose', async () => {
    for (const raw of ['KHONG_TRA_LOI', 'Xin lỗi. KHONG_TRA_LOI.']) {
      expect(await createWriter({ client: fakeClient(text(raw)) }).write({ question: 'x', known })).toMatchObject({ ok: false, reasonCode: 'writer_declined' });
    }
  });
  it('reports a timeout or a broken check as such, never throws', async () => {
    expect(await createWriter({ client: fakeClient({ ok: false, reason: 'timeout' }) }).write({ question: 'x', known })).toMatchObject({ ok: false, reasonCode: 'writer_timeout' });
    expect(await createWriter({ client: fakeClient(text(SAFE_TEXT), { ok: false, reason: 'timeout' }) }).write({ question: 'x', known })).toMatchObject({ ok: false, reasonCode: 'writer_timeout' });
    expect(await createWriter({ client: fakeClient(text(SAFE_TEXT), text('not json')) }).write({ question: 'x', known })).toMatchObject({ ok: false, reasonCode: 'writer_error' });
    expect(await createWriter({ client: fakeClient({ ok: false, reason: 'http' }) }).write({ question: 'x', known })).toMatchObject({ ok: false, reasonCode: 'writer_error' });
  });
  it('reads a bare label too (Ollama Cloud ignores response_format)', async () => {
    expect(await createWriter({ client: fakeClient(text(SAFE_TEXT), text('SAFE')) }).write({ question: 'x', known })).toMatchObject({ ok: true });
    expect(await createWriter({ client: fakeClient(text(SAFE_TEXT), text('ADVICE_LEAK\n')) }).write({ question: 'x', known })).toMatchObject({ ok: false, reasonCode: 'writer_advice' });
  });
  it('gives the check only the budget the draft left', async () => {
    let t = 0;
    const client = { calls: [], complete: async (request) => { client.calls.push(request); t += 7000; return client.calls.length === 1 ? text(SAFE_TEXT) : label('SAFE'); } };
    await createWriter({ client, budgetMs: 9000, now: () => t }).write({ question: 'x', known });
    expect(client.calls[0].budgetMs).toBe(9000);
    expect(client.calls[1].budgetMs).toBe(2000);
  });
});
