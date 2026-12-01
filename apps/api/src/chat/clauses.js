// Splits a normalized question into one clause per named symbol (spec 2026-11-30 §2.2, §3): each clause keeps the data
// kinds and horizons written next to its symbol. A bare list ("fpt va hpg t+5") shares the scope written after it, a
// scope written before the first symbol is shared by every clause without one, and no clause takes a scope from the one
// before it ("fpt t+2 va hpg": HPG is asked about).
import { parseHorizons } from './question.js';

const KEYWORDS = [
  ['forecast', ['du bao', 'xu huong', 'dai gia', 'tang hay giam', 'se tang', 'se giam', 'so sanh']],
  ['news', ['thong tin moi', 'tin tuc', 'bai bao', 'tin']],
  ['indicator', ['ky thuat', 'chi bao', 'trung binh', 'rsi', 'macd', 'ma20', 'ma50']],
  ['price', ['gia dong cua', 'dong cua', 'bien dong', 'khoi luong', 'gia']],
];
// Everyday compounds that only look like data words once accents are gone.
export const NOT_SYMBOL_DATA = /\b(thong tin ca nhan|doi thong tin|chuyen gia|danh gia|tham gia|quoc gia|gia dinh|tin nhan|nhan tin|tin cay|tin tuong|tu tin)\b/g;
// Words that carry no request of their own. Add a phrase only when a known data question needs it.
export const FILLER = ['cho toi', 'cho minh', 'toi', 'minh', 'xem', 'hoi', 've', 'cua', 'ma', 'co phieu', 'hom nay', 'nay', 'the nao',
  'ra sao', 'bao nhieu', 'la', 'gi', 'duoc', 'khong', 'nhe', 'a', 'oi', 'voi', 'va', 'hay', 'giup', 'biet', 'muon', 'can', 'xin',
  'vui long', 'di', 'nhu', 'theo', 'trong', 'tai', 'o', 'phien', 'ngay', 'gan nhat', 'moi nhat', 'hien tai', 'bay gio', 'luc nay',
  'tuan nay', 'thang nay', 'co', 'cac', 'nhung', 'mot', 'hai', 'moi', 'con', 'giai thich', 'nghia la', 'y nghia', 'khoang',
  'tuan sau', 'thang sau', 'nam sau', 'tuan toi', 'thang toi', 'ngay mai', 'cuoi tuan', 'cuoi thang', 'nam nay', 'ban']
  .sort((a, b) => b.length - a.length);

const words = (list) => list.map((p) => p.replace(/[+]/g, '\\+')).join('|');
const PHRASES = KEYWORDS.flatMap(([kind, list]) => list.map((phrase) => [phrase, kind])).sort((a, b) => b[0].length - a[0].length);
const KIND_OF = new Map(PHRASES);
const KEYWORD = new RegExp(`(?<![a-z0-9])(${words(PHRASES.map(([phrase]) => phrase))})(?![a-z0-9])`, 'g');
const HORIZON = /(?<![a-z0-9])t\s*\+\s*\d+|(?<![a-z0-9])t[25](?![a-z0-9])|(?<![a-z0-9])\d+(?:\s*(?:va|hoac|,|\/)\s*\d+)* (?:phien|ngay|tuan|thang|nam)(?![a-z0-9])/g;
const FILLER_WORDS = new RegExp(`(?<![a-z0-9])(${words(FILLER)})(?![a-z0-9])`, 'g');
const SEPARATOR = /,|;|(?<![a-z0-9])(?:va|voi|con|hay)(?![a-z0-9])/g;

function scopeOf(text) {
  const clean = text.replace(NOT_SYMBOL_DATA, ' ');
  const kinds = [];
  for (const match of clean.matchAll(KEYWORD)) if (!kinds.includes(KIND_OF.get(match[1]))) kinds.push(KIND_OF.get(match[1]));
  const explicit = /(?<![a-z0-9])t\s*\+\s*\d+|(?<![a-z0-9])t[25](?![a-z0-9])|(?<![a-z0-9])\d+(?:\s*(?:va|hoac|,|\/)\s*\d+)* phien(?![a-z0-9])/.test(clean);
  if (explicit && !kinds.includes('forecast')) kinds.push('forecast');
  const { horizons, unsupported } = parseHorizons(clean);
  return { kinds, horizons: explicit ? horizons : [], unsupported, any: kinds.length > 0 };
}

const leftoverOf = (text) => text.replace(NOT_SYMBOL_DATA, ' x ').replace(KEYWORD, ' ').replace(HORIZON, ' ').replace(FILLER_WORDS, ' ')
  .match(/[a-z0-9]+/g) ?? [];

export function splitClauses(norm, { symbols }) {
  const found = symbols.map((symbol) => {
    const match = new RegExp(`(?<![a-z0-9])${symbol.toLowerCase()}(?![a-z0-9])`).exec(norm);
    return match && { symbol, start: match.index, end: match.index + match[0].length };
  }).filter(Boolean).sort((a, b) => a.start - b.start);
  if (!found.length) return [];
  const leading = norm.slice(0, found[0].start);
  const own = found.map(() => '');
  const between = [];
  found.forEach((at, i) => {
    const next = found[i + 1];
    const after = norm.slice(at.end, next ? next.start : norm.length);
    if (!next) { own[i] += after; return; }
    between[i] = after;
    // Words before the last separator belong to this symbol, the rest to the next one ("gia fpt va du bao hpg").
    let cut = null;
    for (const match of after.matchAll(SEPARATOR)) cut = match;
    if (!cut) own[i] += after;
    else { own[i] += after.slice(0, cut.index); own[i + 1] += after.slice(cut.index + cut[0].length); }
  });
  const lead = scopeOf(leading);
  const scopes = own.map(scopeOf);
  const effective = [];
  for (let i = found.length - 1; i >= 0; i -= 1) {
    const bareList = i < found.length - 1 && !scopeOf(between[i]).any && !leftoverOf(between[i]).length;
    effective[i] = scopes[i].any ? scopes[i] : bareList ? effective[i + 1] : lead;
  }
  return found.map(({ symbol }, i) => ({ symbol, kinds: effective[i].kinds, horizons: effective[i].horizons,
    unsupported: effective[i].unsupported, leftover: [...(i === 0 ? leftoverOf(leading) : []), ...leftoverOf(own[i])] }));
}
