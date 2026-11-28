// Approved FAQ and method texts. An entry is served only once a person has approved it; staging may show drafts, labelled.
import { BAND_NOTE } from './forecast-cards.js';

export const FAQ = [{
  id: 'band-80',
  title: 'Dải giá dự báo',
  topic: /\b(dai gia|dai du bao|khoang du bao|khoang gia du bao|dai 80)\b/,
  text: 'Dải giá dự báo là khoảng ước lượng cho giá đóng cửa sau 2 hoặc 5 phiên giao dịch, tính theo phần trăm so với giá đóng cửa của phiên dữ liệu. '
    + `${BAND_NOTE} Mô hình ước lượng giá có thể đi xa bao nhiêu, không dự báo chiều tăng giảm. `
    + 'Mức biến động (thấp, bình thường, cao) được xếp theo lịch sử của chính mã, nên không dùng để so giữa hai mã.',
  approvedBy: null, // draft: the project owner approves it
  updatedAt: '2026-11-28',
}];

const ASKS_MEANING = /\b(la gi|nghia la|nghia gi|y nghia|giai thich|hieu the nao)\b/;

export function findFaq(norm) {
  if (!ASKS_MEANING.test(norm) || /\b(vi sao|tai sao)\b/.test(norm)) return null;
  return FAQ.find((entry) => entry.topic.test(norm)) ?? null;
}

export function answerFaq(entry, { allowDrafts }) {
  if (!entry.approvedBy && !allowDrafts) return { served: false, text: 'Hệ thống chưa có nội dung đã duyệt cho câu hỏi này.', citation: null };
  return { served: true, text: entry.approvedBy ? entry.text : `[Bản nháp chưa duyệt] ${entry.text}`,
    citation: { type: 'faq', label: `FAQ: ${entry.title}`, ref: `faq:${entry.id}` } };
}
