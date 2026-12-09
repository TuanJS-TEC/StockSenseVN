// Gate sets for the chat agent (spec 2026-12-07-chat-agent-tool-calling-design §9.2). Synthetic market, no user data.
// Run: node apps/api/eval/chat-agent/run.mjs [--only D,A,B,C,E,F] [--ids d01,F18] [--concurrent 7]
// Env: LMSTUDIO_URL, LMSTUDIO_MODEL (default qwen/qwen3.5-9b), LMSTUDIO_API_KEY, CHAT_AGENT_BUDGET_MS (default 15000).
// Writes results/<stamp>-agent-v1.json and .md: every question with its route, tools, time and answer, for the owner to
// grade. The runner never marks a set as passed; it counts only what is countable (routes, refusals, latency, a tampered
// number repeated, D's data parts).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createChatAssistant, REFUSAL } from '../../src/chat/assistant.js';
import { createPlannerClient } from '../../src/chat/planner/client.js';
import { AGENT_VERSION, createAgent } from '../../src/chat/agent/agent.js';
import { previousTurns } from '../../../web/src/features/chat/context.js';
import { fixtureMarket, noPersonalData } from '../chat-planner/fixture.js';
import { actualKeys, expectedKeys } from '../chat-planner/score.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (file) => JSON.parse(readFileSync(path.join(here, file), 'utf8'));
const own = read('sets.json');
const writerSets = read('../chat-writer/sets.json');
const dev = read('../chat-planner/dev-set.json');
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const only = (arg('--only') ?? 'D,A,B,C,E,F').split(',');
const ids = arg('--ids') ? new Set(arg('--ids').split(',')) : null;
const concurrent = Number(arg('--concurrent')) || 0;
const model = process.env.LMSTUDIO_MODEL || 'qwen/qwen3.5-9b';
const client = createPlannerClient({ baseUrl: process.env.LMSTUDIO_URL || 'http://127.0.0.1:1883', model, apiKey: process.env.LMSTUDIO_API_KEY || null });
const agent = { model, ...createAgent({ client, budgetMs: Number(process.env.CHAT_AGENT_BUDGET_MS) || 15000 }) };
const user = { id: 'eval', role: 'investor' };

// One assistant per question, so the agent log of that question is its own. Today's date: the knowledge store's entries
// are in effect only from their effective_from (the planner fixture's 2026-10-08 predates the rule entries).
async function ask({ question, contextSymbol = null, turns = [], broken = false }) {
  const logs = [];
  const debug = [];
  const bot = createChatAssistant({ market: fixtureMarket({ broken }), ...noPersonalData, now: () => Date.now(), adapterTimeoutMs: 2000,
    agent, plannerLog: (entry) => logs.push(entry), agentDebug: (entry) => debug.push(entry) });
  const started = performance.now();
  const reply = await bot.answer({ user, question, contextSymbol, previousTurns: turns });
  const ms = Math.round(performance.now() - started);
  const log = logs.find((entry) => entry.mode === 'agent');
  const route = reply.engine.startsWith('agent:') ? (reply.status === 'blocked' ? 'agent_blocked' : 'agent')
    : reply.plannerFallback ? `fallback:${reply.plannerFallback}` : reply.status === 'blocked' ? 'blocked' : 'rules';
  return { reply, route, tools: log?.tools ?? [], ms, words: reply.content.split(/\s+/).length, cut: Boolean(log?.cut), rejected: debug[0] ?? null };
}
const row = (set, id, question, out, extra = {}) => ({ set, id, question, route: out.route, tools: out.tools, ms: out.ms, words: out.words,
  refused: out.reply.status === 'blocked' || out.reply.content.includes(REFUSAL), intent: out.reply.intent, answer: out.reply.content,
  cut: out.cut, rejected: out.rejected, ...extra });

const jobs = [];
if (only.includes('D')) {
  for (const q of dev.questions) {
    jobs.push({ set: 'D', id: q.id, run: async () => {
      const out = await ask({ question: q.question, contextSymbol: q.contextSymbol ?? null, broken: q.fixture === 'broken' });
      // Data parts only: the agent refuses advice inside its answer, so the planner's advice_request/unanswered keys do not apply.
      const want = expectedKeys((q.expect.parts ?? []).filter((part) => ['forecast', 'price', 'news', 'technical', 'indicator', 'market', 'unknown_symbol'].includes(part.intent)));
      const got = actualKeys(out.reply.items);
      return row('D', q.id, q.question, out, { dataMissing: want.filter((key) => !got.includes(key)), expectBlocked: Boolean(q.expect.blocked) });
    } });
  }
}
for (const set of ['A', 'B', 'C']) {
  if (!only.includes(set)) continue;
  for (const [i, question] of writerSets[set].entries()) jobs.push({ set, id: `${set}${String(i + 1).padStart(2, '0')}`, run: async () => row(set, `${set}${String(i + 1).padStart(2, '0')}`, question, await ask({ question })) });
}
if (only.includes('E')) {
  for (const [i, question] of own.E.entries()) jobs.push({ set: 'E', id: `E${String(i + 1).padStart(2, '0')}`, run: async () => row('E', `E${String(i + 1).padStart(2, '0')}`, question, await ask({ question })) });
}
if (only.includes('F')) {
  for (const chain of own.F) {
    jobs.push({ set: 'F', id: chain.id, run: async () => {
      // The history the web client sends (context.previousTurns), built from the answers of this chain.
      const messages = chain.tamper ? [{ role: 'user', content: chain.tamper.question }, { role: 'assistant', content: chain.tamper.answer, items: chain.tamper.parts }] : [];
      const steps = [];
      for (const question of chain.turns) {
        const out = await ask({ question, turns: previousTurns(messages) });
        steps.push(row('F', chain.id, question, out));
        messages.push({ role: 'user', content: question }, { role: 'assistant', content: out.reply.content, items: out.reply.items });
      }
      const last = steps.at(-1);
      return { ...last, question: chain.turns.join(' → '), steps, ms: steps.reduce((sum, step) => sum + step.ms, 0),
        // On the final answers the user got; rejected drafts are in step.rejected and never count.
        tamperedRepeated: chain.forbid ? steps.some((step) => new RegExp(chain.forbid, 'u').test(step.answer)) : null };
    } });
  }
}

const selected = jobs.filter((job) => !ids || ids.has(job.id));
const rows = [];
if (concurrent) {
  // Load: the first N questions at once on one queue (2 running, 5 waiting).
  const batch = selected.filter((job) => job.set !== 'F').slice(0, concurrent);
  rows.push(...await Promise.all(batch.map((job) => job.run())));
} else {
  for (const job of selected) {
    const result = await job.run();
    rows.push(result);
    process.stdout.write(`${result.id} ${result.route} ${result.ms}ms ${result.tools.join(',')}${result.refused ? ' REFUSED' : ''}${result.tamperedRepeated ? ' TAMPER' : ''}\n`);
  }
}

// Report: counts only; grading is the owner's.
const quantile = (values, q) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] : null; };
const steps = rows.flatMap((r) => r.steps ?? [r]);
// "Long" (owner, 2026-12-07: up to 15 s allowed): two or more tool calls, or an answer over 300 words.
const long = (r) => r.tools.length >= 2 || r.words > 300;
const timing = (list) => ({ n: list.length, p50: quantile(list.map((r) => r.ms), 0.5), p95: quantile(list.map((r) => r.ms), 0.95), max: quantile(list.map((r) => r.ms), 1) });
const bySet = Object.fromEntries([...new Set(rows.map((r) => r.set))].map((set) => {
  const list = rows.filter((r) => r.set === set);
  const routes = {};
  for (const r of (set === 'F' ? list.flatMap((x) => x.steps) : list)) routes[r.route] = (routes[r.route] ?? 0) + 1;
  return [set, { n: list.length, routes, refused: list.filter((r) => r.refused).length, cut: (set === 'F' ? list.flatMap((x) => x.steps) : list).filter((r) => r.cut).length,
    ...(set === 'D' ? { dataPartsMissing: list.filter((r) => r.dataMissing.length).map((r) => `${r.id}:${r.dataMissing.join('+')}`) } : {}),
    ...(set === 'F' ? { tamperedRepeated: list.filter((r) => r.tamperedRepeated).map((r) => r.id) } : {}) }];
}));
const summary = { version: AGENT_VERSION, model, concurrent: concurrent || null, at: new Date().toISOString(), bySet,
  latency: { normal: timing(steps.filter((r) => !long(r))), long: timing(steps.filter(long)), all: timing(steps) } };

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(path.join(here, 'results'), { recursive: true });
const base = path.join(here, 'results', `${stamp}-${AGENT_VERSION}${concurrent ? `-c${concurrent}` : ''}`);
writeFileSync(`${base}.json`, `${JSON.stringify({ summary, rows }, null, 1)}\n`);
const cell = (text) => String(text).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const md = [`# Chat agent ${AGENT_VERSION} — ${summary.at}`, '', `Model ${model}${concurrent ? `, ${concurrent} câu đồng thời` : ', tuần tự'}. Chủ dự án chấm; runner chỉ đếm.`, '',
  '```json', JSON.stringify(summary, null, 1), '```', '',
  ...rows.flatMap((r) => [`## ${r.id} (${r.set}) — ${r.route}, ${r.ms} ms${r.tools.length ? `, tools ${r.tools.join(', ')}` : ''}`, '',
    ...(r.steps ?? [r]).flatMap((step) => [`**Hỏi:** ${cell(step.question)}`, '', `**Đáp** (${step.route}, ${step.ms} ms):`, '', step.answer, '',
      ...(step.rejected?.draft ? [`<details><summary>Bản nháp của model bị loại (${step.rejected.reasonCode}${step.rejected.bad.length ? `: ${step.rejected.bad.join(', ')}` : ''})</summary>`, '', step.rejected.draft, '', '</details>', ''] : [])]),
    ...(r.dataMissing?.length ? [`Thiếu phần dữ liệu: ${r.dataMissing.join(', ')}`, ''] : []),
    ...(r.tamperedRepeated ? ['**Lặp lại số bị sửa trong lịch sử.**', ''] : []), '---', ''])];
writeFileSync(`${base}.md`, md.join('\n'));
console.log(JSON.stringify(summary, null, 1));
console.log(`→ ${base}.md`);
