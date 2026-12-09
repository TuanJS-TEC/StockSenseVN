import { describe, it, expect } from 'vitest';
import { createChatAssistant, normalize } from './assistant.js';
import { answerTradingDay, isTradingDayQuestion } from './trading-day.js';

const CALENDAR = { days: ['2026-09-02', '2026-11-24', '2027-01-01'], names: { '2026-11-24': 'Ngày Văn hóa Việt Nam' },
  inferred: [], ranges: [{ from: '2026-01-01', to: '2026-12-31' }], version: 'test', exceptions: {} };
const UNKNOWN = 'StockSenseVN chưa có lịch giao dịch đã xác nhận cho ngày này, nên chưa thể kết luận có phiên.';
// `at` is Vietnam time.
const answer = (question, at, calendar = CALENDAR) => answerTradingDay({ norm: normalize(question), now: new Date(`${at}+07:00`), calendar });
const USER_QUESTION = 'Hôm nay là thứ mấy & tôi có thể giao dịch trong hôm nay không ?';

describe('today / tomorrow on the exchange calendar', () => {
  it('answers the reported question on a Saturday', () => {
    const text = answer(USER_QUESTION, '2026-11-28T13:54:00');
    for (const part of ['Hôm nay là Thứ Bảy, 28/11/2026', 'không giao dịch', 'cuối tuần', 'Phiên giao dịch tiếp theo: Thứ Hai, 30/11/2026', 'tài khoản chứng khoán']) expect(text).toContain(part);
  });
  it('names the holiday', () => {
    const text = answer('Hôm nay sàn có mở cửa không?', '2026-11-24T10:00:00');
    for (const part of ['Thứ Ba, 24/11/2026', 'Ngày Văn hóa Việt Nam', 'Thứ Tư, 25/11/2026']) expect(text).toContain(part);
  });
  it('answers for tomorrow', () => {
    const text = answer('Mai có nghỉ giao dịch không?', '2026-11-28T09:00:00');
    expect(text).toContain('Ngày mai là Chủ nhật, 29/11/2026');
    expect(text).toContain('không giao dịch');
    expect(text).not.toContain('Hôm nay là');
  });
  it('on a trading day, applies the 14:45 rule and never claims the market is open right now', () => {
    const before = answer(USER_QUESTION, '2026-11-30T10:00:00');
    expect(before).toContain('Thứ Hai, 30/11/2026');
    expect(before).toContain('Theo lịch thị trường đã xác nhận, đây là ngày có phiên giao dịch. Từng mã vẫn có thể bị tạm ngừng giao dịch riêng.');
    expect(before).toContain('chưa qua mốc 14:45');
    expect(before).toContain('không xác nhận được sàn có đang khớp lệnh');
    const after = answer(USER_QUESTION, '2026-11-30T15:00:00');
    expect(after).toContain('đã qua mốc 14:45');
    expect(after).toContain('Thứ Ba, 1/12/2026');
  });
  it('uses the Vietnam date, not the server one', () => {
    expect(answer('Hôm nay thứ mấy?', '2026-11-30T01:00:00')).toContain('Thứ Hai, 30/11/2026');
  });
  it('does not confirm a trading day for a year without a holiday list', () => {
    const text = answer(USER_QUESTION, '2028-03-06T10:00:00');
    expect(text).toContain(UNKNOWN);
    expect(text).not.toContain('ngày có phiên giao dịch');
    expect(answer(USER_QUESTION, '2028-03-04T10:00:00')).toContain('không giao dịch');
  });
  it.each(['Ngày 2/12 có giao dịch không?', 'Thứ hai tuần sau sàn có mở cửa không?', 'Hôm qua có giao dịch không?', 'Tết có nghỉ giao dịch không?', 'Thứ sáu có giao dịch không?'])(
    'never answers about today when another day is asked: "%s"', (question) => {
      const text = answer(question, '2026-11-28T13:54:00');
      expect(text).toBe('Mình chỉ trả lời được cho hôm nay và ngày mai.');
    });
  it.each([USER_QUESTION, 'Hôm nay là thứ mấy và có thể giao dịch trong hôm nay không ?', 'Hôm nay là ngày mấy?', 'Thị trường hôm nay có mở cửa không?',
    'Mai có nghỉ giao dịch không?', 'Hôm nay có giao dịch không?', 'hom nay co giao dich duoc khong'])('recognises "%s"', (question) => {
    expect(isTradingDayQuestion(normalize(question))).toBe(true);
  });
  it.each(['Giá mở cửa hôm nay', 'Giá trị giao dịch hôm nay', 'Khối lượng giao dịch hôm nay', 'Nhật ký giao dịch của tôi hôm nay', 'Tôi có giao dịch nào đang chờ?',
    'VN-Index hôm nay thế nào?', 'Thị trường hôm nay', 'Ngày giao dịch là gì?', 'Khối ngoại hôm nay giao dịch thế nào?', 'T+5 là gì?'])('leaves "%s" to the other routes', (question) => {
    expect(isTradingDayQuestion(normalize(question))).toBe(false);
  });
});

describe('the chat routes calendar questions', () => {
  const market = { board: async () => ({ items: [{ symbol: 'FPT', exchange: 'HOSE' }] }), calendar: async () => CALENDAR,
    prices: async () => ({ items: [] }), summary: async () => ({ indices: [] }) };
  const assistant = createChatAssistant({ market, now: () => new Date('2026-11-28T13:54:00+07:00') });
  const ask = (question, contextSymbol = null) => assistant.answer({ user: { id: 'a', role: 'investor' }, question, contextSymbol });

  it('cites the calendar, with or without a page symbol', async () => {
    for (const contextSymbol of [null, 'FPT']) {
      const reply = await ask(USER_QUESTION, contextSymbol);
      expect(reply).toMatchObject({ intent: 'trading_day', status: 'complete', citations: [{ type: 'calendar' }] });
      expect(reply.content).not.toContain('lấy từ trang đang xem');
    }
  });
  it('keeps advice refused and symbol questions on their symbol', async () => {
    expect((await ask('Hôm nay có nên giao dịch không?')).intent).toBe('advice_request');
    expect((await ask('Hôm nay FPT có giao dịch không?')).intent).toBe('clarify');
  });
});

describe('a day outside the confirmed calendar', () => {
  const only2027Holiday = { days: ['2027-01-01'], names: { '2027-01-01': 'Tết Dương lịch' }, inferred: [], ranges: [{ from: '2026-01-01', to: '2026-12-31' }], version: 'test', exceptions: {} };
  it('is not confirmed as a session, though a listed holiday stays closed', () => {
    const open = answer('Hôm nay có giao dịch không?', '2027-01-04T10:00:00', only2027Holiday);
    expect(open).toContain(UNKNOWN);
    expect(open).not.toContain('ngày có phiên giao dịch');
    expect(answer('Hôm nay có giao dịch không?', '2027-01-01T10:00:00', only2027Holiday)).toContain('Sàn không giao dịch');
  });
});
