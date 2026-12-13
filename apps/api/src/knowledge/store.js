// Knowledge store for the chat (docs/knowledge/README.md). Entries are JSON files, one per id and version, reviewed in Git;
// approval and publication live apart from them in publication.json, bound to the exact content hash. This module only
// reads: it never approves, publishes or revokes anything.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CONTENT_DIR = new URL('./content/', import.meta.url).pathname;
export const CATEGORIES = ['product', 'indicator', 'forecast', 'company', 'methodology', 'policy'];
export const AUTHORING_STATUS = ['draft', 'in_review', 'retired'];
export const VISIBILITY = ['public', 'internal'];
export const SOURCE_TYPES = ['repo', 'spec', 'url', 'db', 'commit'];
// approval: owner approval on record. approval_unverified: approval claimed, original evidence not found. legacy_live: live
// before the store without approval. Only `approval` is served under the approved_only policy (the candidate default).
export const PUBLISH_BASIS = ['approval', 'approval_unverified', 'legacy_live'];
export const POLICIES = ['approved_only', 'legacy'];
// Served text is rendered as plain text, but it must not carry links, markup or script-looking content to begin with.
const UNSAFE_TEXT = /https?:\/\/|javascript:|data:|<\/?[a-z!]|\]\(|\bon[a-z]+\s*=/i;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ['observed', 'model_output', 'derived'];
// status is the author's workflow note and is left out of the hash: moving a file to in_review keeps its approval.
const UNHASHED = new Set(['status']);

// Lowercase, no Vietnamese marks, đ → d, Unicode minus → "-": for matching only; the original text is what is served.
export function searchNormalize(text) {
  return String(text ?? '').normalize('NFC').replace(/−/g, '-').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
}
// Tokens keep T+2, 5,91, 12/11, R:R, 20%, -3% and tickers whole; "rs20" and "rs" are different tokens.
export const tokens = (norm) => norm.match(/(?:(?<![a-z0-9])-(?=\d))?[a-z0-9]+(?:[.,:+/][a-z0-9]+)*%?/g) ?? [];

const canonical = (value) => (Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
  : value && typeof value === 'object' ? `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
    : JSON.stringify(value));
export function contentHash(entry) {
  const body = Object.fromEntries(Object.entries(entry).filter(([key]) => !UNHASHED.has(key)));
  return `sha256:${createHash('sha256').update(canonical(body)).digest('hex')}`;
}

const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const textOrNull = (value) => value === null || isText(value);
const list = (value, check) => Array.isArray(value) && value.every(check);

// Schema of one entry → list of problems (empty = valid). A field without evidence is null or [] and named in `unresolved`.
export function validateEntry(entry, file = null) {
  const errors = [];
  const fail = (message) => errors.push(`${entry?.id ?? file}@${entry?.version ?? '?'}: ${message}`);
  if (!entry || typeof entry !== 'object') return [`${file}: not an object`];
  if (!ID.test(entry.id ?? '')) fail('id must be lowercase kebab-case');
  if (!Number.isInteger(entry.version) || entry.version < 1) fail('version must be an integer ≥ 1');
  if (file && file !== `${entry.id}@${entry.version}.json`) fail(`file name must be ${entry.id}@${entry.version}.json`);
  if (!CATEGORIES.includes(entry.category)) fail(`category must be one of ${CATEGORIES.join(', ')}`);
  if (!isText(entry.title)) fail('title is required');
  if (!AUTHORING_STATUS.includes(entry.status)) fail(`status must be one of ${AUTHORING_STATUS.join(', ')} (approval and publication live in publication.json)`);
  if (!VISIBILITY.includes(entry.visibility)) fail('visibility must be public or internal');
  if (!list(entry.aliases, isText)) fail('aliases must be a list of strings');
  for (const alias of entry.aliases ?? []) {
    const norm = searchNormalize(alias);
    // A short alias such as "rs" would match half the questions; legacy keys keep their own rules (legacy.keys).
    // "p/e" is one token, so it is specific enough.
    if (norm.replace(/[^a-z0-9]/g, '').length < 3 && !/^[a-z]\/[a-z]$/.test(norm)) fail(`alias "${alias}" is shorter than 3 letters or digits`);
  }
  if (!list(entry.example_questions, isText)) fail('example_questions must be a list of strings');
  for (const field of ['definition', 'implementation_definition', 'formula', 'unit', 'interpretation', 'answer_detail']) {
    if (!textOrNull(entry[field])) fail(`${field} must be text or null`);
  }
  if (!isText(entry.answer_short)) fail('answer_short is required');
  for (const field of ['answer_short', 'answer_detail']) if (UNSAFE_TEXT.test(entry[field] ?? '')) fail(`${field} must not contain URLs, HTML or Markdown links`);
  if (!list(entry.parameters, (p) => p && isText(p.name) && p.value !== undefined && textOrNull(p.unit ?? null) && isText(p.source_ref))) {
    fail('parameters must be a list of { name, value, unit, source_ref }');
  }
  if (!list(entry.limitations, isText)) fail('limitations must be a list of strings');
  if (!list(entry.not_equivalent_to, (n) => n && isText(n.term) && isText(n.why))) fail('not_equivalent_to must be a list of { term, why }');
  if (!list(entry.sources, (s) => s && SOURCE_TYPES.includes(s.type) && isText(s.title) && isText(s.ref) && DAY.test(s.checked_at ?? '')
    && textOrNull(s.revision ?? null) && textOrNull(s.section ?? null))) fail(`sources must be { type (${SOURCE_TYPES.join('|')}), title, ref, revision?, section?, checked_at: YYYY-MM-DD }`);
  if (!list(entry.related_ids, (id) => ID.test(id))) fail('related_ids must be entry ids');
  if (!list(entry.required_runtime_fields, (f) => f && isText(f.path) && KINDS.includes(f.kind) && isText(f.adapter))) {
    fail(`required_runtime_fields must be { path, kind (${KINDS.join('|')}), adapter }`);
  }
  if (!DAY.test(entry.effective_from ?? '')) fail('effective_from must be YYYY-MM-DD');
  if (!(entry.review_after === null || DAY.test(entry.review_after ?? ''))) fail('review_after must be YYYY-MM-DD or null');
  if (!(entry.expires_at === undefined || entry.expires_at === null || DAY.test(entry.expires_at))) fail('expires_at must be YYYY-MM-DD or null');
  if (!list(entry.unresolved, (u) => u && isText(u.field) && isText(u.question))) fail('unresolved must be a list of { field, question }');
  if (entry.legacy !== undefined && !(entry.legacy && ['faq', 'glossary'].includes(entry.legacy.kind) && list(entry.legacy.keys, isText))) {
    fail('legacy must be { kind: faq|glossary, keys, ... }');
  }
  if (!entry.sources?.length && !entry.unresolved?.some((u) => u.field === 'sources')) fail('an entry without sources must say so in unresolved');
  return errors;
}

export function readContent(dir = CONTENT_DIR) {
  const entryDir = join(dir, 'entries');
  const entries = readdirSync(entryDir).filter((name) => name.endsWith('.json')).sort()
    .map((file) => ({ file, entry: JSON.parse(readFileSync(join(entryDir, file), 'utf8')) }));
  const publication = JSON.parse(readFileSync(join(dir, 'publication.json'), 'utf8'));
  return { entries, publication };
}

// Whole-store check: schemas, links, and that every approval and publication names the exact content it was given for.
export function validateStore({ entries, publication }) {
  const errors = [];
  const warnings = [];
  const byKey = new Map();
  for (const { file, entry } of entries) {
    errors.push(...validateEntry(entry, file));
    const key = `${entry.id}@${entry.version}`;
    if (byKey.has(key)) errors.push(`${key}: duplicate`);
    byKey.set(key, { entry, hash: contentHash(entry) });
  }
  const ids = new Set(entries.map(({ entry }) => entry.id));
  for (const { entry } of entries) {
    for (const id of entry.related_ids ?? []) if (!ids.has(id)) errors.push(`${entry.id}@${entry.version}: related id ${id} does not exist`);
  }
  for (const section of ['approvals', 'approval_claims', 'published', 'revoked']) if (!Array.isArray(publication?.[section])) errors.push(`publication.json: ${section} must be a list`);
  if (errors.length) return { errors, warnings };

  const approvals = new Map();
  for (const a of publication.approvals) {
    const key = `${a.id}@${a.version}`;
    const found = byKey.get(key);
    if (!found) { errors.push(`approval ${key}: no such entry`); continue; }
    if (!isText(a.approved_by) || !DAY.test(a.approved_at ?? '') || !isText(a.evidence)) errors.push(`approval ${key}: approved_by, approved_at and evidence are required`);
    if (a.content_hash !== found.hash) warnings.push(`approval ${key}: content changed after approval (hash differs); it needs a new version and a new approval`);
    else approvals.set(key, a);
  }
  const claims = new Map();
  for (const c of publication.approval_claims) {
    const key = `${c.id}@${c.version}`;
    if (!byKey.has(key)) errors.push(`approval claim ${key}: no such entry`);
    else if (c.content_hash === byKey.get(key).hash) claims.set(key, c);
    if (approvals.has(key)) errors.push(`approval claim ${key}: also in approvals; an approval with evidence replaces the claim`);
  }
  const publishedIds = new Set();
  for (const p of publication.published) {
    const key = `${p.id}@${p.version}`;
    const found = byKey.get(key);
    if (!found) { errors.push(`published ${key}: no such entry`); continue; }
    if (publishedIds.has(p.id)) errors.push(`published ${p.id}: more than one version`);
    publishedIds.add(p.id);
    if (!PUBLISH_BASIS.includes(p.basis)) errors.push(`published ${key}: basis must be ${PUBLISH_BASIS.join(' or ')}`);
    if (p.content_hash !== found.hash) errors.push(`published ${key}: content changed after publication (hash differs)`);
    if (p.basis === 'approval' && !approvals.has(key)) errors.push(`published ${key}: no approval for this exact content`);
    if (p.basis === 'approval_unverified' && !claims.has(key)) errors.push(`published ${key}: approval_unverified needs a claim for this exact content`);
    if (p.basis === 'legacy_live' && !found.entry.legacy) errors.push(`published ${key}: legacy_live is only for content that was live before the store`);
    if (found.entry.status === 'retired') errors.push(`published ${key}: retired entries cannot be published`);
  }
  for (const r of publication.revoked) {
    if (!byKey.has(`${r.id}@${r.version}`)) errors.push(`revoked ${r.id}@${r.version}: no such entry`);
    if (!isText(r.reason) || !DAY.test(r.revoked_at ?? '')) errors.push(`revoked ${r.id}@${r.version}: reason and revoked_at are required`);
  }
  for (const { entry } of entries) {
    if (entry.review_after && entry.review_after < new Date().toISOString().slice(0, 10)) warnings.push(`${entry.id}@${entry.version}: review is overdue (${entry.review_after})`);
  }
  return { errors, warnings };
}

const vnToday = (now) => new Date(now + 7 * 3600_000).toISOString().slice(0, 10);

// What may be served: published, not revoked, hash still matching, approved (or live before the store), visible to the
// audience and in effect today. A record that fails a check is skipped, never served (validateStore makes CI fail on it).
// policy approved_only (default) serves basis `approval` only; legacy (rollback to the behaviour before the store) also
// serves approval_unverified and legacy_live. allowDrafts (draft preview, staging only) adds, labelled as drafts, the
// newest version of every id the policy does not serve.
export function servedView({ entries, publication }, { audience = 'public', allowDrafts = false, now = Date.now(), policy = 'approved_only' } = {}) {
  if (!POLICIES.includes(policy)) throw new Error(`knowledge policy must be ${POLICIES.join(' or ')}`);
  const today = vnToday(now);
  const byKey = new Map(entries.map(({ entry }) => [`${entry.id}@${entry.version}`, entry]));
  const hashOf = new Map([...byKey].map(([key, entry]) => [key, contentHash(entry)]));
  const revoked = new Set((publication?.revoked ?? []).map((r) => `${r.id}@${r.version}`));
  const approvals = new Map((publication?.approvals ?? []).filter((a) => hashOf.get(`${a.id}@${a.version}`) === a.content_hash)
    .map((a) => [`${a.id}@${a.version}`, a]));
  const claims = new Set((publication?.approval_claims ?? []).filter((c) => hashOf.get(`${c.id}@${c.version}`) === c.content_hash).map((c) => `${c.id}@${c.version}`));
  const inEffect = (entry) => entry.effective_from <= today && !(entry.expires_at && entry.expires_at <= today);
  const visible = (entry) => audience === 'internal' || entry.visibility === 'public';
  const served = new Map();
  const skipped = [];
  for (const p of publication?.published ?? []) {
    const key = `${p.id}@${p.version}`;
    const entry = byKey.get(key);
    const reason = !entry ? 'no_entry' : hashOf.get(key) !== p.content_hash ? 'hash_mismatch' : revoked.has(key) ? 'revoked'
      : p.basis === 'approval' ? (approvals.has(key) ? null : 'no_approval')
        : policy !== 'legacy' ? 'policy'
          : p.basis === 'approval_unverified' ? (claims.has(key) ? null : 'no_claim') : p.basis === 'legacy_live' ? (entry.legacy ? null : 'not_legacy') : 'bad_basis';
    if (reason) { skipped.push({ key, reason }); continue; }
    if (served.has(entry.id) || entry.status === 'retired' || validateEntry(entry).length || !visible(entry) || !inEffect(entry)) continue;
    served.set(entry.id, { entry, hash: p.content_hash, basis: p.basis, approvedBy: p.basis === 'approval' ? approvals.get(key).approved_by : null,
      claimedBy: p.basis === 'approval_unverified' ? 'owner' : null, draft: false });
  }
  if (allowDrafts) {
    const newest = new Map();
    for (const { entry } of entries) if (!newest.has(entry.id) || newest.get(entry.id).version < entry.version) newest.set(entry.id, entry);
    for (const [id, entry] of newest) {
      if (served.has(id) || entry.status === 'retired' || revoked.has(`${id}@${entry.version}`) || validateEntry(entry).length || !visible(entry) || !inEffect(entry)) continue;
      served.set(id, { entry, hash: contentHash(entry), basis: 'draft', approvedBy: null, claimedBy: null, draft: true });
    }
  }
  return { served, skipped, policy, allowDrafts, key: createHash('sha256').update(canonical(publication ?? {})).digest('hex').slice(0, 12), today };
}
