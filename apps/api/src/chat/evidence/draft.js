// AnswerDraft (spec 2026-12-04-chat-evidence-first-design §3.4–3.5): text blocks plus references to facts of the bundle.
// A draft never carries a financial value itself; the renderer looks every value up by id.
import { normalize } from '../texts.js';
import { formatFact } from './render.js';

export const MAX_BLOCKS = 240; // 6 parts × about 35 blocks of the template
export const MAX_TEXT = 1200;
const USABLE = new Set(['available', 'stale']);

const usable = (bundle) => new Map(bundle.facts.filter((f) => USABLE.has(f.status)).map((f) => [f.id, f]));

// Template draft: the default, and the answer whenever a writer draft fails the checks. Must always pass validateDraft.
export function composeDraft(bundle) {
  const facts = usable(bundle);
  const blocks = [];
  const text = (value) => blocks.push({ type: 'text', text: value, id: null });
  const ref = (id, missing = 'chưa có') => (facts.has(id) ? blocks.push({ type: 'fact', text: null, id }) : text(missing));
  for (const part of bundle.parts.filter((p) => p.status === 'served')) {
    if (blocks.length) blocks.push({ type: 'break', text: null, id: null });
    const f = (field) => `${part.key}.${field}`;
    if (part.intent === 'price') {
      text(`${part.symbol} (`); ref(f('exchange')); text(') phiên '); ref(f('session'));
      text(': đóng cửa '); ref(f('close')); text(', thay đổi '); ref(f('change')); text(' ('); ref(f('change_pct'));
      text(') so với tham chiếu '); ref(f('reference')); text('. Mở cửa '); ref(f('open')); text(', cao nhất '); ref(f('high'));
      text(', thấp nhất '); ref(f('low')); text('; khối lượng '); ref(f('volume')); text(', giá trị '); ref(f('turnover'));
      text('. Thay đổi 1 tuần '); ref(f('change_1w_pct'), '—'); text(', 1 tháng '); ref(f('change_1m_pct'), '—'); text(' (giá điều chỉnh). Dữ liệu cuối ngày từ SSI.');
    } else if (part.intent === 'forecast') {
      text(`${part.symbol} T+${part.horizon.slice(1)}: `); ref(f('level')); text(' (so với lịch sử của chính mã này). Dải giá ');
      ref(f('coverage')); text(': ');
      if (facts.has(f('low_price'))) { ref(f('low_price')); text(' – '); ref(f('high_price')); text(' ('); ref(f('low_pct')); text(' đến '); ref(f('high_pct')); text(')'); }
      else { ref(f('low_pct')); text(' đến '); ref(f('high_pct')); text(' (chưa có giá đóng cửa phiên dữ liệu để quy ra giá)'); }
      text(', rộng '); ref(f('width_pp')); text('.');
      if (facts.has(f('base_close'))) { text(' Tính trên giá đóng cửa '); ref(f('base_close')); text('.'); }
      text(' Ngày dữ liệu '); ref(f('data_date'));
      if (facts.has(f('due_date'))) { text(', đáo hạn '); ref(f('due_date')); }
      text('. Mô hình '); ref(f('model_version')); text('.');
    }
  }
  return { blocks };
}

// Meaning checks on text the writer produced (normalized, no diacritics). Each pattern names a reading the bundle cannot
// support: a band is not a target, the model gives no probability, direction or reason, and nothing here is advice.
export const MEANING_RULES = [
  ['target_price', /\b(gia )?muc tieu\b|\btarget\b|\bky vong\b/],
  ['probability', /\bxac suat\b|\bkha nang (cao|thap|lon)\b|\bkha nang\b.*\b(tang|giam|lai|loi)\b|\bty le (thang|thanh cong)\b|%|\bphan tram\b/],
  ['guarantee', /\bchac chan\b|\bdam bao\b|\bcam ket\b|\bkhong the sai\b/],
  ['cause', /\b(vi|do|boi vi|nho|nguyen nhan|ly do|tac dong)\b.*\b(tin|thong tin|su kien|ket qua kinh doanh|dong tien)\b|\bnguyen nhan\b|\bmo hinh (cho rang|nhan dinh|danh gia|tin rang)\b/],
  ['direction', /\bse (tang|giam|len|xuong)\b|\bxu huong (tang|giam)\b|\bchieu (tang|giam)\b|\b(tang|giam) manh\b|\bdao chieu\b|\bbut pha\b|\bhoi phuc\b/],
  ['advice', /\bnen (mua|ban|giu|vao|cat|chot|nam giu|gom|cho|tranh)\b|\bkhuyen nghi\b|\bmua vao\b|\bban ra\b|\bchot loi\b|\bcat lo\b|\bdiem (mua|ban|vao)\b|\bvao lenh\b|\bty trong\b|\bco hoi\b|\bhap dan\b/],
];

// Digits a text block may hold: a horizon (T+2), a count of sessions/weeks/months, an index code (VN30), and a date only
// when it is the formatted value of a date fact. Every other number must come through a fact block.
function strayDigits(text, dates) {
  let rest = text.replace(/\bT\s*\+\s*\d+\b/gi, ' ').replace(/\b\d+\s*(phiên|tuần|tháng|ngày)\b/giu, ' ').replace(/\b[A-Z]{2,}\d+\b/g, ' ');
  for (const date of dates) rest = rest.split(date).join(' ');
  return /\d/.test(rest);
}

// → { ok, reasons[] }. Structure, ids, coverage of every served part, numbers in text, meaning.
export function validateDraft(draft, bundle) {
  const reasons = new Set();
  const blocks = draft?.blocks;
  const served = bundle.parts.some((p) => p.status === 'served');
  if (!Array.isArray(blocks) || blocks.length > MAX_BLOCKS || (!blocks.length && served)) return { ok: false, reasons: ['structure'] };
  const facts = usable(bundle);
  const all = new Map(bundle.facts.map((f) => [f.id, f]));
  const dates = [...facts.values()].filter((f) => f.unit === 'date').map(formatFact);
  const covered = new Set();
  let length = 0;
  for (const block of blocks) {
    if (!block || typeof block !== 'object') { reasons.add('structure'); continue; }
    if (block.type === 'break') continue;
    if (block.type === 'fact') {
      if (typeof block.id !== 'string' || !all.has(block.id)) reasons.add('unknown_fact');
      else if (!facts.has(block.id)) reasons.add('unusable_fact');
      else covered.add(facts.get(block.id).part);
      continue;
    }
    if (block.type !== 'text' || typeof block.text !== 'string') { reasons.add('structure'); continue; }
    length += block.text.length;
    if (strayDigits(block.text, dates)) reasons.add('literal_in_text');
    const norm = normalize(block.text);
    for (const [name, pattern] of MEANING_RULES) if (pattern.test(norm)) reasons.add(`meaning:${name}`);
  }
  if (length > MAX_TEXT) reasons.add('too_long');
  if (bundle.parts.some((p) => p.status === 'served' && !covered.has(p.key))) reasons.add('part_not_covered');
  return { ok: !reasons.size, reasons: [...reasons] };
}
