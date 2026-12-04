// Knowledge store of the beta (owner brief 2026-12-04 §B): public company profiles and terms, versioned, served only once
// approved. Lookups are exact: by symbol and type, or by a title/alias found in the question (with or without accents).
// No fuzzy match: a near name ("Hoàng Phát") finds nothing rather than another company.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { normalize } from '../texts.js';

const TYPES = new Set(['company', 'term']);
const STATUSES = new Set(['draft', 'approved']);

// Source kinds a reviewer can check; "pending" (no source yet) and copies on third-party sites are refused.
export const SOURCE_KINDS = new Set(['official', 'regulation', 'accounting_standard', 'exchange_rule', 'exchange_official', 'curriculum',
  'internal_approved', 'internal_ui_copy', 'internal_contract']);
const NUMBERED = new Set(['regulation', 'accounting_standard', 'exchange_rule']);
const DOC_NUMBER = /\d+\/(\d{4}\/)?[A-ZĐ]+(-[A-ZĐ]+)*/u; // 99/2025/TT-BTC, 747/QĐ-SGDHCM, 100/2005/QĐ-BTC
// No hard buy/sell rule in the store ("nên mua", "mua khi P/E < …", "điểm mua").
const ADVICE = /\bnen (mua|ban|gom|chot)\b|\b(mua|ban) (khi|neu)\b|\bdiem (mua|ban)\b|\bvung (mua|ban)\b/;

export function sourceProblems(source) {
  const problems = [];
  if (!source || typeof source.label !== 'string' || !source.label.trim()) problems.push('source label');
  if (!SOURCE_KINDS.has(source?.kind)) problems.push(`source kind ${source?.kind}`);
  if (source?.url != null && !/^https:\/\//.test(source.url)) problems.push('source url not https');
  if (['official', 'exchange_official'].includes(source?.kind) && !source?.url) problems.push('official source without url');
  if (NUMBERED.has(source?.kind) && !DOC_NUMBER.test(source?.label ?? '')) problems.push('document number missing');
  if (/vietstock\.vn/i.test(source?.url ?? '')) problems.push('copy on a third-party site');
  return problems;
}

export function checkEntry(entry) {
  const problems = [];
  for (const source of entry?.sources ?? []) problems.push(...sourceProblems(source));
  if (ADVICE.test(normalize(JSON.stringify(entry?.content ?? {})))) problems.push('buy/sell rule in content');
  if (!/^[a-z0-9-]+$/.test(entry?.id ?? '')) problems.push('id');
  if (!TYPES.has(entry?.type)) problems.push('type');
  if (!entry?.title || !Array.isArray(entry.aliases) || !entry.aliases.length) problems.push('title/aliases');
  if (entry?.type === 'company' && !/^[A-Z0-9]{3,5}$/.test(entry.symbol ?? '')) problems.push('symbol');
  if (!entry?.content?.summary) problems.push('content');
  if (!Array.isArray(entry?.sources) || !entry.sources.length) problems.push('sources');
  if (!STATUSES.has(entry?.status) || !Number.isInteger(entry?.version)) problems.push('status/version');
  if (entry?.status === 'approved' && (!entry.approvedBy || !entry.approvedAt || !entry.approvedHash)) problems.push('approval');
  return problems;
}

// Hash of what a reader sees (title, aliases, content, sources, version): an approval pins it.
export const contentHash = (entry) => createHash('sha256').update(JSON.stringify([entry.id, entry.version, entry.title, entry.aliases, entry.symbol ?? null,
  entry.legalName ?? null, entry.exchange ?? null, entry.content, entry.sources])).digest('hex');

const edges = (alias) => new RegExp(`(?<![a-z0-9])${normalize(alias).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![a-z0-9])`);

export function createKnowledge(store) {
  const bad = store.entries.map((entry) => [entry.id, checkEntry(entry)]).filter(([, p]) => p.length);
  if (bad.length) throw new Error(`knowledge store: invalid entries ${JSON.stringify(bad)}`);
  const entries = store.entries.map((entry) => ({ ...entry, patterns: entry.aliases.concat(entry.title).map(edges) }));
  const mentioned = (entry, norm) => entry.patterns.some((pattern) => pattern.test(norm));
  return {
    version: store.version,
    termIds: entries.filter((e) => e.type === 'term').map((e) => e.id),
    // Company named in the question, by ticker or alias. Used to accept a planner symbol the question names by name only.
    companyNamed: (symbol, question) => entries.some((e) => e.type === 'company' && e.symbol === symbol && mentioned(e, normalize(question))),
    company: (symbol) => entries.find((e) => e.type === 'company' && e.symbol === symbol) ?? null,
    // Whether the question names this entry (title or an alias): a plan's term id is used only then.
    mentions: (id, question) => entries.some((e) => e.id === id && mentioned(e, normalize(question))),
    // A term by id (from the plan), else the one whose alias the question holds (longest alias wins).
    term(id, question) {
      if (id) return entries.find((e) => e.type === 'term' && e.id === id) ?? null;
      const norm = normalize(question);
      const matched = (e) => Math.max(0, ...e.aliases.concat(e.title).filter((alias) => edges(alias).test(norm)).map((alias) => normalize(alias).length));
      return entries.filter((e) => e.type === 'term').map((e) => [e, matched(e)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    },
  };
}

// Published = approved and unchanged since approval (same hash). Drafts only where previews are allowed (staging).
export const published = (entry) => Boolean(entry) && entry.status === 'approved' && entry.approvedHash === contentHash(entry);
export const served = (entry, { allowDrafts = false } = {}) => Boolean(entry) && (published(entry) || allowDrafts);
export const loadKnowledge = (path = new URL('./kb.json', import.meta.url)) => createKnowledge(JSON.parse(readFileSync(path, 'utf8')));
