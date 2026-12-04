// Entry point of the knowledge store for the API: the content is read once at start (a revocation or a publication takes
// effect on restart, which rebuilds every index), plus adapters that give the old FAQ and GLOSSARY shapes to chat code.
import { readContent, servedView, POLICIES } from './store.js';
import { createRetriever, DEFAULT_CONFIG } from './retriever.js';

export const CONTENT = readContent();

// faq.js shape: the published version of each legacy FAQ id, else its newest draft. `approval` says what the serving
// policy may rely on: 'approved' (owner approval on record), 'unverified' (claimed only) or null.
export function legacyFaq(content = CONTENT) {
  const { served } = servedView(content, { policy: 'legacy', allowDrafts: true });
  return [...served.values()].filter(({ entry }) => entry.legacy?.kind === 'faq').map(({ entry, basis, approvedBy, claimedBy }) => {
    const item = { id: entry.id, topic: entry.legacy.topic, title: entry.title, keywords: entry.legacy.keys, text: entry.answer_short,
      version: entry.version, sources: [], approvedBy: approvedBy ?? claimedBy, updatedAt: entry.effective_from };
    Object.defineProperty(item, 'approval', { enumerable: false, value: basis === 'approval' ? 'approved' : basis === 'approval_unverified' ? 'unverified' : null });
    return Object.defineProperty(item, 'answersWhy', { enumerable: false, value: Boolean(entry.legacy.answers_why) });
  });
}

// assistant.js GLOSSARY shape: [keys, text, approved] of the published glossary entries, in their old order. Drafts
// never answer here; under approved_only an entry without approval is found but not served.
export function legacyGlossary(content = CONTENT) {
  const { served } = servedView(content, { policy: 'legacy' });
  return [...served.values()].filter(({ entry }) => entry.legacy?.kind === 'glossary')
    .sort((a, b) => a.entry.legacy.order - b.entry.legacy.order).map(({ entry, basis }) => [entry.legacy.keys, entry.answer_short, basis === 'approval']);
}

// The retriever for the new routes: approved entries only (plus drafts in a draft preview). The serving policy only
// changes the old FAQ/glossary routes; the new routes never had unapproved content to roll back to.
export function createKnowledge({ content = CONTENT, allowDrafts = false, now = Date.now(), config = DEFAULT_CONFIG } = {}) {
  return createRetriever(servedView(content, { allowDrafts, now }), config);
}

// Every public entry, approved or not: only to tell "no approved content for this yet" from "not covered at all".
export function createCoverageIndex({ content = CONTENT, now = Date.now() } = {}) {
  return createRetriever(servedView(content, { policy: 'legacy', allowDrafts: true, now }), DEFAULT_CONFIG);
}

// Serving mode from the deployment config. A draft preview needs both STOCKSENSE_ENV=staging (set only in the staging
// start command) and a database URL ending in _staging; server.js also checks current_database() once connected.
// Neither is a security boundary on its own: separate staging credentials are (docs/knowledge/README.md §Chế độ phục vụ).
export function knowledgeMode(env) {
  const policy = env.CHAT_KNOWLEDGE_POLICY || 'approved_only';
  if (!POLICIES.includes(policy)) throw new Error(`CHAT_KNOWLEDGE_POLICY must be ${POLICIES.join(' or ')}`);
  const allowDrafts = env.CHAT_FAQ_DRAFTS === 'on';
  if (allowDrafts) {
    let database = '';
    try { database = new URL(env.DATABASE_URL).pathname; } catch { /* not a URL: refused below */ }
    if (env.STOCKSENSE_ENV !== 'staging' || !database.endsWith('_staging')) {
      throw new Error('CHAT_FAQ_DRAFTS=on serves unapproved content: it needs STOCKSENSE_ENV=staging and a _staging database.');
    }
  }
  return { policy, allowDrafts };
}
