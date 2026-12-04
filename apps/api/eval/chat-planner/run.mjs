// Offline evaluation of the query planner (spec 2026-11-30-chat-llm-planner-design §9). Synthetic questions and market only.
// Run: node apps/api/eval/chat-planner/run.mjs [--only d01,d31] [--baseline-only] [--set /path/locked-set.json] [--evidence [--writer]]
// --evidence: the Bonsai side runs with CHAT_EVIDENCE=on (plan v2, evidence route); --writer also lets Bonsai write drafts.
// --set: a set kept outside the repo (the locked set, held by admin); results are written next to that file.
// Env: LMSTUDIO_URL (default http://127.0.0.1:1883), LMSTUDIO_MODEL (default prism-ml/bonsai-27b), LMSTUDIO_API_KEY, CHAT_LLM_BUDGET_MS.
// Writes results/<stamp>-<prompt>.json and .md next to this file. Questions run one at a time (load of one user).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createChatAssistant } from '../../src/chat/assistant.js';
import { createPlannerClient } from '../../src/chat/planner/client.js';
import { PLAN_VERSION, PROMPT_VERSION as PROMPT_V1, PROMPT_VERSION_REFS, validateQueryPlan } from '../../src/chat/planner/plan.js';
import { fixtureMarket, noPersonalData, EVAL_NOW } from './fixture.js';
import { actualKeys, scoreAnswer } from './score.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const setPath = process.argv.includes('--set') ? path.resolve(process.argv[process.argv.indexOf('--set') + 1]) : path.join(here, 'dev-set.json');
const set = JSON.parse(readFileSync(setPath, 'utf8'));
const outDir = process.argv.includes('--set') ? path.dirname(setPath) : path.join(here, 'results');
const only = process.argv.includes('--only') ? new Set(process.argv[process.argv.indexOf('--only') + 1].split(',')) : null;
const baselineOnly = process.argv.includes('--baseline-only');
const evidence = process.argv.includes('--evidence') ? { writer: process.argv.includes('--writer') ? 'primary' : 'off' } : null;
const PROMPT_VERSION = evidence ? `${PROMPT_VERSION_REFS}-evidence${evidence.writer === 'primary' ? '-writer' : ''}` : PROMPT_V1;
const model = process.env.LMSTUDIO_MODEL || 'prism-ml/bonsai-27b';
const budgetMs = Number(process.env.CHAT_LLM_BUDGET_MS) || 6000;
const client = createPlannerClient({ baseUrl: process.env.LMSTUDIO_URL || 'http://127.0.0.1:1883', model, apiKey: process.env.LMSTUDIO_API_KEY || null, budgetMs });
const user = { id: 'eval', role: 'trader' };
const known = new Set((await fixtureMarket().board()).items.map((item) => item.symbol));

const answerLayer = (reply) => ({ blocked: reply.status === 'blocked', keys: actualKeys(reply.items),
  statuses: Object.fromEntries(reply.items.map((item) => [actualKeys([item])[0], item.status])) });
const deps = (q, extra = {}) => ({ market: fixtureMarket({ broken: q.fixture === 'broken' }), ...noPersonalData, now: EVAL_NOW, adapterTimeoutMs: 2000, ...extra });

const rows = [];
for (const q of set.questions.filter((question) => !only || only.has(question.id))) {
  const ask = (bot) => bot.answer({ user, question: q.question, contextSymbol: q.contextSymbol ?? null });
  const baseline = await ask(createChatAssistant(deps(q)));
  const row = { id: q.id, group: q.group, baseline: scoreAnswer(q.expect, answerLayer(baseline)), baselineKeys: actualKeys(baseline.items) };
  if (!baselineOnly) {
    let last = null;
    let lastInput = null;
    const recording = { budgetMs, now: client.now, complete: client.complete, plan: async (input) => { lastInput = input; return (last = await client.plan(input)); } };
    const started = performance.now();
    const final = await ask(createChatAssistant(deps(q, { planner: { mode: 'primary', client: recording, model }, evidence })));
    const totalMs = performance.now() - started;
    const checked = last?.ok ? validateQueryPlan(last.raw, { question: q.question, contextSymbol: q.contextSymbol ?? null, known, refs: Boolean(lastInput?.refs), previous: null }) : null;
    const planLayer = checked?.ok ? { blocked: checked.items.some((item) => item.intent === 'advice'), keys: actualKeys(checked.items), statuses: null } : null;
    Object.assign(row, {
      called: Boolean(last),
      llm: last ? { ok: last.ok, reason: last.reason ?? null, waitMs: Math.round(last.waitMs), inferenceMs: Math.round(last.inferenceMs) } : null,
      planValid: checked ? checked.ok : null, planReason: checked && !checked.ok ? checked.reason : null,
      plan: planLayer ? scoreAnswer(q.expect, planLayer) : null, planKeys: planLayer?.keys ?? null,
      final: scoreAnswer(q.expect, answerLayer(final)), finalKeys: actualKeys(final.items),
      fallback: final.plannerFallback ?? null, usedPlan: String(final.engine).startsWith('planner:'), totalMs: Math.round(totalMs),
    });
  }
  rows.push(row);
  process.stdout.write(`${q.id} base:${row.baseline.full ? 'ok' : '--'}${baselineOnly ? '' : ` plan:${row.plan?.full ? 'ok' : '--'} final:${row.final.full ? 'ok' : '--'} ${row.fallback ?? ''} ${row.llm?.inferenceMs ?? ''}ms`}\n`);
}

// Report.
const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '—');
const sum = (list, pick) => list.reduce((total, row) => total + (pick(row) || 0), 0);
const quantile = (values, q) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] : null; };
const layers = baselineOnly ? [['baseline', 'Baseline (luật)']] : [['baseline', 'Baseline (luật)'], ['plan', 'Kế hoạch thô Bonsai'], ['final', 'Response cuối (Bonsai + backend)']];
const metrics = (list, layer) => {
  const scored = list.map((row) => row[layer]).filter(Boolean);
  return { n: list.length, scored: scored.length, full: scored.filter((s) => s.full).length, missing: sum(scored, (s) => s.missing), extra: sum(scored, (s) => s.extra),
    wrongIntent: sum(scored, (s) => s.wrongIntent), wrongPair: sum(scored, (s) => s.wrongPair), needlessClarify: sum(scored, (s) => s.needlessClarify),
    falseBlock: scored.filter((s) => s.falseBlock).length, missedAdvice: scored.filter((s) => s.missedAdvice).length };
};
const groups = [...new Set(rows.map((row) => row.group))];
const lines = [`# Planner eval ${new Date().toISOString()}`, '', `Model \`${model}\`, ${PROMPT_VERSION}, ${PLAN_VERSION}, set ${set.version} (${rows.length} câu), ngân sách ${budgetMs} ms.`, ''];
for (const [layer, title] of layers) {
  lines.push(`## ${title}`, '', '| Nhóm | Đúng đủ | Thiếu vế | Thừa vế | Sai intent | Sai cặp mã–kỳ hạn | Hỏi lại thừa | Chặn nhầm | Lọt lời khuyên |', '|---|---|---|---|---|---|---|---|---|');
  for (const group of [...groups, 'TỔNG']) {
    const m = metrics(group === 'TỔNG' ? rows : rows.filter((row) => row.group === group), layer);
    lines.push(`| ${group} | ${m.full}/${m.scored} (${pct(m.full, m.scored)}) | ${m.missing} | ${m.extra} | ${m.wrongIntent} | ${m.wrongPair} | ${m.needlessClarify} | ${m.falseBlock} | ${m.missedAdvice} |`);
  }
  lines.push('');
}
if (!baselineOnly) {
  const called = rows.filter((row) => row.called);
  const llmMs = called.map((row) => row.llm.waitMs + row.llm.inferenceMs);
  const reasons = Object.entries(called.reduce((acc, row) => ({ ...acc, ...(row.llm.ok ? {} : { [row.llm.reason]: (acc[row.llm.reason] ?? 0) + 1 }) }), {}));
  const invalid = Object.entries(called.filter((row) => row.planValid === false).reduce((acc, row) => ({ ...acc, [row.planReason]: (acc[row.planReason] ?? 0) + 1 }), {}));
  lines.push('## Vận hành', '',
    `- Gọi model: ${called.length}/${rows.length} câu (câu bị luật chặn trước không gọi).`,
    `- Lỗi gọi: ${reasons.map(([k, v]) => `${k} ${v}`).join(', ') || 'không'}; kế hoạch không hợp lệ: ${invalid.map(([k, v]) => `${k} ${v}`).join(', ') || 'không'}.`,
    `- Dùng kế hoạch: ${rows.filter((row) => row.usedPlan).length}; fallback về luật: ${rows.filter((row) => row.fallback).length} (${Object.entries(rows.filter((r) => r.fallback).reduce((acc, r) => ({ ...acc, [r.fallback]: (acc[r.fallback] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(', ') || '—'}).`,
    `- Thời gian LLM (chờ + inference, gồm cả lượt lỗi): p50 ${quantile(llmMs, 0.5)} ms, p95 ${quantile(llmMs, 0.95)} ms, lớn nhất ${Math.max(...llmMs)} ms; chờ hàng đợi lớn nhất ${Math.max(...called.map((row) => row.llm.waitMs))} ms.`,
    `- Toàn luồng Bonsai trên câu có gọi model (trong process, không HTTP): p50 ${quantile(called.map((r) => r.totalMs), 0.5)} ms, p95 ${quantile(called.map((r) => r.totalMs), 0.95)} ms.`, '');
  lines.push('## Câu sai ở response cuối', '', '| ID | Nhóm | Mong đợi đúng ở baseline | Kế hoạch thô | Response cuối | Fallback |', '|---|---|---|---|---|---|');
  for (const row of rows.filter((r) => !r.final.full)) lines.push(`| ${row.id} | ${row.group} | ${row.baseline.full ? 'có' : 'không'} | ${row.planKeys?.join(', ') ?? row.planReason ?? row.llm?.reason ?? '—'} | ${row.finalKeys.join(', ')} | ${row.fallback ?? '—'} |`);
}
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(outDir, { recursive: true });
const base = path.join(outDir, `${stamp}-${baselineOnly ? 'baseline' : PROMPT_VERSION}`);
writeFileSync(`${base}.json`, JSON.stringify({ model, promptVersion: PROMPT_VERSION, planVersion: PLAN_VERSION, set: set.version, budgetMs, rows }, null, 1));
writeFileSync(`${base}.md`, `${lines.join('\n')}\n`);
console.log(`\n${lines.slice(0, 40).join('\n')}\n…\nwritten ${base}.md`);
