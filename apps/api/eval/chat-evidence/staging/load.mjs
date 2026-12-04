// Load scenarios on the STAGING beta instance. Usage: node load.mjs <staging DATABASE_URL> <scenario> <accounts,comma> <rounds> <concurrency per round>
import { readFileSync } from 'node:fs';
const R = new URL('../../../../../', import.meta.url).pathname;
const pg = (await import(R + 'node_modules/pg/lib/index.js')).default;
const [url, scenario, names, rounds, conc] = process.argv.slice(2);
if (!new URL(url).pathname.endsWith('_staging')) throw new Error('staging only');
const db = new pg.Pool({ connectionString: url });
const base = 'http://127.0.0.1:3001/api/v1';
const accounts = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS ?? new URL('./accounts.json', import.meta.url)));
const QUESTIONS = ['Giá FPT hôm nay và dải T+2 của FPT', 'Dự báo HPG T+5', 'Giá SSI hôm nay', 'FPT T+2, HPG T+5', 'Chỉ cần dải T+5 của MWG', 'Giá VNM và dự báo T+2'];
const users = await Promise.all(names.split(',').map(async (name) => {
  const a = accounts[name];
  const token = (await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, client: 'mobile' }) })).json()).data.token;
  const h = { authorization: `Bearer ${token}` };
  const sid = (await (await fetch(`${base}/chat/sessions`, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ title: scenario }) })).json()).data.session.id;
  return { name, h, sid };
}));
const rows = [];
let q = 0;
for (let round = 0; round < Number(rounds); round += 1) {
  const batch = Array.from({ length: Number(conc) }, (_, i) => users[i % users.length]);
  await Promise.all(batch.map(async (u) => {
    const content = QUESTIONS[q++ % QUESTIONS.length];
    const t0 = performance.now();
    const res = await fetch(`${base}/chat/sessions/${u.sid}/messages`, { method: 'POST', headers: { ...u.h, 'content-type': 'application/json' }, body: JSON.stringify({ content }) });
    const ms = performance.now() - t0;
    const body = await res.json().catch(() => null);
    const m = body?.data?.message;
    const row = m ? (await db.query('SELECT engine, planner_fallback, latency_ms FROM chat_messages WHERE id=$1', [m.id])).rows[0] : null;
    rows.push({ status: res.status, ms: Math.round(ms), engine: row?.engine, fallback: row?.planner_fallback, overall: m?.overallStatus, requestId: m?.requestId, code: body?.error?.code });
  }));
}
const p = (v, x) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(x * s.length) - 1)]; };
const ms = rows.map((r) => r.ms);
const count = (key) => Object.entries(rows.reduce((acc, r) => ({ ...acc, [r[key] ?? '—']: (acc[r[key] ?? '—'] ?? 0) + 1 }), {})).map(([k, v]) => `${k}:${v}`).join(', ');
console.log(JSON.stringify({ scenario, n: rows.length, concurrency: Number(conc), p50: p(ms, 0.5), p95: p(ms, 0.95), max: Math.max(...ms),
  http: count('status'), route: count('engine'), fallback: count('fallback'), overall: count('overall'), errors: count('code') }));
console.log(JSON.stringify(rows.map((r) => r.requestId)));
await db.end();
