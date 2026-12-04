// Knowledge store of the beta (owner brief 2026-12-04 §B): public company profiles and terms, versioned, served only once
// approved. Lookups are exact: by symbol and type, or by a title/alias found in the question (with or without accents).
// No fuzzy match: a near name ("Hoàng Phát") finds nothing rather than another company.
import { readFileSync } from 'node:fs';
import { normalize } from '../texts.js';

const TYPES = new Set(['company', 'term']);
const STATUSES = new Set(['draft', 'approved']);

export function checkEntry(entry) {
  const problems = [];
  if (!/^[a-z0-9-]+$/.test(entry?.id ?? '')) problems.push('id');
  if (!TYPES.has(entry?.type)) problems.push('type');
  if (!entry?.title || !Array.isArray(entry.aliases) || !entry.aliases.length) problems.push('title/aliases');
  if (entry?.type === 'company' && !/^[A-Z0-9]{3,5}$/.test(entry.symbol ?? '')) problems.push('symbol');
  if (!entry?.content?.summary) problems.push('content');
  if (!Array.isArray(entry?.sources) || !entry.sources.length) problems.push('sources');
  if (!STATUSES.has(entry?.status) || !Number.isInteger(entry?.version)) problems.push('status/version');
  if (entry?.status === 'approved' && (!entry.approvedBy || !entry.approvedAt)) problems.push('approval');
  return problems;
}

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
    // A term by id (from the plan), else the one whose alias the question holds (longest alias wins).
    term(id, question) {
      if (id) return entries.find((e) => e.type === 'term' && e.id === id) ?? null;
      const norm = normalize(question);
      const matched = (e) => Math.max(0, ...e.aliases.concat(e.title).filter((alias) => edges(alias).test(norm)).map((alias) => normalize(alias).length));
      return entries.filter((e) => e.type === 'term').map((e) => [e, matched(e)]).filter(([, n]) => n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    },
  };
}

export const served = (entry, { allowDrafts = false } = {}) => Boolean(entry) && (entry.status === 'approved' || allowDrafts);
export const loadKnowledge = (path = new URL('./kb.json', import.meta.url)) => createKnowledge(JSON.parse(readFileSync(path, 'utf8')));
