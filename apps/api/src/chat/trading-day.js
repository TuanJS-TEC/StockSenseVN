// "What day is it, can I trade today?" answered from the exchange calendar the app already holds. The system has no
// table of session hours, so it never says whether orders are matching right now; the only clock rule it applies is its
// own 14:45 order cut-off (BR-M16-02).
import { addTradingSessions, dayStatus } from '@stocksense/core/calendar';
import { ORDER_CUTOFF_MINUTES, vnDate } from '@stocksense/core/settlement';
import { vnMinutes } from '@stocksense/core/session-band';

const ASKS_WEEKDAY = /\bthu may\b|\bhom nay (la )?ngay (may|bao nhieu|gi)\b|\bngay may roi\b|\bhom nay la (ngay )?\d{1,2}\/\d{1,2}\b/;
const ASKS_OPEN = /\b(giao dich duoc|co the giao dich|duoc giao dich|co giao dich|mo cua|dong cua chua|nghi giao dich|co nghi|nghi le|co phien|hoat dong)\b/;
const WHEN_OR_MARKET = /\b(hom nay|bay gio|hien tai|ngay mai|mai|hom qua|thi truong|san|cuoi tuan|chu nhat|thu (hai|ba|tu|nam|sau|bay|[2-7])|ngay \d+|tuan (nay|sau|toi)|tet)\b/;
// Prices, turnover and the user's own records also say "mở cửa" or "giao dịch".
const NOT_CALENDAR = /\b(gia|khoi luong|nhat ky|journal|danh muc|portfolio|ke hoach|trade plan|watchlist|khoi ngoai|la gi)\b/;
const TODAY = /\b(hom nay|bay gio|hien tai)\b/;
const TOMORROW = /\b(ngay mai|mai)\b/;
const OTHER_DATE = /\bhom qua\b|\bngay \d|\b\d{1,2}\/\d{1,2}\b|\btuan (sau|toi|truoc)\b|\bcuoi tuan\b|\bthang (\d|sau|toi)|\btet\b/;
// "hôm nay là 28/11 mà?" states today's date, it does not ask about another day.
const STATED_TODAY = /\bhom nay la (ngay )?\d{1,2}\/\d{1,2}(\/\d{2,4})?/g;
const NAMED_WEEKDAY = /\b(chu nhat|thu (hai|ba|tu|nam|sau|bay|[2-7]))\b/;
const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

// `norm` is normalize(question).
export function isTradingDayQuestion(norm) {
  if (NOT_CALENDAR.test(norm)) return false;
  return ASKS_WEEKDAY.test(norm) || (ASKS_OPEN.test(norm) && WHEN_OR_MARKET.test(norm));
}

const weekdayOf = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
const named = (iso) => `${WEEKDAYS[weekdayOf(iso)]}, ${new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' })}`;
const shift = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const UNKNOWN_DAY = 'StockSenseVN chưa có lịch giao dịch đã xác nhận cho ngày này, nên chưa thể kết luận có phiên.';

// Market-level answer: a symbol of its own may still be halted (symbol_session_exceptions).
function describeDay(offset, now, calendar) {
  const date = shift(vnDate(now), offset);
  const head = `${offset ? 'Ngày mai' : 'Hôm nay'} là ${named(date)}.`;
  const after = addTradingSessions(date, 1, calendar);
  const next = after.status === 'ok' ? after.date : null;
  const nextLine = next ? ` Phiên giao dịch tiếp theo: ${named(next)}.` : '';
  const status = dayStatus(date, calendar);
  if (status === 'closed') {
    return [0, 6].includes(weekdayOf(date)) ? `${head} Sàn không giao dịch vì là cuối tuần.${nextLine}`
      : `${head} Sàn không giao dịch: ${calendar.names?.[date] ?? 'ngày nghỉ theo lịch trong hệ thống'}.${nextLine}`;
  }
  if (status === 'unknown') return `${head} ${UNKNOWN_DAY}`;
  const open = `${head} Theo lịch thị trường đã xác nhận, đây là ngày có phiên giao dịch. Từng mã vẫn có thể bị tạm ngừng giao dịch riêng.`;
  if (offset) return open;
  if (vnMinutes(now) < ORDER_CUTOFF_MINUTES) {
    return `${open} Hiện chưa qua mốc 14:45 mà hệ thống dùng để tính lệnh cho phiên trong ngày. Hệ thống không có bảng giờ từng phiên nên không xác nhận được sàn có đang khớp lệnh ngay lúc này.`;
  }
  return `${open} Hiện đã qua mốc 14:45: theo quy tắc của hệ thống, lệnh đặt lúc này được tính cho ${next ? `phiên ${named(next)}` : 'phiên kế tiếp'}.`;
}

// Only today and tomorrow: another day asked is said to be unsupported, never answered with today's.
// `latest` is an optional line on the newest end-of-day data, shown before the closing note.
export function answerTradingDay({ norm: asked, now, calendar, latest = null }) {
  const norm = asked.replace(STATED_TODAY, 'hom nay');
  const today = TODAY.test(norm);
  const tomorrow = TOMORROW.test(norm);
  if (OTHER_DATE.test(norm) || (!today && !tomorrow && NAMED_WEEKDAY.test(norm))) return 'Mình chỉ trả lời được cho hôm nay và ngày mai.';
  const offsets = [...(today || !tomorrow ? [0] : []), ...(tomorrow ? [1] : [])];
  return [...offsets.map((offset) => describeDay(offset, now, calendar)), ...(latest ? [latest] : []),
    'Trả lời theo lịch giao dịch trong hệ thống (không gồm ngày nghỉ đột xuất chưa công bố) và không kiểm tra trạng thái tài khoản chứng khoán của bạn.'].join('\n\n');
}
