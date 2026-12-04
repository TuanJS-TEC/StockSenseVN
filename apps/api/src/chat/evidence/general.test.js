import { describe, it, expect } from 'vitest';
import { checkGeneral, generalMessages, generalPart, GENERAL_LABEL } from './general.js';

const known = new Set(['FPT', 'HPG', 'VCB']);
describe('general explanations: what the model text may not hold', () => {
  it('accepts a qualitative explanation (VN-Index, VN30 named fine)', () => {
    expect(checkGeneral('Khi lạm phát tăng, ngân hàng trung ương thường nâng lãi suất, khiến chi phí vốn tăng và định giá cổ phiếu có thể chịu áp lực. VN-Index và VN30 phản ánh chung xu hướng này.', { known }))
      .toEqual({ ok: true, reasons: [] });
  });
  it('does not refuse ordinary explanation wording', () => {
    expect(checkGeneral('Quỹ ETF theo đuổi mục tiêu mô phỏng một chỉ số; người phát hành trái phiếu cam kết trả lãi; cổ đông hiện tại bị pha loãng; đây là cơ hội để hiểu dòng tiền; lợi nhuận không chắc chắn.', { known }))
      .toEqual({ ok: true, reasons: [] });
  });
  it('refuses numbers, tickers we track, advice, promises, targets and "today"', () => {
    expect(checkGeneral('Lạm phát năm nay khoảng 4%.', { known }).reasons).toContain('number');
    expect(checkGeneral('Ví dụ như FPT có biên lợi nhuận tốt.', { known }).reasons).toContain('ticker');
    expect(checkGeneral('Bạn nên mua cổ phiếu phòng thủ.', { known }).reasons).toContain('meaning:advice');
    expect(checkGeneral('Vàng chắc chắn sẽ giữ giá.', { known }).reasons).toContain('meaning:guarantee');
    expect(checkGeneral('Giá mục tiêu thường được đặt cao hơn.', { known }).reasons).toContain('meaning:target_price');
    expect(checkGeneral('Hôm nay thị trường đang giảm.', { known }).reasons).toContain('meaning:time');
  });
  it('only the question goes to the model', () => {
    const messages = generalMessages('Trái phiếu khác cổ phiếu ở điểm nào?');
    expect(messages[1].content).toBe('Câu hỏi: "Trái phiếu khác cổ phiếu ở điểm nào?"');
  });
  it('parts: labelled explanation, "needs data", out of scope, refused text, switched off', async () => {
    const part = (out) => generalPart({ general: async () => out, question: 'q', known });
    const ok = await part({ kind: 'explanation', text: 'Trái phiếu là công cụ nợ, cổ phiếu là phần sở hữu.' });
    expect(ok).toMatchObject({ status: 'served' });
    expect(ok.line).toBe(`Trái phiếu là công cụ nợ, cổ phiếu là phần sở hữu.\n(${GENERAL_LABEL})`);
    expect(await part({ kind: 'needs_data', text: '' })).toMatchObject({ status: 'missing', reasonCode: 'needs_data' });
    expect(await part({ kind: 'out_of_scope', text: '' })).toMatchObject({ status: 'unanswered', reasonCode: 'out_of_scope' });
    expect(await part({ kind: 'explanation', text: 'Lạm phát 4% thì nên mua vàng.' })).toMatchObject({ status: 'unavailable', reasonCode: 'check:number+meaning:advice' });
    expect(await part({ kind: 'error', reason: 'timeout' })).toMatchObject({ status: 'unavailable', reasonCode: 'timeout' });
    expect(await generalPart({ general: null, question: 'q', known })).toMatchObject({ status: 'unavailable', reasonCode: 'disabled' });
  });
});
