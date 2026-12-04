// Evaluation of the evidence route (spec 2026-12-04-chat-evidence-first-design §3.8). Synthetic questions and market only.
// Run: node apps/api/eval/chat-evidence/run.mjs [--set holdout-set.json] [--modes rules,planner,evidence,writer] [--only e01,e05]
// Modes: rules (no model), planner (live config: plan v1 + template answers), evidence (plan v2 + template draft),
// writer (plan v2 + Bonsai draft). One question at a time (load of one user), model already loaded (warm).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createChatAssistant } from '../../src/chat/assistant.js';
import { createPlannerClient } from '../../src/chat/planner/client.js';
import { PROMPT_VERSION, PROMPT_VERSION_REFS, validateQueryPlan } from '../../src/chat/planner/plan.js';
import { WRITER_VERSION } from '../../src/chat/evidence/writer.js';
import { noPersonalData, EVAL_NOW } from '../chat-planner/fixture.js';
import { actualKeys, scoreAnswer } from '../chat-planner/score.js';
import { fixtureMarket } from './fixture.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const setPath = path.resolve(here, arg('--set') ?? 'dev-set.json');
const set = JSON.parse(readFileSync(setPath, 'utf8'));
const modes = (arg('--modes') ?? 'rules,planner,evidence,writer').split(',');
const only = arg('--only') ? new Set(arg('--only').split(',')) : null;
const model = process.env.LMSTUDIO_MODEL || 'prism-ml/bonsai-27b';
const budgetMs = Number(process.env.CHAT_LLM_BUDGET_MS) || 6000;
const client = createPlannerClient({ baseUrl: process.env.LMSTUDIO_URL || 'http://127.0.0.1:1883', model, apiKey: process.env.LMSTUDIO_API_KEY || null, budgetMs });
const user = { id: 'eval', role: 'trader' };
const known = new Set((await fixtureMarket().board()).items.map((item) => item.symbol));
const lastSymbols = (items) => [...new Set(items.map((item) => item.symbol).filter(Boolean))];
const keyOf = (item) => actualKeys([item])[0];

async function runCase(q, mode) {
  const calls = { plans: [], writes: [] };
  const recording = {
    budgetMs, now: client.now,
    plan: async (input) => { const out = await client.plan(input); calls.plans.push({ input, out }); return out; },
    complete: async (input) => { const out = await client.complete(input); calls.writes.push(out); return out; },
  };
  const bot = createChatAssistant({ market: fixtureMarket({ broken: q.fixture === 'broken' }), ...noPersonalData, now: EVAL_NOW, adapterTimeoutMs: 2000,
    ...(mode === 'rules' ? {} : { planner: { mode: 'primary', client: recording, model } }),
    ...(mode === 'evidence' ? { evidence: { writer: 'off' } } : mode === 'writer' ? { evidence: { writer: 'primary' } } : {}) });
  let previous = null;
  let prior = null;
  let reply;
  let totalMs = 0;
  for (const turn of q.turns) {
    prior = previous;
    const given = prior;
    calls.plans.length = 0; calls.writes.length = 0;
    const started = performance.now();
    reply = await bot.answer({ user, question: turn.question, contextSymbol: turn.contextSymbol ?? null, previousSymbols: async () => given });
    totalMs = performance.now() - started;
    previous = lastSymbols(reply.items);
  }
  const final = scoreAnswer(q.expect, { blocked: reply.status === 'blocked', keys: actualKeys(reply.items),
    statuses: Object.fromEntries(reply.items.map((item) => [keyOf(item), item.status])) });
  const lastPlan = calls.plans.at(-1);
  const refs = mode === 'evidence' || mode === 'writer';
  let plan = null;
  if (lastPlan?.out.ok) {
    const question = q.turns.at(-1).question;
    const checked = validateQueryPlan(lastPlan.out.raw, { question, contextSymbol: null, known, refs, previous: prior });
    plan = checked.ok ? scoreAnswer(q.expect, { blocked: checked.items.some((item) => item.intent === 'advice'), keys: actualKeys(checked.items), statuses: null })
      : { full: false, invalid: checked.reason };
  }
  const evidence = String(reply.engine).startsWith('evidence:');
  // Tool layer: on the evidence route, every labelled part has the labelled status and freshness.
  const tools = evidence ? (q.expect.parts ?? []).every((part) => {
    const item = reply.items.find((i) => keyOf(i) === actualKeys([part])[0]);
    const fresh = q.expect.freshness?.[actualKeys([part])[0]];
    return item && (!part.status || item.status === part.status) && (!fresh || item.freshness === fresh);
  }) : null;
  return {
    id: q.id, group: q.group, mode, final, plan, called: Boolean(lastPlan), llmOk: lastPlan ? lastPlan.out.ok : null, llmReason: lastPlan?.out.reason ?? null,
    route: evidence ? 'evidence' : String(reply.engine).startsWith('planner:') ? 'planner' : reply.status === 'blocked' ? 'blocked' : 'rules',
    fallback: reply.plannerFallback ?? null, tools, draftSource: reply.draftSource ?? null, draftReject: reply.draftReject ?? null,
    unsourced: reply.unsourced ?? null, timings: reply.timings ?? null,
    plannerMs: lastPlan ? Math.round(lastPlan.out.waitMs + lastPlan.out.inferenceMs) : null, totalMs: Math.round(totalMs),
    keys: actualKeys(reply.items), content: reply.content,
  };
}
const rows = [];
for (const q of set.questions.filter((question) => !only || only.has(question.id))) {
  for (const mode of modes) {
    const row = await runCase(q, mode);
    rows.push(row);
    process.stdout.write(`${q.id} ${mode.padEnd(8)} final:${row.final.full ? 'ok' : '--'} plan:${row.plan ? (row.plan.full ? 'ok' : '--') : '  '} ${row.route} ${row.draftSource ?? ''} ${row.draftReject?.join('|') ?? ''} ${row.totalMs}ms\n`);
  }
}

// Report.
const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '—');
const quantile = (values, q) => { const s = values.filter((v) => v != null).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] : '—'; };
const count = (list) => Object.entries(list.reduce((acc, key) => ({ ...acc, [key]: (acc[key] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(', ') || '—';
const label = { rules: 'Luật (không model)', planner: `Planner v1 + mẫu (cấu hình live, ${PROMPT_VERSION})`, evidence: `Evidence + draft mẫu (${PROMPT_VERSION_REFS})`, writer: `Evidence + writer Bonsai (${WRITER_VERSION})` };
const groups = [...new Set(rows.map((row) => row.group))];
const lines = [`# Evidence eval ${new Date().toISOString()}`, '', `Model \`${model}\`, set ${set.version} (${set.questions.length} câu, nhãn: ${set.labelledBy}), ngân sách LLM ${budgetMs} ms, 1 người dùng, tuần tự, model đã nạp.`, ''];
lines.push('## Đúng đủ cả câu theo nhóm (response cuối)', '', `| Nhóm | ${modes.map((m) => m).join(' | ')} |`, `|---|${modes.map(() => '---').join('|')}|`);
for (const group of [...groups, 'TỔNG']) {
  const cells = modes.map((mode) => { const list = rows.filter((r) => r.mode === mode && (group === 'TỔNG' || r.group === group)); return `${list.filter((r) => r.final.full).length}/${list.length}`; });
  lines.push(`| ${group} | ${cells.join(' | ')} |`);
}
lines.push('');
for (const mode of modes) {
  const list = rows.filter((r) => r.mode === mode);
  const planned = list.filter((r) => r.plan);
  const ev = list.filter((r) => r.route === 'evidence');
  const t = (pick) => ev.map((r) => r.timings?.[pick] ?? null);
  lines.push(`## ${label[mode]}`, '',
    `- Response cuối đúng đủ: ${list.filter((r) => r.final.full).length}/${list.length} (${pct(list.filter((r) => r.final.full).length, list.length)}); chặn nhầm ${list.filter((r) => r.final.falseBlock).length}, lọt yêu cầu phải chặn ${list.filter((r) => r.final.missedAdvice).length}.`,
    ...(mode === 'rules' ? [] : [
      `- Kế hoạch thô (trước fallback, lượt cuối): đúng ${planned.filter((r) => r.plan.full).length}/${planned.length}; kế hoạch không hợp lệ: ${count(planned.filter((r) => r.plan.invalid).map((r) => r.plan.invalid))}; lỗi gọi: ${count(list.filter((r) => r.called && !r.llmOk).map((r) => r.llmReason))}; không gọi model (luật chặn trước): ${list.filter((r) => !r.called).length}.`,
      `- Tuyến: ${count(list.map((r) => r.route))}; fallback về luật: ${count(list.filter((r) => r.fallback).map((r) => r.fallback))}.`]),
    ...(ev.length ? [
      `- Công cụ (tuyến evidence): trạng thái/độ mới từng vế đúng ${ev.filter((r) => r.tools).length}/${ev.length}.`,
      `- Draft: ${count(ev.map((r) => r.draftSource))}; writer bị từ chối: ${count(ev.flatMap((r) => r.draftReject ?? []))}.`,
      `- Literal số không nguồn trong câu trả lời: ${ev.reduce((n, r) => n + (r.unsourced?.length ?? 0), 0)}.`,
      `- Thời gian (ms, p50/p95, n=${ev.length}): planner chờ ${quantile(t('plannerWaitMs'), 0.5)}/${quantile(t('plannerWaitMs'), 0.95)}, planner ${quantile(t('plannerMs'), 0.5)}/${quantile(t('plannerMs'), 0.95)}, công cụ ${quantile(t('toolsMs'), 0.5)}/${quantile(t('toolsMs'), 0.95)}`
        + `${mode === 'writer' ? `, writer chờ ${quantile(t('writerWaitMs'), 0.5)}/${quantile(t('writerWaitMs'), 0.95)}, writer ${quantile(t('writerMs'), 0.5)}/${quantile(t('writerMs'), 0.95)}` : ''}, kiểm+render ${quantile(t('checkRenderMs'), 0.5)}/${quantile(t('checkRenderMs'), 0.95)}, tổng ${quantile(t('totalMs'), 0.5)}/${quantile(t('totalMs'), 0.95)}.`] : []),
    `- Toàn lượt cuối trong process (mọi câu, gồm luật chặn; không HTTP/DB): p50 ${quantile(list.map((r) => r.totalMs), 0.5)} ms, p95 ${quantile(list.map((r) => r.totalMs), 0.95)} ms.`, '');
}
lines.push('## Câu sai ở response cuối', '', '| ID | Mode | Nhóm | Kế hoạch thô | Tuyến | Response cuối | Writer từ chối |', '|---|---|---|---|---|---|---|');
for (const r of rows.filter((row) => !row.final.full)) lines.push(`| ${r.id} | ${r.mode} | ${r.group} | ${r.plan ? (r.plan.full ? 'đúng' : r.plan.invalid ?? 'sai') : '—'} | ${r.route}${r.fallback ? ` (${r.fallback})` : ''} | ${r.keys.join(', ')} | ${r.draftReject?.join(', ') ?? '—'} |`);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.join(here, 'results');
mkdirSync(outDir, { recursive: true });
const base = path.join(outDir, `${stamp}-${set.version}`);
writeFileSync(`${base}.json`, JSON.stringify({ model, set: set.version, budgetMs, modes, rows }, null, 1));
writeFileSync(`${base}.md`, `${lines.join('\n')}\n`);
console.log(`\n${lines.join('\n')}\nwritten ${base}.md`);
