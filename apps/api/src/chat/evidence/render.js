// Renderer (spec 2026-12-04-chat-evidence-first-design §3.6): the only place a financial value becomes text. It takes
// the value from the bundle by id and ignores anything else a block carries.
import { getVolatilityLabel, signedPct } from '@stocksense/core/labels';
import { vnDay } from './bundle.js';

const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const dec = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const rate2 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sign = (value) => (value > 0 ? '+' : value < 0 ? '−' : '');

export function formatFact(fact) {
  const { value, unit } = fact;
  if (value == null) return 'chưa có';
  switch (unit) {
    case 'vnd': return `${vnd.format(value)} đ`;
    case 'vnd_change': return `${sign(value)}${vnd.format(Math.abs(value))} đ`;
    case 'vnd_total': return `${dec.format(value / 1e9)} tỷ đ`;
    case 'shares': return `${vnd.format(value)} cp`;
    case 'pct': return `${sign(value)}${dec.format(Math.abs(value))}%`;
    case 'ratio_pct': return signedPct(value);
    case 'pp': return `${value.toFixed(1).replace('.', ',')} điểm %`;
    case 'coverage': return `${Math.round(value * 100)}%`;
    case 'date': return vnDay(value);
    case 'level': return getVolatilityLabel(value).text.toLowerCase();
    case 'points': return `${dec.format(value)} điểm`;
    case 'count': return vnd.format(value);
    case 'rate_pa': return `${dec.format(value)}%/năm`;
    case 'vnd_rate': return `${rate2.format(value)} đ`; // two decimals, as the bank lists its rates
    case 'datetime': return new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    case 'points_change': return `${sign(value)}${dec.format(Math.abs(value))} điểm`;
    default: return String(value);
  }
}

// Writer text reaches a plain-text UI: drop control characters (newlines become spaces; breaks are their own blocks).
const CONTROL = new RegExp(`[${[[0x00, 0x1f], [0x7f, 0x9f], [0x200b, 0x200f], [0x2028, 0x202e], [0x2066, 0x2069]].map(([a, b]) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`).join('')}]`, 'g');
const clean = (text) => text.replace(CONTROL, ' ').replace(/ {2,}/g, ' ');

function sourceLine(bundle) {
  const served = bundle.parts.filter((p) => p.status === 'served');
  if (!served.length) return null;
  const model = (part) => bundle.facts.find((f) => f.id === `${part.key}.model_version`)?.value;
  const label = (p) => (p.intent === 'forecast' ? `${p.sources[0]} (mô hình ${model(p)})` : p.entry ? `${p.entry.title}: ${p.entry.sources.map((s) => s.label).join(', ')}`
    : p.intent === 'portfolio' ? 'Portfolio của bạn (phép tính của trang Portfolio)' : p.intent === 'news' ? `nlp_news (${p.sources.length} bài)` : p.intent === 'quote' ? p.citations[0].label
    : p.intent === 'market' ? `${p.sources.join(', ')} (${bundle.facts.find((f) => f.part === p.key && f.field === 'provider')?.value})` : `${p.sources[0]} (SSI)`);
  return `Nguồn: ${served.map(label).join('; ')}.`;
}

function citations(bundle) {
  const byId = new Map(bundle.facts.map((f) => [f.id, f]));
  return bundle.parts.filter((p) => p.status === 'served').flatMap((p) => {
    if (p.citations) return p.citations;
    if (p.entry) return p.entry.sources.map((s) => ({ type: 'knowledge', label: `${p.entry.title} (kho kiến thức bản ${p.entry.version}): ${s.label}`, url: s.url ?? null, path: null, ref: `kb:${p.entry.id}@${p.entry.version}` }));
    if (p.intent === 'market') {
      const date = byId.get(`${p.key}.${p.indices[0]}.session`).value;
      return [{ type: 'market', label: `Chỉ số thị trường phiên ${vnDay(date)}`, date, path: '/overview' }];
    }
    if (p.intent === 'price') {
      const date = byId.get(`${p.key}.session`).value;
      return { type: 'price', label: `Giá ${p.symbol} phiên ${vnDay(date)} (SSI)`, date, path: `/symbols/${p.symbol}` };
    }
    const date = byId.get(`${p.key}.data_date`).value;
    return { type: 'forecast', label: `Dự báo ${p.symbol} T+${p.horizon.slice(1)} ngày ${vnDay(date)} · mô hình ${byId.get(`${p.key}.model_version`).value}`,
      date, path: `/symbols/${p.symbol}`, ref: p.sources[0] };
  });
}

// → { content, citations, items }. Body from the draft, then backend lines for parts without data, notices and sources.
export function renderAnswer(draft, bundle) {
  const byId = new Map(bundle.facts.map((f) => [f.id, f]));
  const pieces = draft.blocks.map((block) => (block.type === 'fact' ? formatFact(byId.get(block.id)) : block.type === 'break' ? '\n\n' : clean(block.text)));
  // A space where a word would touch a value ("ở52.700"); punctuation and the template's own spaces are left as they are.
  const body = pieces.reduce((text, piece) => text + (/[\p{L}\p{N}]$/u.test(text) && /^[\p{L}\p{N}−+]/u.test(piece) ? ' ' : '') + piece, '').trim();
  const content = [body, ...bundle.parts.filter((p) => p.line).map((p) => p.line), ...bundle.notices, sourceLine(bundle)].filter(Boolean).join('\n\n');
  const items = bundle.parts.map((p) => ({ intent: p.intent, symbol: p.symbol, horizon: p.horizon, status: p.status, reasonCode: p.reasonCode ?? null,
    freshness: p.freshness ?? null, sources: p.sources ?? [] }));
  return { content, citations: citations(bundle), items };
}

// Audit: numbers in `content` that are not the rendered value of a usable fact, nor part of a backend text (lines,
// notices, source line). Empty for every answer of the evidence route.
export function unsourcedLiterals(content, bundle) {
  const allowed = [...bundle.facts.filter((f) => f.status === 'available' || f.status === 'stale').map(formatFact),
    ...bundle.parts.map((p) => p.line).filter(Boolean), ...bundle.notices, sourceLine(bundle)].filter(Boolean).sort((a, b) => b.length - a.length);
  let rest = content;
  for (const text of allowed) rest = rest.split(text).join(' ');
  rest = rest.replace(/\bT\s*\+\s*\d+\b/gi, ' ').replace(/\b\d+\s*(phiên|tuần|tháng|ngày)\b/giu, ' ').replace(/\b[A-Z]{2,}\d+\b/g, ' ');
  return rest.match(/\d+(?:[.,]\d+)*/g) ?? [];
}
