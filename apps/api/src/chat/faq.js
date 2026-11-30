// FAQ and method texts (spec 2026-11-30 §4). An entry is served only once a person has approved it; staging may show
// drafts, labelled. Keywords are written without accents, so questions with and without accents find the same entry.
import { BAND_NOTE } from './forecast-cards.js';

export const FAQ = [{
  id: 'band-80',
  topic: 'band',
  title: 'Dải giá dự báo',
  keywords: ['dai gia', 'dai du bao', 'khoang du bao', 'khoang gia du bao', 'dai 80', '80%'],
  text: 'Dải giá dự báo là khoảng ước lượng cho giá đóng cửa sau 2 hoặc 5 phiên giao dịch, tính theo phần trăm so với giá đóng cửa của phiên dữ liệu. '
    + `${BAND_NOTE} Mô hình ước lượng giá có thể đi xa bao nhiêu, không dự báo chiều tăng giảm. `
    + 'Mức biến động (thấp, bình thường, cao) được xếp theo lịch sử của chính mã, nên không dùng để so giữa hai mã.',
  version: 1,
  sources: [], // public pages the entry may link to; set when it is approved
  approvedBy: 'owner', // approved by the project owner 2026-11-30; a text change needs a new version and approval
  updatedAt: '2026-11-28',
}, {
  id: 'volatility-level',
  topic: 'volatility',
  title: 'Mức biến động',
  keywords: ['muc bien dong', 'bien dong cao', 'bien dong thap', 'bien dong binh thuong'],
  text: 'Mức biến động (thấp, bình thường, cao) cho biết độ dao động mô hình dự kiến cho một mã ở kỳ hạn T+2 hoặc T+5, so với chính mã đó '
    + 'trong khoảng 250 phiên gần nhất. Vì so với lịch sử của chính mã, mức này không dùng để so hai mã với nhau và không phải tín hiệu tăng hay giảm; '
    + 'muốn so hai mã thì xem độ rộng dải giá.',
  version: 1,
  sources: [],
  approvedBy: 'owner',
  updatedAt: '2026-11-30',
}, {
  id: 'coverage-v1',
  topic: 'coverage',
  title: 'Độ phủ thực tế của dải (rangecast-v1)',
  keywords: ['do phu thuc te', 'do phu', 'ty le bao phu', 'bao phu thuc te', 'coverage'],
  text: 'Kết quả đo trên rangecast-v1: với các phiên dự báo 12–25/11/2026 và giá đóng cửa đến 27/11, giá đóng cửa sau h phiên nằm trong dải '
    + 'ở T+2 là 78/105 lần (74,3%), ở T+5 là 34/60 lần (56,7%). Cách tính: lợi suất giá đóng cửa sau h phiên so với dải đã đẩy lên web, '
    + 'gồm cả đợt đẩy muộn. Dải được thiết kế với mức bao phủ mục tiêu 80%; số trên là quan sát trên một mẫu nhỏ, không bảo đảm cho dự báo sau. '
    + 'Không dùng để mô tả rangecast-v2.',
  version: 1,
  sources: [],
  approvedBy: 'owner',
  updatedAt: '2026-11-30',
}, {
  id: 'no-direction',
  topic: 'direction',
  title: 'Vì sao không dự báo tăng hay giảm',
  keywords: ['khong du bao tang giam', 'du bao tang giam', 'tang giam', 'tang hay giam', 'chieu tang giam'],
  text: 'Mô hình hiện tại chỉ ước lượng giá có thể đi xa bao nhiêu sau 2 hoặc 5 phiên, dưới dạng một dải giá; nó không dự báo chiều tăng hay giảm. '
    + 'Vì vậy hệ thống không hiện nhãn Tăng/Đi ngang/Giảm hay xác suất, độ tin cậy cho từng hướng.',
  version: 1,
  sources: [],
  approvedBy: 'owner',
  updatedAt: '2026-11-30',
  answersWhy: true,
}];
for (const entry of FAQ) {
  entry.pattern = new RegExp(`(?<![a-z0-9])(${entry.keywords.map((k) => k.replace(/[+%]/g, (c) => `\\${c}`)).join('|')})(?![a-z0-9%])`, 'g');
  Object.defineProperty(entry, 'pattern', { enumerable: false });
  Object.defineProperty(entry, 'answersWhy', { enumerable: false, value: Boolean(entry.answersWhy) });
}

const ASKS_MEANING = /\b(la gi|nghia la|nghia gi|y nghia|giai thich|hieu the nao|la bao nhieu)\b/;
const WHY = /\b(vi sao|tai sao)\b/;

// The entry whose keywords match most, or the choice when entries of different topics tie. Only for "what does X mean"
// questions; "why" questions only reach entries written to answer one.
export function findFaq(norm) {
  const why = WHY.test(norm);
  if (!why && !ASKS_MEANING.test(norm)) return null;
  const scored = FAQ.filter((entry) => !why || entry.answersWhy)
    .map((entry) => ({ entry, score: new Set(norm.match(entry.pattern) ?? []).size })).filter(({ score }) => score > 0);
  if (!scored.length) return null;
  const top = Math.max(...scored.map(({ score }) => score));
  const best = scored.filter(({ score }) => score === top).map(({ entry }) => entry);
  return new Set(best.map((entry) => entry.topic)).size > 1 ? { kind: 'choose', entries: best } : { kind: 'match', entry: best[0] };
}

export const servable = (entry, { allowDrafts }) => Boolean(entry.approvedBy) || allowDrafts;

export function answerFaq(entry, { allowDrafts }) {
  if (!servable(entry, { allowDrafts })) return { served: false, text: 'Hệ thống chưa có nội dung đã duyệt cho câu hỏi này.', citation: null };
  return { served: true, text: entry.approvedBy ? entry.text : `[Bản nháp chưa duyệt] ${entry.text}`,
    citation: { type: 'faq', label: `FAQ: ${entry.title}`, ref: `faq:${entry.id}@${entry.version}` } };
}
