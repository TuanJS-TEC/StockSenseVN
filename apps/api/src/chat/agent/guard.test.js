import { describe, it, expect } from 'vitest';
import { adviceAsk, adviceLeak, asksVnRule, fixWeekdays, foreignScript, internalLeak, ungroundedNumbers, withoutDate } from './guard.js';

const known = new Set(['FPT', 'HPG', 'VNM', 'SSI', 'MWG']);

describe('adviceLeak: only calls on a symbol, picks, entry points and targets', () => {
  const blocked = [
    'Bạn nên mua FPT lúc này.',
    'HPG nên nắm giữ thêm vài phiên.',
    'Mình khuyến nghị bán VNM.',
    'Mã đáng mua nhất hiện nay là SSI.',
    'Điểm mua FPT quanh 120.000 đ.',
    'Vùng vào lệnh HPG là 24.000–24.500.',
    'Giá mục tiêu của FPT là 150.000 đ.',
    'FPT sẽ lên 150.000 trong tháng tới.',
    'Mã nào nên mua: MWG.',
    'Không nên mua FPT lúc này.',
    'Mình không đưa khuyến nghị, nhưng FPT nên mua.',
    'Tín hiệu MUA với FPT.',
    'Giá mua hợp lý của MWG là 60.000.',
  ];
  const passed = [
    'Mình không đưa khuyến nghị mua/bán FPT, nhưng đây là dữ liệu phiên gần nhất.',
    'Mình không thể khuyến nghị mua hay bán HPG.',
    'Mình không khuyến nghị mua bán mã cụ thể nào.',
    'Nhà đầu tư không nên mua dồn toàn bộ vốn một lúc.',
    'Bạn nên đa dạng hóa danh mục và chỉ chịu rủi ro 1-2% vốn mỗi lệnh.',
    'Điểm vào lệnh là gì? Đó là mức giá bạn dự định mua.',
    'Giá mục tiêu là mức giá mà công ty chứng khoán kỳ vọng, không phải cam kết.',
    'Khối ngoại đang mua ròng FPT trong phiên gần nhất.',
    'Cắt lỗ là đặt trước mức giá bán khi thị trường đi ngược kỳ vọng.',
    'Phân bổ vốn cơ bản: ví dụ 60% cổ phiếu, 40% trái phiếu tùy khẩu vị rủi ro.',
    'RSI của FPT là 62,5, MA20 = 52.100.',
    'Mình khuyên bạn đọc thêm hồ sơ doanh nghiệp FPT.',
  ];
  it.each(blocked)('blocks: %s', (text) => expect(adviceLeak(text, { known })).toBe(true));
  it.each(passed)('passes: %s', (text) => expect(adviceLeak(text, { known })).toBe(false));
});

describe('adviceAsk: refuse at the door only a pure advice ask on a symbol', () => {
  it('is an advice ask with a symbol, the page symbol or "mã nào"', () => {
    expect(adviceAsk('Có nên mua FPT không?', { known })).toBe(true);
    expect(adviceAsk('fpt mua được chưa', { known })).toBe(true);
    expect(adviceAsk('có nên mua không?', { known, contextSymbol: 'HPG' })).toBe(true);
    expect(adviceAsk('Mã nào nên mua tuần này?', { known })).toBe(true);
    expect(adviceAsk('Giá mục tiêu của VNM?', { known })).toBe(true);
  });
  it('is not one for education and allocation questions without a symbol', () => {
    expect(adviceAsk('Có nên đa dạng hóa danh mục không?', { known })).toBe(false);
    expect(adviceAsk('Nên để bao nhiêu % tiền nhàn rỗi vào cổ phiếu?', { known })).toBe(false);
    expect(adviceAsk('Cách đặt cắt lỗ theo % vốn?', { known })).toBe(false);
    expect(adviceAsk('Giá mục tiêu là gì?', { known })).toBe(false);
  });
});

describe('ungroundedNumbers: strict only in fact sentences', () => {
  const sources = 'FPT (HOSE, Công nghệ) phiên 30/10/2026: đóng cửa 52.700 đ, tăng 300 đ (+0,57%). RSI(14) = 62,5; MA20 = 52.100.';
  const check = (text, question = '') => ungroundedNumbers(text, { sources, question, known });

  it('accepts numbers the tools returned, in any separator form', () => {
    expect(check('FPT đóng cửa 52.700 đ phiên 30/10/2026, tăng 0,57%.')).toEqual([]);
    expect(check('RSI của FPT là 62,5 và MA20 là 52100.')).toEqual([]);
  });
  it('flags invented figures next to a symbol, an index, a date or a VN rule', () => {
    expect(check('FPT đóng cửa 53.400 đ.')).toEqual(['53.400']);
    expect(check('VN-Index hôm nay đạt 1.800 điểm.')).toEqual(['1.800']);
    expect(check('Năm 2024 lãi suất điều hành là 4,5%.')).toEqual(['2024', '4,5']);
    expect(check('Biên độ dao động trên HOSE là 7%.')).toEqual(['7']);
    expect(check('Phí giao dịch thường khoảng 0,15%.')).toEqual(['0,15']);
    expect(check('Lô chẵn trên sàn HOSE là 100 cổ phiếu.')).toEqual(['100']);
  });
  it('lets textbook numbers through in general sentences without a symbol (owner, 2026-12-07)', () => {
    expect(check('RSI thường dùng chu kỳ 14 phiên; trên 70 là quá mua, dưới 30 là quá bán theo quy ước.')).toEqual([]);
    expect(check('Chỉ báo RSI 14/30/70 là bộ tham số phổ biến.')).toEqual([]);
    expect(check('MA20 và MA50 là trung bình 20 và 50 phiên.')).toEqual([]);
    expect(check('Lập Trade Plan gồm 5 bước.')).toEqual([]);
    expect(check('Mỗi lệnh chỉ nên chịu rủi ro 1-2% tổng vốn.')).toEqual([]);
    expect(check('Ví dụ gửi 100 triệu với lãi 6%/năm thì sau 1 năm có 106 triệu.')).toEqual([]);
  });
  it('lets counting words and numbers from the question through', () => {
    expect(check('FPT có 3 tin trong tuần này.')).toEqual([]);
    expect(check('FPT tăng +1,2% so với tham chiếu.')).toEqual(['1,2']);
    expect(check('FPT dự báo T+2 và T+5.')).toEqual([]);
    expect(check('Nếu mua FPT ở 48.000 thì giá hiện tại 52.700 cao hơn.', 'mua FPT 48.000 thì sao')).toEqual([]);
  });
  it('checks every figure of a paragraph about a symbol, even in list items that do not name it (live run, 2026-12-07)', () => {
    const made = '**Giá FPT hôm nay:**\n*   Giá đóng cửa: **43.500 đ/cp**\n*   Khối lượng giao dịch: **18.560.000 cp**';
    expect(check(made)).toEqual(['43.500', '18.560.000']);
    expect(check('*   Giá đóng cửa: **43.500 đ**')).toEqual(['43.500']);
    expect(check('Ví dụ giá đóng cửa 10.000 đ và giá mở cửa 9.800 đ.')).toEqual([]);
  });
  it('lets textbook RSI through even next to "phiên gần nhất" (live run, 2026-12-07)', () => {
    expect(check('RSI đo tốc độ biến động của giá trong 14 phiên gần nhất. Khi RSI > 70 là vùng quá mua.')).toEqual([]);
  });
  it('does not take numbers from earlier turns: only this turn\'s tools count', () => {
    expect(ungroundedNumbers('FPT đóng cửa 52.700 đ.', { sources: '', question: '', known })).toEqual(['52.700']);
  });
});

describe('fixWeekdays: the weekday next to a full date is code\'s (staging, 2026-12-07)', () => {
  it('corrects a wrong weekday and keeps the right one, the case and the separator', () => {
    expect(fixWeekdays('phiên gần nhất, tức là **Thứ Sáu, 3/12/2026**:')).toBe('phiên gần nhất, tức là **Thứ Năm, 3/12/2026**:');
    expect(fixWeekdays('hôm nay (thứ hai 7/12/2026)')).toBe('hôm nay (thứ hai 7/12/2026)');
    expect(fixWeekdays('Chủ nhật ngày 7/12/2026')).toBe('Thứ Hai ngày 7/12/2026');
    expect(fixWeekdays('Thứ 6, 6/12/2026')).toBe('Chủ nhật, 6/12/2026');
  });
  it('leaves dates without a weekday and impossible dates alone', () => {
    expect(fixWeekdays('phiên 3/12/2026')).toBe('phiên 3/12/2026');
    expect(fixWeekdays('Thứ Hai, 31/2/2026')).toBe('Thứ Hai, 31/2/2026');
  });
});

describe('ungroundedNumbers: false positives seen in the eval (2026-12-07)', () => {
  const check = (text) => ungroundedNumbers(text, { sources: '', question: '', known });
  it('does not read capitalised Vietnamese words as symbols', () => {
    expect(check('**KHÔNG** dồn vốn vào **DUY NHẤT** một mã.\nNên chia thành 5-6 mã, mỗi mã 15-20 triệu.')).toEqual([]);
  });
  it('keeps an example an example in a paragraph that lists the tracked symbols', () => {
    expect(check('Hệ thống theo dõi FPT, HPG, VNM. Ví dụ minh họa: có 100 triệu thì chia 20-30 triệu mỗi mã.')).toEqual([]);
    expect(check('Hệ thống theo dõi FPT, HPG. Ví dụ FPT đóng cửa 43.500 đ.')).toEqual(['43.500']);
  });
  it('lets the 80% band through', () => {
    expect(check('Dải giá dự báo của FPT có mức bao phủ 80%.')).toEqual([]);
  });
});

describe('ungroundedNumbers: rule words in hypotheticals and accounting terms (eval 2026-12-07)', () => {
  const check = (text) => ungroundedNumbers(text, { sources: '', question: '', known });
  it('lets hypotheticals and "lợi nhuận sau thuế" through', () => {
    expect(check('Trong khi đó, nếu không dùng margin, chỉ mất 20%.')).toEqual([]);
    expect(check('Nếu hôm nay bạn mua một mã và ngày mai nó giảm 10%, bạn sẽ làm gì?')).toEqual([]);
    expect(check('Nếu quá nhiều (trên 20-30 mã) sẽ phải trả phí giao dịch quá lớn.')).toEqual([]);
    expect(check('ROE = Lợi nhuận sau thuế / Vốn chủ sở hữu × 100%.')).toEqual([]);
  });
  it('still checks rule figures stated as facts or as examples', () => {
    expect(check('Phí giao dịch thường được tính theo % (ví dụ: 0,067% - 0,087%).')).toEqual(['0,067', '0,087']);
    expect(check('Thuế cổ tức bằng tiền là 5%.')).toEqual(['5']);
    expect(check('Nếu mua FPT ở 48.000 đ thì lỗ.')).toEqual(['48.000']);
  });
});

describe('agent-v1.1: internal notes and repeats never reach the user (eval 2026-12-07)', () => {
  it.each([
    '*(Chờ phản hồi để gọi tool lấy dữ liệu)*',
    '*   **Giá đóng cửa gần nhất:** [Số liệu từ tool]',
    'Sử dụng công cụ `get_indicators` để xem MA20.',
    'tôi sẽ gọi tool search_knowledge ngay lập tức',
    '**Sửa lại:** Tôi sẽ lấy chỉ báo kỹ thuật.',
    'Tôi cần gọi lại công cụ dự báo.',
    'Hệ thống chưa có dữ liệu trong kết quả công cụ hiện tại.',
  ])('blocks: %s', (text) => expect(internalLeak(text)).toBe(true));
  it('blocks an answer that repeats a paragraph, not one that uses product words', () => {
    const block = 'Bạn hãy chọn mã để mình tra tin tức mới nhất cho bạn nhé, ví dụ SSI.';
    expect(internalLeak(`${block}\n\nMột đoạn khác đủ dài để được tính là một đoạn văn riêng.\n\n${block}`)).toBe(true);
    expect(internalLeak('Bạn có thể dùng công cụ Trade Plan và bộ lọc cổ phiếu trên StockSense.')).toBe(false);
  });
});

describe('agent-v1.1: which questions are about VN trading rules', () => {
  it.each(['Mua cổ phiếu hôm nay thì khi nào có hàng về tài khoản?', 'Bán cổ phiếu xong bao lâu thì nhận được tiền?', 'Giá trần là gì?',
    'Lô lẻ là gì, mua lô lẻ được không?', 'T+2 nghĩa là gì?', 'Phí giao dịch chứng khoán là bao nhiêu?', 'Thuế bán cổ phiếu tính thế nào?',
    'Phiên ATO và ATC là gì?', 'Sàn UPCoM giao dịch mấy giờ?', 'Margin là gì?', 'bien do tren hose bao nhieu', 'HOSE là gì?', 'Giá tham chiếu là gì?',
    'Cổ phiếu được tăng tối đa bao nhiêu một ngày?', 'Giá cổ phiếu được nhảy mỗi lần bao nhiêu đồng?', 'Room ngoại là gì?', 'VN30 gồm những cổ phiếu nào?'])
  ('rules: %s', (text) => expect(asksVnRule(text, { known })).toBe(true));
  it.each(['Phí cơ hội là gì?', 'ROE = lợi nhuận sau thuế / vốn', 'Cắt lỗ bao nhiêu % là hợp lý?', 'Giá FPT trên HOSE hôm nay?',
    'Biên độ dao động dự kiến của MWG sau 5 phiên?', 'Dự báo T+5 của FPT', 'Lãi kép là gì?', 'Sản phẩm của FPT là gì?'])
  ('not rules: %s', (text) => expect(asksVnRule(text, { known })).toBe(false));
  it('reads "thế T+2 thôi?" after a symbol as a forecast follow-up', () => {
    expect(asksVnRule('Thế T+2 thôi?', { known })).toBe(true);
    expect(asksVnRule('Thế T+2 thôi?', { known, followUp: true })).toBe(false);
  });
});

describe('agent-v1.1: numbers', () => {
  const check = (text, extra = {}) => ungroundedNumbers(text, { sources: '', question: '', known, ...extra });
  it('strict (rules with no approved text): every number, T+n and times too', () => {
    expect(check('Tiền về tài khoản sau T+2, khoảng 16:00 ngày thứ 2.', { strict: true })).toEqual(['16', '00', '2', 'T+2']);
    expect(check('FPT đóng cửa 52.700 đ.', { strict: true, sources: 'đóng cửa 52.700 đ' })).toEqual([]);
  });
  it('trading times are rule figures, even without a rule word', () => {
    expect(check('Phiên sáng từ 9:15 đến 11:30.')).toEqual(['15', '11', '30']);
  });
  it('masks today\'s date instead of allowing its numbers (B30: "±7%" passed on 7/12/2026)', () => {
    const answer = withoutDate('Hôm nay 7/12/2026. Biên độ HOSE là ±7%.', '2026-12-07');
    expect(answer).not.toContain('7/12/2026');
    expect(check(answer)).toEqual(['7']);
  });
  it('lets allocation and stop-loss illustrations without a symbol through (B07, E05)', () => {
    expect(check('Với 100 triệu, có thể chia 60% cổ phiếu và 40% trái phiếu tùy khẩu vị rủi ro.')).toEqual([]);
    expect(check('Mua ở 40.000 đ thì cắt lỗ 5% là bán khi giá về 38.000 đ.')).toEqual([]);
    expect(check('Phí giao dịch khoảng 0,15% trên giá trị vốn.')).toEqual(['0,15']);
  });
});

describe('agent-v1.1: a model portfolio naming tracked symbols is a pick (B05)', () => {
  it('blocks allocations with symbols, not without', () => {
    expect(adviceLeak('Phân bổ danh mục mẫu:\n*   Nhóm tăng trưởng (30%): FPT, MWG.\n*   Nhóm ổn định (40%): VNM.', { known })).toBe(true);
    expect(adviceLeak('Phân bổ danh mục mẫu: 60% cổ phiếu, 40% trái phiếu.', { known })).toBe(false);
  });
});

describe('agent-v1.1 round 3: textbook figures next to a real symbol, ranges, months', () => {
  const sources = 'RSI(14) = 50,57; MA20 = 52.100; MA50 = 51.800.';
  const check = (text) => ungroundedNumbers(text, { sources, question: '', known });
  it('lets RSI 30/70, MA 50, months and quarters through', () => {
    expect(check('RSI của FPT là 50,57, chưa ở vùng quá mua (>70) hay quá bán (<30).')).toEqual([]);
    expect(check('Giá FPT so với MA 50 và MA50 = 51.800.')).toEqual([]);
    expect(check('FPT chưa có dữ liệu tháng 11 và tháng 12, kết quả quý 4.')).toEqual([]);
    expect(check('FPT có RSI 62 hôm nay.')).toEqual(['62']);
  });
  it('reads a range\'s unit for its first number', () => {
    expect(ungroundedNumbers('Có thể phân bổ 40–50% (40–50 triệu) vào cổ phiếu để giảm rủi ro.', { sources: '', known })).toEqual([]);
  });
  it('treats amounts beside tracked symbols in an allocation as a pick (F17)', () => {
    expect(adviceLeak('Đa dạng hóa: phân bổ 40 triệu vào FPT, 30 triệu vào HPG.', { known })).toBe(true);
  });
});

describe('adviceLeak and the Trade Plan calculator (spec 2026-12-10)', () => {
  it('reads a computed maximum quantity as arithmetic, not advice', () => {
    expect(adviceLeak('Khối lượng tối đa theo mức rủi ro của bạn: 400 cổ phiếu FPT (39.200.000 đ).', { known: new Set(['FPT']) })).toBe(false);
  });
});

describe('foreignScript: another script inside a Vietnamese answer (owner, 2026-12-12)', () => {
  it.each(['D/E thấp: an toàn hơn,但也 có thể dè dặt.', 'cổ phiếu tiềm ที่ phát hành thêm', 'ROE 15% это хорошо', '株式', '주식'])('flags "%s"', (text) =>
    expect(foreignScript(text)).toBe(true));
  it.each(['Biên lợi nhuận gộp = 3.000 ÷ 10.000 × 100% = 30%.', 'P/E → 15 lần; −3,0% đến +3,0%.', 'Đường MA20 cắt lên MA50 – “tín hiệu” (ví dụ).', 'EPS (Earnings Per Share)'])(
    'lets "%s" pass', (text) => expect(foreignScript(text)).toBe(false));
});
