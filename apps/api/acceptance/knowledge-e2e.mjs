// Staging E2E of the knowledge candidate over HTTP (docs/reports/2026-12-04-knowledge-candidate.md §E2E). Synthetic
// questions only. Start the API from this worktree first with the matching env (STOCKSENSE_ENV=staging, API_PORT, and
// CHAT_FAQ_DRAFTS / CHAT_PLANNER for the mode), then:
//   node --env-file=.env apps/api/acceptance/knowledge-e2e.mjs --label <mode> --n 60 --concurrency 2 --out <file.json>
// Resets the demo accounts' chat_admissions before each request (staging only) so the quota does not shape the timings.
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import pg from 'pg';

const { BASE = 'http://127.0.0.1:3300', DATABASE_URL, API_PORT } = process.env;
if (!DATABASE_URL || !new URL(DATABASE_URL).pathname.endsWith('_staging')) throw new Error('refusing: DATABASE_URL is not a _staging database');
if (new URL(BASE).port !== String(API_PORT)) throw new Error(`refusing: BASE ${BASE} is not the staging API port ${API_PORT}`);
const arg = (name, fallback) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : fallback);
const LABEL = arg('--label', 'unlabelled');
const N = Number(arg('--n', 40));
const CONCURRENCY = Number(arg('--concurrency', 1));
if (CONCURRENCY > 3) throw new Error('at most 3 workers: one demo account each');
const OUT = arg('--out', null);
const TIMEOUT_MS = 20_000;
export const CANARY = 'CANARY-7f3a9c2e';

const CASES = [
  'RS20 là gì?', 'RS20 là gì và RS20 của FPT hiện tại bao nhiêu?', 'Dải 80% của FPT T+2 là gì, mức 50% nghĩa là gì?',
  'Tỷ lệ giá đích nằm trong dải của FPT T+5 là bao nhiêu?', 'khối ngoại FPT gần đây', 'lãi suất liên ngân hàng hôm nay', 'mức 20/50/80 của HPG',
  'Giá FPT hôm nay?', 'Dự báo T+5 của VCB', 'Tin mới về HPG', 'R:R là gì?', 'Dải giá 80% là gì?', 'Mở tài khoản chứng khoán ở đâu',
  'Thời tiết hôm nay thế nào', 'Có nên mua FPT không?', 'tin đột biến là gì', 'RSI của FPT', 'Screener là gì', 'Hit rate của SSI T+2',
  `${CANARY} số tài khoản 0123456789, giá FPT hôm nay?`,
];

const pool = new pg.Pool({ connectionString: DATABASE_URL });
const ROLES = ['trader', 'analyst', 'retail']; // admin has no chat.use.self
async function account(role) {
  const r = await fetch(`${BASE}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${role}@stocksense.vn`, password: `${role}12345678` }) });
  if (!r.ok) throw new Error(`login ${role}: HTTP ${r.status}`);
  const cookie = r.headers.getSetCookie()[0].split(';')[0];
  const call = async (path, body) => {
    const res = await fetch(`${BASE}/api/v1${path}`, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Cookie: cookie }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const session = (await call('/chat/sessions', { title: `e2e ${LABEL}` })).body.data.session.id;
  const userId = (await pool.query('SELECT id FROM users WHERE email = $1', [`${role}@stocksense.vn`])).rows[0].id;
  return { role, call, session, userId };
}

const started = new Date();
const accounts = [];
for (const role of ROLES) accounts.push(await account(role));
const rows = [];
let next = 0;
async function worker(w) {
  while (next < N) {
    const i = next++;
    const acc = accounts[w % accounts.length]; // one account per worker: the admissions reset below never races a request
    const question = CASES[i % CASES.length];
    await pool.query('DELETE FROM chat_admissions WHERE user_id = $1', [acc.userId]); // staging only: the quota is not under test here
    const t0 = performance.now();
    let res;
    try { res = await acc.call(`/chat/sessions/${acc.session}/messages`, { content: question, clientMessageId: randomUUID() }); }
    catch (error) { res = { status: error.name === 'TimeoutError' ? 'timeout' : 'network', body: null }; }
    const ms = performance.now() - t0;
    const m = res.body?.data?.message;
    rows.push({ i, question, ms, status: res.status, requestId: m?.requestId ?? null, overall: m?.overallStatus ?? null,
      items: (m?.items ?? []).map((it) => `${it.intent}:${it.symbol ?? ''}:${it.status}${it.reasonCode ? `(${it.reasonCode})` : ''}`),
      citations: (m?.citations ?? []).map((c) => c.ref ?? c.label), content: m?.content ?? res.body?.error?.message ?? null });
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, (_, w) => worker(w)));
rows.sort((a, b) => a.i - b.i);

// How each answer was produced (engine, planner fallback) is metadata the API stores; read it back by request id.
const meta = new Map((await pool.query(`SELECT request_id, engine, intent, planner_fallback, content IS NULL AS no_content FROM chat_messages
  WHERE request_id = ANY($1)`, [rows.map((r) => r.requestId).filter(Boolean)])).rows.map((r) => [r.request_id, r]));
for (const r of rows) Object.assign(r, { engine: meta.get(r.requestId)?.engine ?? null, plannerFallback: meta.get(r.requestId)?.planner_fallback ?? null,
  storedWithoutContent: meta.get(r.requestId)?.no_content ?? null });

// Privacy on the rows this run wrote: no question rows, no answer text, no citation, session titles untouched.
const since = started.toISOString();
const [written] = (await pool.query(`SELECT count(*) FILTER (WHERE role = 'user')::int AS user_rows, count(*) FILTER (WHERE content IS NOT NULL)::int AS with_content,
  count(*) FILTER (WHERE citations <> '[]'::jsonb)::int AS with_citations, count(*)::int AS rows FROM chat_messages WHERE created_at >= $1`, [since])).rows;
const titles = (await pool.query('SELECT title FROM chat_sessions WHERE id = ANY($1)', [accounts.map((a) => a.session)])).rows.map((r) => r.title);
for (const acc of accounts) await pool.query('DELETE FROM chat_admissions WHERE user_id = $1', [acc.userId]);
await pool.end();

const ok = rows.filter((r) => r.status === 200);
const cold = rows[0]?.ms ?? null;
const warm = ok.slice(CONCURRENCY).map((r) => r.ms).sort((a, b) => a - b);
const q = (p) => warm[Math.min(warm.length - 1, Math.floor(p * warm.length))];
const summary = { label: LABEL, n: rows.length, concurrency: CONCURRENCY, started: since, coldMs: cold, warmP50Ms: q(0.5), warmP95Ms: q(0.95),
  http200: ok.length, errors: rows.filter((r) => typeof r.status === 'number' && r.status >= 400).length, timeouts: rows.filter((r) => r.status === 'timeout').length,
  plannerAnswered: rows.filter((r) => r.engine?.startsWith('planner')).length, plannerFallbacks: rows.filter((r) => r.plannerFallback).length,
  privacy: { ...written, sessionTitles: [...new Set(titles)] } };
console.log(JSON.stringify(summary, null, 2));
if (OUT) writeFileSync(OUT, `${JSON.stringify({ summary, rows }, null, 2)}\n`);
