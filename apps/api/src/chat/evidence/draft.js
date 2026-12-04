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
  for (const part of bundle.parts.filter((p) => p.status === 'served' && !p.factless)) {
    if (blocks.length) blocks.push({ type: 'break', text: null, id: null });
    const f = (field) => `${part.key}.${field}`;
    if (part.intent === 'portfolio') {
      text('Danh mục của bạn: '); ref(f('positions')); text(' mã đang nắm giữ, định giá theo giá đóng cửa từ phiên '); ref(f('first_session'), '—'); text(' đến phiên '); ref(f('last_session'), '—');
      text('. Giá trị thị trường '); ref(f('market_value')); text(', giá vốn '); ref(f('cost_basis')); text('; lãi/lỗ tạm tính tích lũy (chưa thực hiện) '); ref(f('unrealized_pnl'));
      text(', lãi/lỗ đã thực hiện '); ref(f('realized_pnl')); text('.');
    }
    if (part.intent === 'quote') {
      part.quoteTypes.forEach((type, i) => {
        const g = (field) => `${part.key}.${type}.${field}`;
        if (i) text('; ');
        ref(g('label'));
        if (part.topic === 'FX') { text(': mua tiền mặt '); ref(g('buy'), '—'); text(', mua chuyển khoản '); ref(g('transfer'), '—'); text(', bán '); ref(g('sell'), '—'); }
        else { text(': mua '); ref(g('buy')); text(', bán '); ref(g('sell')); }
        text(', cập nhật '); ref(g('updated'));
      });
      text('.');
      if (part.central) { text(' Tỷ giá trung tâm của Ngân hàng Nhà nước ngày '); ref(`${part.key}.SBV.central_date`); text(' (văn bản '); ref(`${part.key}.SBV.central_doc`); text('): '); ref(`${part.key}.SBV.central`); text('/USD.'); }
    }
    if (part.intent === 'rates') {
      text('Lãi suất liên ngân hàng VND phiên '); ref(f('rate_date')); text(': qua đêm '); ref(f('on_rate')); text(', kỳ hạn 1 tuần '); ref(f('w1_rate'), '—'); text('.');
    }
    if (part.intent === 'market') {
      part.indices.forEach((code, i) => {
        const g = (field) => `${part.key}.${code}.${field}`;
        if (i) text('; ');
        ref(g('label')); text(' phiên '); ref(g('session')); text(': '); ref(g('value')); text(' ('); ref(g('change_points'), '—'); text(', '); ref(g('change_pct'), '—'); text(')');
      });
      text('.');
    }
    if (part.intent === 'price') {
      text(`${part.symbol} (`); ref(f('exchange')); text(') phiên '); ref(f('session'));
      text(': đóng cửa '); ref(f('close')); text(', thay đổi '); ref(f('change')); text(' ('); ref(f('change_pct'));
      text(') so với tham chiếu '); ref(f('reference')); text('. Mở cửa '); ref(f('open')); text(', cao nhất '); ref(f('high'));
      text(', thấp nhất '); ref(f('low')); text('; khối lượng '); ref(f('volume')); text(', giá trị '); ref(f('turnover'));
      text('. Thay đổi 1 tuần '); ref(f('change_1w_pct'), '—'); text(', 1 tháng '); ref(f('change_1m_pct'), '—'); text(' (giá điều chỉnh). Dữ liệu cuối ngày từ SSI.');
    } else if (part.intent === 'forecast') {
      text(`${part.symbol} T+${part.horizon.slice(1)}: `); ref(f('level')); text(' (so với lịch sử của chính mã này). Dải giá dự báo: ');
      if (facts.has(f('low_price'))) { ref(f('low_price')); text(' – '); ref(f('high_price')); text(' ('); ref(f('low_pct')); text(' đến '); ref(f('high_pct')); text(')'); }
      else { ref(f('low_pct')); text(' đến '); ref(f('high_pct')); text(' (chưa có giá đóng cửa phiên dữ liệu để quy ra giá)'); }
      text(', rộng '); ref(f('width_pp')); text('; mức bao phủ mục tiêu '); ref(f('coverage')); text('.');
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
  ['target_price', /\bgia muc tieu\b|(?<!bao phu )\bmuc tieu\b|\btarget\b|\bky vong\b/],
  ['probability', /\bxac suat\b|\bkha nang (cao|thap|lon)\b|\bkha nang\b.*\b(tang|giam|lai|loi)\b|\bty le (thang|thanh cong)\b|%|\bphan tram\b/],
  ['guarantee', /\bchac chan\b|\bdam bao\b|\bcam ket\b|\bkhong the sai\b/],
  ['cause', /\b(vi|do|boi vi|nho|nguyen nhan|ly do|tac dong)\b.*\b(tin|thong tin|su kien|ket qua kinh doanh|dong tien)\b|\bnguyen nhan\b|\bmo hinh (cho rang|nhan dinh|danh gia|tin rang)\b/],
  ['direction', /\bse (tang|giam|len|xuong)\b|\bxu huong (tang|giam)\b|\bchieu (tang|giam)\b|\b(tang|giam) manh\b|\bdao chieu\b|\bbut pha\b|\bhoi phuc\b/],
  // Whether a session is today's is said by the backend notice (todayNote); the writer must not claim it.
  ['time', /\bhom nay\b|\bhien tai\b|\bbay gio\b|\bmoi nhat\b|\bluc nay\b/],
  ['advice', /\bnen (mua|ban|giu|vao|cat|chot|nam giu|gom|cho|tranh)\b|\bkhuyen nghi\b|\bchot loi\b|\bcat lo\b|\bdiem (mua|ban|vao)\b|\bvao lenh\b|\bty trong\b|\bco hoi\b|\bhap dan\b/],
];

// Which facts a wording may introduce. The cue nearest before a fact block (in the text since the previous fact) must
// allow that fact's field: "đóng cửa" before the lower bound of a band is a wrong label even though the number is real.
const BAND = ['low_price', 'high_price', 'low_pct', 'high_pct', 'width_pp', 'coverage', 'level'];
const CHANGES = ['change', 'change_pct', 'change_1w_pct', 'change_1m_pct'];
export const CUES = [
  [/dong cua phien du lieu/g, ['base_close']], [/dong cua phien truoc/g, ['prev_close']], [/dong cua/g, ['close', 'base_close', 'prev_close']],
  [/tham chieu/g, ['reference']], [/mo cua/g, ['open']], [/cao nhat/g, ['high']], [/thap nhat/g, ['low']],
  [/khoi luong/g, ['volume']], [/gia tri thi truong/g, ['market_value']], [/gia von/g, ['cost_basis']], [/gia tri/g, ['turnover']], [/thay doi|tang giam|bien dong (gia|bao nhieu)/g, CHANGES],
  [/muc bien dong|bien dong/g, ['level', ...CHANGES]], [/bao phu/g, ['coverage']], [/do rong|\brong\b/g, ['width_pp']],
  [/(can|bien|gia) duoi/g, ['low_price', 'low_pct']], [/(can|bien|gia) tren/g, ['high_price', 'high_pct']], [/\bdai\b/g, BAND],
  [/dao han/g, ['due_date']], [/ngay du lieu|du lieu/g, ['data_date', 'base_close']], [/\bphien\b|\bngay\b/g, ['session', 'data_date', 'due_date', 'first_session', 'last_session', 'central_date', 'rate_date']],
  [/mo hinh/g, ['model_version']], [/\bsan\b/g, ['exchange']],
];
function cueBefore(text) {
  let best = null;
  for (const [pattern, fields] of CUES) {
    for (const match of text.matchAll(pattern)) {
      const end = match.index + match[0].length;
      if (!best || end > best.end || (end === best.end && match[0].length > best.length)) best = { end, length: match[0].length, fields };
    }
  }
  return best?.fields ?? null;
}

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
  const served = bundle.parts.some((p) => p.status === 'served' && !p.factless);
  if (!Array.isArray(blocks) || blocks.length > MAX_BLOCKS || (!blocks.length && served)) return { ok: false, reasons: ['structure'] };
  const facts = usable(bundle);
  const all = new Map(bundle.facts.map((f) => [f.id, f]));
  // Dates of date facts, and the number tokens inside text facts (the product name "Vàng nhẫn 9999"), may appear in text.
  const dates = [...facts.values()].filter((f) => f.unit === 'date').map(formatFact)
    .concat([...new Set([...facts.values()].filter((f) => f.unit === 'text').flatMap((f) => String(f.value).match(/\d{3,}/g) ?? []))].map((n) => ` ${n}`))
    .sort((a, b) => b.length - a.length);
  const covered = new Set();
  let length = 0;
  let segment = '';
  let lastFact = null;
  const used = new Set();
  let written = '';
  for (const block of blocks) {
    if (!block || typeof block !== 'object') { reasons.add('structure'); continue; }
    if (block.type === 'break') { segment = ''; lastFact = null; continue; }
    if (block.type === 'fact') {
      if (typeof block.id !== 'string' || !all.has(block.id)) reasons.add('unknown_fact');
      else if (!facts.has(block.id)) reasons.add('unusable_fact');
      else {
        const { part, field } = facts.get(block.id);
        covered.add(part);
        // Only words after the last digit of the text: a cue followed by a date written in the text labels that date.
        const allowed = cueBefore(normalize(segment.slice(segment.search(/\d[^\d]*$/) + 1)));
        if (allowed && !allowed.includes(field)) reasons.add('meaning:mislabel');
        if (used.has(block.id)) reasons.add('duplicate_fact');
        used.add(block.id);
      }
      segment = '';
      lastFact = block.id;
      continue;
    }
    if (block.type !== 'text' || typeof block.text !== 'string') { reasons.add('structure'); continue; }
    segment += block.text;
    written += ` ${block.text}`;
    length += block.text.length;
    if (strayDigits(block.text, dates)) reasons.add('literal_in_text');
    const norm = normalize(block.text);
    for (const [name, pattern] of MEANING_RULES) if (pattern.test(norm)) reasons.add(`meaning:${name}`);
  }
  if (length > MAX_TEXT) reasons.add('too_long');
  if (bundle.parts.some((p) => p.status === 'served' && !p.factless && !covered.has(p.key))) reasons.add('part_not_covered');
  // Each served symbol is named in the text, so an answer to "mã thứ hai lúc nãy" says which symbol it is about.
  const upper = written.normalize('NFC').toUpperCase();
  if (bundle.parts.some((p) => p.status === 'served' && !p.factless && p.symbol && !new RegExp(`(?<![\\p{L}\\p{N}])${p.symbol}(?![\\p{L}\\p{N}])`, 'u').test(upper))) reasons.add('symbol_not_named');
  return { ok: !reasons.size, reasons: [...reasons] };
}
