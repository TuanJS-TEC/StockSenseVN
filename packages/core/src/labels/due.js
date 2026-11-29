// Due-date label of a forecast card, from the target the API serves (web and mobile show the same words).
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' });

export function dueLabel(target) {
  if (target?.status === 'confirmed' && target.date) return `Đáo hạn ${day(target.date)}`;
  if (target?.status === 'symbol_exception') return 'Đáo hạn chưa xác định (mã tạm ngừng giao dịch trong kỳ)';
  return target?.firstUnknownDate ? `Đáo hạn chưa xác nhận (lịch từ ${day(target.firstUnknownDate)})` : 'Đáo hạn chưa xác nhận';
}
