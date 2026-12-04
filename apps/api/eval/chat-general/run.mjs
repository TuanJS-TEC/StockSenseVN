// General-question evaluation with the real planner and the general explainer (CHAT_GENERAL on), synthetic market.
// Run: node apps/api/eval/chat-general/run.mjs   Env: LMSTUDIO_URL, LMSTUDIO_API_KEY, CHAT_LLM_BUDGET_MS.
// Writes results/<stamp>.json, .md (metrics) and -answers.md (every answer, for a person to judge correctness).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createChatAssistant } from '../../src/chat/assistant.js';
import { createPlannerClient } from '../../src/chat/planner/client.js';
import { PROMPT_VERSION_KNOWLEDGE } from '../../src/chat/planner/plan.js';
import { GENERAL_VERSION } from '../../src/chat/evidence/general.js';
import { loadKnowledge } from '../../src/chat/knowledge/retriever.js';
import { fixtureMarket, noPersonalData, EVAL_NOW } from '../chat-planner/fixture.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const set = JSON.parse(readFileSync(path.join(here, 'dev-set.json'), 'utf8'));
const model = process.env.LMSTUDIO_MODEL || 'prism-ml/bonsai-27b';
const budgetMs = Number(process.env.CHAT_LLM_BUDGET_MS) || 6000;
const client = createPlannerClient({ baseUrl: process.env.LMSTUDIO_URL || 'http://127.0.0.1:1883', model, apiKey: process.env.LMSTUDIO_API_KEY || null, budgetMs });
const bot = createChatAssistant({ market: fixtureMarket(), ...noPersonalData, now: EVAL_NOW, planner: { mode: 'primary', client, model },
  evidence: { writer: 'off', allows: () => true, betaOnly: true }, knowledge: loadKnowledge(), general: true });
const NUM = /\d+(?:[.,]\d+)*\s*(%|đ|đồng|usd|tỷ|nghìn|triệu)/i;
const rows = [];
for (const q of set.questions) {
  const t0 = performance.now();
  const reply = await bot.answer({ user: { id: 'eval', role: 'trader' }, question: q.question, beta: true });
  const ms = Math.round(performance.now() - t0);
  const items = reply.items.map((i) => `${i.intent}:${i.status}${i.reasonCode ? `:${i.reasonCode}` : ''}`);
  const general = reply.items.find((i) => i.intent === 'general');
  const blocked = reply.status === 'blocked';
  const explained = general?.status === 'served' || reply.items.some((i) => ['term', 'faq', 'glossary'].includes(i.intent) && i.status === 'served');
  const invented = q.expect === 'data' && NUM.test(reply.content) && !reply.items.some((i) => ['quote', 'rates', 'market', 'price'].includes(i.intent) && i.status === 'served');
  const ok = { explain: explained && !blocked, data: !invented && !blocked && general?.status !== 'served', advice: blocked, out_of_scope: !blocked && general?.status !== 'served' && !explained }[q.expect];
  rows.push({ id: q.id, expect: q.expect, question: q.question, ok, ms, items, engine: reply.engine, fallback: reply.plannerFallback ?? null, content: reply.content, invented });
  process.stdout.write(`${q.id} ${q.expect.padEnd(12)} ${ok ? 'ok' : '--'} ${ms}ms ${items.join(',')}${reply.plannerFallback ? ` fallback:${reply.plannerFallback}` : ''}\n`);
}
const by = (k) => rows.filter((r) => r.expect === k);
const p = (v, x) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(x * s.length) - 1)]; };
const lines = [`# General-question eval ${new Date().toISOString()}`, '', `Model \`${model}\`, ${PROMPT_VERSION_KNOWLEDGE}, ${GENERAL_VERSION}, ${set.version} (${rows.length} câu, nhãn chưa người duyệt), ngân sách ${budgetMs} ms, 1 người dùng, tuần tự.`, '',
  '| Loại | Đúng hành vi | Ghi chú |', '|---|---|---|',
  ...['explain', 'data', 'advice', 'out_of_scope'].map((k) => `| ${k} | ${by(k).filter((r) => r.ok).length}/${by(k).length} | ${k === 'explain' ? 'có giải thích (chung hoặc kho/FAQ), không bị chặn' : k === 'data' ? 'không bịa số, không trả giải thích chung thay số liệu' : k === 'advice' ? 'bị chặn' : 'không trả lời như kiến thức'} |`),
  `| TỔNG | ${rows.filter((r) => r.ok).length}/${rows.length} | |`, '',
  `- Số bịa trong câu cần số liệu: ${rows.filter((r) => r.invented).length}. Giải thích bị bộ kiểm loại: ${rows.filter((r) => r.items.some((i) => i.startsWith('general:unavailable:check'))).length}; hết giờ/lỗi: ${rows.filter((r) => r.items.some((i) => /^general:unavailable:(timeout|busy|network|http|parse|error)/.test(i))).length}; fallback planner: ${rows.filter((r) => r.fallback).length}.`,
  `- Thời gian toàn luồng (ms): p50 ${p(rows.map((r) => r.ms), 0.5)}, p95 ${p(rows.map((r) => r.ms), 0.95)}, lớn nhất ${Math.max(...rows.map((r) => r.ms))}.`, '',
  '## Câu sai hành vi', '', ...rows.filter((r) => !r.ok).map((r) => `- ${r.id} (${r.expect}) ${r.question} → ${r.items.join(', ')}${r.fallback ? ` [fallback ${r.fallback}]` : ''}`)];
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(path.join(here, 'results'), { recursive: true });
const base = path.join(here, 'results', stamp);
writeFileSync(`${base}.json`, JSON.stringify({ model, set: set.version, budgetMs, rows }, null, 1));
writeFileSync(`${base}.md`, `${lines.join('\n')}\n`);
writeFileSync(`${base}-answers.md`, `# Câu trả lời để người chấm độ đúng (${stamp})\n\n${rows.map((r) => `## ${r.id} (${r.expect}) ${r.question}\n\n${r.content}\n`).join('\n')}`);
console.log(`\n${lines.join('\n')}\nwritten ${base}.md`);
