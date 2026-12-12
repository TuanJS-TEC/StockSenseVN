// Retrieval eval of the knowledge store (docs/knowledge/README.md §Đánh giá). Retrieval only: no route, planner, adapter
// or rendering is involved (those are in the API E2E run). Two serving modes:
//   published-only  what the candidate serves to customers (policy approved_only, no drafts)
//   draft-preview   staging preview (approved_only + drafts, labelled); never a production score
// Use: node apps/api/eval/knowledge/run.mjs [--set questions|holdout|check|fundamentals] [--mode published-only|draft-preview] [--write]
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { contentHash, readContent, servedView } from '../../src/knowledge/store.js';
import { createRetriever, DEFAULT_CONFIG } from '../../src/knowledge/retriever.js';

const HERE = new URL('./', import.meta.url).pathname;
const load = (name) => JSON.parse(readFileSync(`${HERE}${name}.json`, 'utf8'));
export const QUESTIONS = load('questions');
export const HOLDOUT = load('holdout');
export const CHECK = existsSync(`${HERE}check.json`) ? load('check') : null;
// Financial-statement concepts (kb-fundamentals-v1, 2026-12-11): mostly not in the store, so most cases test abstention.
export const FUNDAMENTALS = load('fundamentals');

// Metric definitions (also in the report):
//   retrieved  the ranked candidate ids, all tiers (alias, then lexical); top 3 shown
//   selected   ids the retriever returns as `hits` (what the chat may serve); clarify candidates are listed apart
//   Recall@k   answerable cases with an expected id among the first k retrieved
//   outcome    served_correct: found, every selected id expected and, for "all" cases, every expected id selected
//              served_partial: found, some selected id expected but not all (multi) or one selected id unexpected
//              served_wrong: found, no selected id expected          clarify_correct / clarify_wrong: asked, with / without an expected candidate
//              not_found: nothing returned                            abstained: unanswerable and nothing returned
//   class      of a case that is not served_correct / abstained: retrieval (no expected id in the top 3) or selection
//              (expected id ranked but not selected, or a wrong one selected); gold-label doubts are noted by hand
export function evaluate({ content = readContent(), config = DEFAULT_CONFIG, questions = QUESTIONS, mode = 'published-only' } = {}) {
  const view = servedView(content, { allowDrafts: mode === 'draft-preview' });
  const retriever = createRetriever(view, config);
  const internal = new Set([...servedView(content, { allowDrafts: true, audience: 'internal', policy: 'legacy' }).served.keys()].filter((id) => !retriever.entry(id)
    && servedView(content, { allowDrafts: true, audience: 'internal', policy: 'legacy' }).served.get(id).entry.visibility === 'internal'));
  const rows = questions.items.map((item) => {
    const t0 = performance.now();
    const got = retriever.retrieve({ query: item.q });
    const ms = performance.now() - t0;
    const selected = got.hits.map((h) => h.id);
    const asked = got.ambiguous.flatMap((a) => a.ids);
    const exp = new Set(item.expect);
    const answerable = exp.size > 0;
    const leaked = [...got.ranked, ...selected, ...asked].filter((id) => internal.has(id));
    let outcome;
    if (!answerable) outcome = got.status === 'not_found' ? 'abstained' : selected.length ? 'served_wrong' : 'clarify_wrong';
    else if (selected.length) {
      const right = selected.filter((id) => exp.has(id)).length;
      outcome = !right ? 'served_wrong' : right === selected.length && (!item.all || item.expect.every((id) => selected.includes(id))) ? 'served_correct' : 'served_partial';
    } else if (asked.length) outcome = asked.some((id) => exp.has(id)) ? 'clarify_correct' : 'clarify_wrong';
    else outcome = 'not_found';
    const top3 = got.ranked.slice(0, 3);
    const ok = outcome === 'served_correct' || outcome === 'abstained';
    return { id: item.id, kind: item.kind, q: item.q, expected: item.expect, retrieved: top3, selected, asked, status: got.status, outcome, ms, leaked,
      r1: answerable ? exp.has(got.ranked[0]) : null, r3: answerable ? top3.some((id) => exp.has(id)) : null,
      abstained: answerable ? null : outcome === 'abstained', all: item.all ? item.expect.every((id) => selected.includes(id)) : null,
      class: ok ? null : answerable && !top3.some((id) => exp.has(id)) ? 'retrieval' : 'selection' };
  });
  const share = (list, test) => ({ n: list.filter(test).length, of: list.length });
  const answerable = rows.filter((r) => r.expected.length);
  const sorted = rows.map((r) => r.ms).sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const corpus = createHash('sha256').update(content.entries.map(({ entry }) => contentHash(entry)).sort().join()).digest('hex').slice(0, 12);
  return {
    rows, config, mode, version: questions.version, corpus, manifest: view.key, servable: view.served.size, entries: content.entries.length,
    recall1: share(answerable, (r) => r.r1), recall3: share(answerable, (r) => r.r3), servedCorrect: share(answerable, (r) => r.outcome === 'served_correct'),
    clarifyCorrect: share(answerable, (r) => r.outcome === 'clarify_correct'), multiAll: share(rows.filter((r) => r.all !== null), (r) => r.all),
    abstention: share(rows.filter((r) => !r.expected.length), (r) => r.abstained),
    wrongServed: rows.filter((r) => r.outcome === 'served_wrong' || r.outcome === 'served_partial').map((r) => r.id),
    leaks: rows.filter((r) => r.leaked.length).map((r) => r.id),
    latencyMs: { p50: q(0.5), p95: q(0.95) },
  };
}

const pct = ({ n, of }) => `${n}/${of}${of ? ` (${((100 * n) / of).toFixed(1).replace('.', ',')}%)` : ''}`;
export function report(r) {
  const cell = (list) => (list.length ? list.join(', ') : '—');
  return [
    `# Knowledge retrieval eval — ${r.version}, ${r.mode}`, '',
    `Corpus ${r.corpus} (${r.entries} entry files), manifest ${r.manifest}, ${r.servable} entries retrievable in this mode. Config: ${JSON.stringify(r.config)}.`,
    'Retrieval only (no route, planner, adapter or rendering). Definitions: apps/api/eval/knowledge/run.mjs.', '',
    '| Metric | Result |', '|---|---|',
    `| Recall@1 (answerable) | ${pct(r.recall1)} |`, `| Recall@3 (answerable) | ${pct(r.recall3)} |`,
    `| Served the right entry (answerable) | ${pct(r.servedCorrect)} |`, `| Asked back with the right entry among the choices | ${pct(r.clarifyCorrect)} |`,
    `| Multi-concept: every concept served | ${pct(r.multiAll)} |`, `| Abstained on unanswerable | ${pct(r.abstention)} |`,
    `| Wrong or partly wrong entry served | ${r.wrongServed.length ? r.wrongServed.join(', ') : 'none'} |`, `| Internal entries leaked | ${r.leaks.length ? r.leaks.join(', ') : 'none'} |`,
    `| Retrieval latency in process p50 / p95 | ${r.latencyMs.p50.toFixed(3)} / ${r.latencyMs.p95.toFixed(3)} ms |`, '',
    '## Every case', '',
    '| id | kind | expected | retrieved (top 3) | selected | asked | outcome | class |', '|---|---|---|---|---|---|---|---|',
    ...r.rows.map((x) => `| ${x.id} | ${x.kind} | ${cell(x.expected)} | ${cell(x.retrieved)} | ${cell(x.selected)} | ${cell(x.asked)} | ${x.outcome} | ${x.class ?? ''} |`), '',
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
  const set = { questions: QUESTIONS, holdout: HOLDOUT, check: CHECK, fundamentals: FUNDAMENTALS }[arg('--set', 'questions')];
  const result = evaluate({ questions: set, mode: arg('--mode', 'published-only') });
  const text = report(result);
  console.log(text);
  if (process.argv.includes('--write')) {
    mkdirSync(`${HERE}results`, { recursive: true });
    const base = `${HERE}results/${new Date().toISOString().slice(0, 10)}-${result.version}-${result.mode}`;
    writeFileSync(`${base}.md`, text);
    writeFileSync(`${base}.json`, `${JSON.stringify(result, null, 2)}\n`);
    console.log(`wrote ${base}.md/.json`);
  }
}
