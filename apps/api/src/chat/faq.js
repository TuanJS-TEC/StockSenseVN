// FAQ and method texts (spec 2026-11-30 §4). An entry is served only once a person has approved it; staging may show
// drafts, labelled. Keywords are written without accents, so questions with and without accents find the same entry.
import { legacyFaq } from '../knowledge/index.js';

// The entries live in the knowledge store (apps/api/src/knowledge/content); approval comes from its publication.json.
export const FAQ = legacyFaq();
for (const entry of FAQ) {
  entry.pattern = new RegExp(`(?<![a-z0-9])(${entry.keywords.map((k) => k.replace(/[+%]/g, (c) => `\\${c}`)).join('|')})(?![a-z0-9%])`, 'g');
  Object.defineProperty(entry, 'pattern', { enumerable: false });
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

// approved_only (the default) serves an entry only with an owner approval on record; legacy (rollback) also serves one
// whose approval is only claimed, as before the knowledge store. Drafts are shown, labelled, in a staging preview only.
export const NOT_APPROVED = 'Hệ thống chưa có nội dung đã duyệt cho câu hỏi này.';
const approved = (entry, policy) => entry.approval === 'approved' || (policy === 'legacy' && Boolean(entry.approvedBy));
export const servable = (entry, { allowDrafts, policy = 'approved_only' }) => approved(entry, policy) || allowDrafts;

export function answerFaq(entry, { allowDrafts, policy = 'approved_only' }) {
  if (!servable(entry, { allowDrafts, policy })) return { served: false, text: NOT_APPROVED, citation: null };
  return { served: true, text: approved(entry, policy) ? entry.text : `[Bản nháp chưa duyệt] ${entry.text}`,
    citation: { type: 'faq', label: `FAQ: ${entry.title}`, ref: `faq:${entry.id}@${entry.version}` } };
}
