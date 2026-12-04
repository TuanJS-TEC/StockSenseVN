// Fixed answer texts shared by the template answers and the evidence route.
export const NO_DATA = 'Hệ thống không có dữ liệu này.';
export const UNANSWERED = 'Câu hỏi còn phần mình chưa xử lý được; mình chỉ trả lời phần dữ liệu ở trên.';
export const DIRECTION_NOTE = 'Mô hình ước lượng giá có thể đi xa bao nhiêu, không dự báo chiều tăng giảm. Dự báo chỉ mang tính tham khảo, không phải khuyến nghị đầu tư.';

// Lowercase without Vietnamese diacritics, so "giá" and "gia" match the same patterns.
export function normalize(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
}
