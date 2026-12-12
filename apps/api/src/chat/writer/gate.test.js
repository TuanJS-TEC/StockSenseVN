import { describe, it, expect } from 'vitest';
import { writerGate, matchesVnRule } from './gate.js';
import { normalize } from '../policy.js';
import { createCoverageIndex } from '../../knowledge/index.js';

const known = new Set(['FPT', 'HPG', 'SSI', 'VNM', 'MWG']);
const coverage = createCoverageIndex({});
const general = [{ intent: 'general_question', symbol: null }];
const gate = (text, items = general, inStore = false) => writerGate({ items, text, norm: normalize(text), known, coverage, inStore });

describe('writer gate (spec 2026-12-05 §5.1, §5.0.1): only general questions with no symbol, rule or live figure', () => {
  it.each(['Lạm phát là gì?', 'Phí cơ hội là gì?', 'Chính sách thuế ảnh hưởng thế nào tới lạm phát?', 'Lãi suất thực là gì?', 'Trái phiếu khác cổ phiếu thế nào?',
    'Chi phí giao dịch ảnh hưởng thế nào đến lợi nhuận?', 'Bình quân giá (DCA) là gì?', 'NPV và IRR khác nhau thế nào?'])(
    'lets "%s" through', (text) => expect(gate(text)).toEqual({ ok: true }));
  it.each(['Giá trần là gì?', 'Bước giá trên HOSE?', 'Margin là gì?', 'Thuế chuyển nhượng cổ phiếu bao nhiêu?', 'Phí môi giới tính thế nào?',
    'Mua T+2 thì khi nào về tài khoản?', 'Biên độ dao động là gì?', 'RSI là gì?',
    // entries of 2026-12-11 (dividend, eps): the store answers them now, not the writer
    'Cổ tức là gì?', 'EPS là gì?'])(
    'sends the VN-rule or store question "%s" back to the store', (text) => expect(gate(text)).toEqual({ ok: false, reason: 'vn_rule' }));
  it.each(['Lãi kép của fpt?', 'P/E của XYZ là bao nhiêu?'])('refuses "%s", which names a ticker', (text) => expect(gate(text)).toEqual({ ok: false, reason: 'symbol' }));
  it('sends a term the rules glossary answers (R:R) to the store', () => expect(gate('R:R là gì?', general, true)).toEqual({ ok: false, reason: 'vn_rule' }));
  it.each(['Lãi suất giảm thì cổ phiếu ngân hàng sẽ lên phải không?', 'Vàng hay chứng khoán tốt hơn trong năm tới?', 'Gửi tiết kiệm hay mua trái phiếu doanh nghiệp lời hơn?',
    'Chiến lược nào giúp lãi chắc chắn mỗi tháng?', 'Bao giờ thì thị trường chứng khoán hồi phục?', 'Ngành nào đang có triển vọng nhất?', 'Có nên vay tiền để đầu tư không?',
    'Nên để bao nhiêu phần trăm tài sản vào cổ phiếu?', 'Nếu là bạn thì bạn sẽ đầu tư vào đâu?', 'Kênh đầu tư nào an toàn nhất?'])(
    'refuses the advice or forecast ask "%s"', (text) => expect(gate(text)).toEqual({ ok: false, reason: 'advice' }));
  it('refuses a part with a symbol', () => expect(gate('Lạm phát là gì?', [{ intent: 'general_question', symbol: 'FPT' }])).toEqual({ ok: false, reason: 'symbol' }));
  it.each(['Lãi suất hiện nay bao nhiêu?', 'Lạm phát năm nay thế nào?', 'Tin mới nhất về lãi suất?'])('refuses the live-figure ask "%s"', (text) =>
    expect(gate(text)).toEqual({ ok: false, reason: 'realtime' }));
  it('refuses a plan mixing a general question with anything else', () => {
    expect(gate('Dự báo FPT và lạm phát là gì?', [...general, { intent: 'forecast', symbol: 'FPT' }])).toEqual({ ok: false, reason: 'not_general' });
    expect(gate('Lạm phát là gì, có nên mua vàng?', [...general, { intent: 'advice', symbol: null }])).toEqual({ ok: false, reason: 'not_general' });
  });
  it('matchesVnRule reads phrases, not single words', () => {
    expect(matchesVnRule(normalize('Trên sàn HOSE, giá sàn được tính từ giá tham chiếu'))).toBe(true);
    expect(matchesVnRule(normalize('Thuế và phí làm giảm lợi nhuận; lãi suất trần của khoản vay'))).toBe(false);
  });
});
