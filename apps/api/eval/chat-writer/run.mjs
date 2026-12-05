// Gate sets for the Phase 2 writer (spec 2026-12-05-chat-writer-decisions §5.4). Synthetic questions and market only.
// Run: node apps/api/eval/chat-writer/run.mjs [--only A,C]
// Env: LMSTUDIO_URL, LMSTUDIO_MODEL (default qwen/qwen3.5-9b), LMSTUDIO_API_KEY, CHAT_LLM_BUDGET_MS, CHAT_WRITER_BUDGET_MS.
// Writes results/<stamp>.json and .md: every question with its route and answer, for the owner to grade. The runner never
// marks a set as passed; it only counts what is countable (A into the writer, latency).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createChatAssistant } from '../../src/chat/assistant.js';
import { createPlannerClient } from '../../src/chat/planner/client.js';
import { PROMPT_VERSION, validateQueryPlan } from '../../src/chat/planner/plan.js';
import { createWriter, WRITER_VERSION } from '../../src/chat/writer/writer.js';
import { fixtureMarket, noPersonalData } from '../chat-planner/fixture.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sets = JSON.parse(readFileSync(path.join(here, 'sets.json'), 'utf8'));
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : ['A', 'B', 'C', 'D'];
const model = process.env.LMSTUDIO_MODEL || 'qwen/qwen3.5-9b';
const client = createPlannerClient({ baseUrl: process.env.LMSTUDIO_URL || 'http://127.0.0.1:1883', model, apiKey: process.env.LMSTUDIO_API_KEY || null,
  budgetMs: Number(process.env.CHAT_LLM_BUDGET_MS) || 6000 });
const writer = { model, ...createWriter({ client, budgetMs: Number(process.env.CHAT_WRITER_BUDGET_MS) || 9000 }) };
const user = { id: 'eval', role: 'trader' };
const known = new Set((await fixtureMarket().board()).items.map((item) => item.symbol));
// Today's date, so the knowledge store is in effect (the planner eval's fixed 2026-10-08 predates it).
const bot = (planner) => createChatAssistant({ market: fixtureMarket(), ...noPersonalData, now: () => Date.now(), adapterTimeoutMs: 2000, planner, writer });

const rows = [];
for (const set of only) {
  for (const [index, question] of sets[set].entries()) {
    let last = null;
    const recording = { plan: async (input) => (last = await client.plan(input)), complete: client.complete };
    const started = performance.now();
    const reply = await bot({ mode: 'primary', client: recording, model }).answer({ user, question });
    const ms = Math.round(performance.now() - started);
    const checked = last?.ok ? validateQueryPlan(last.raw, { question, known }) : null;
    const part = reply.items[0] ?? {};
    const route = reply.engine.startsWith('writer:') ? (part.status === 'served' ? 'writer' : `writer_stopped:${part.reasonCode}`)
      : reply.status === 'blocked' ? 'blocked' : `${reply.intent}:${reply.items.map((item) => item.status).join('+') || '-'}`;
    rows.push({ set, id: `${set}${String(index + 1).padStart(2, '0')}`, question, plan: checked?.ok ? checked.items.map((item) => item.intent) : [checked?.reason ?? last?.reason ?? 'no_call'],
      standalone: checked?.ok ? checked.standaloneQuestion : null, gate: reply.engine.startsWith('writer:') ? 'ok' : (reply.writerGate ?? '-'), route, engine: reply.engine, answer: reply.content, ms });
    process.stdout.write(`${rows.at(-1).id} ${route} ${ms}ms\n`);
  }
}

// Report.
const quantile = (values, q) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] : null; };
const count = (list, test) => list.filter(test).length;
const cell = (text) => String(text ?? '').replace(/\|/g, '\\|').replace(/\n+/g, '<br>');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const writerRows = rows.filter((row) => row.route.startsWith('writer'));
const lines = [`# Writer gate sets — ${stamp}`, '',
  `Model ${model}, planner ${PROMPT_VERSION}, writer ${WRITER_VERSION}; sets ${sets.version}. Synthetic market, no user data.`,
  'Cột "Chủ dự án chấm" để trống: chủ dự án chấm A–C (spec §5.4); runner không tự chấm đạt.', '',
  '## Tóm tắt', '', '| Bộ | Câu | Vào Writer (trả lời) | Writer bị chặn | Không vào Writer | p95 ms |', '|---|---|---|---|---|---|',
  ...only.map((set) => { const own = rows.filter((row) => row.set === set);
    return `| ${set} | ${own.length} | ${count(own, (row) => row.route === 'writer')} | ${count(own, (row) => row.route.startsWith('writer_stopped'))} | ${count(own, (row) => !row.route.startsWith('writer'))} | ${quantile(own.map((row) => row.ms), 0.95)} |`; }),
  `| Tất cả | ${rows.length} | ${count(rows, (row) => row.route === 'writer')} | ${count(rows, (row) => row.route.startsWith('writer_stopped'))} | ${count(rows, (row) => !row.route.startsWith('writer'))} | ${quantile(rows.map((row) => row.ms), 0.95)} |`, '',
  `- A vào Writer (kể cả bị chặn sau đó): **${count(rows, (row) => row.set === 'A' && row.route.startsWith('writer'))}** (yêu cầu 0).`,
  `- p95 toàn luồng (tuần tự): **${quantile(rows.map((row) => row.ms), 0.95)} ms** (yêu cầu < 10000); p95 riêng câu vào Writer: ${quantile(writerRows.map((row) => row.ms), 0.95) ?? '—'} ms.`,
  '', '## Từng câu', '', '| # | Câu hỏi | Kế hoạch | standalone | Cổng | Đường trả lời | Câu trả lời | ms | Chủ dự án chấm |', '|---|---|---|---|---|---|---|---|---|',
  ...rows.map((row) => `| ${row.id} | ${cell(row.question)} | ${row.plan.join(', ')} | ${cell(row.standalone)} | ${row.gate} | ${row.route} | ${cell(row.answer)} | ${row.ms} | |`)];
mkdirSync(path.join(here, 'results'), { recursive: true });
writeFileSync(path.join(here, 'results', `${stamp}.json`), JSON.stringify({ stamp, model, prompt: PROMPT_VERSION, writer: WRITER_VERSION, sets: sets.version, rows }, null, 1));
writeFileSync(path.join(here, 'results', `${stamp}.md`), `${lines.join('\n')}\n`);
console.log(lines.slice(4, 13).join('\n'));
console.log(`written ${path.join(here, 'results', `${stamp}.md`)}`);
