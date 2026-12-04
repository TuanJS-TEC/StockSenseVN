// Load on the stateless beta endpoint (staging). Usage: node beta-load.mjs <api log file> <scenario> <accounts,comma> <rounds> <concurrency>
// Times are client-side HTTP; route and fallback come from the metadata line the endpoint logs ("chat beta").
import { readFileSync } from 'node:fs';
const [logFile, scenario, names, rounds, conc] = process.argv.slice(2);
const base = 'http://127.0.0.1:3001/api/v1';
const accounts = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS, 'utf8'));
const QUESTIONS = ['HPG làm gì, ROE là gì, cho xem dải T+5', 'Giá FPT hôm nay và dải T+2', 'VN-Index hôm nay bao nhiêu?', 'P/E của FPT hiện tại?', 'Dự báo SSI T+5', 'Mức bao phủ dự báo là gì?'];
const users = await Promise.all(names.split(',').map(async (name) => {
  const a = accounts[name];
  const token = (await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, client: 'mobile' }) })).json()).data.token;
  return { name, h: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } };
}));
const rows = [];
let q = 0;
for (let round = 0; round < Number(rounds); round += 1) {
  await Promise.all(Array.from({ length: Number(conc) }, (_, i) => users[i % users.length]).map(async (u) => {
    const t0 = performance.now();
    const res = await fetch(`${base}/chat/beta/messages`, { method: 'POST', headers: u.h, body: JSON.stringify({ content: QUESTIONS[q++ % QUESTIONS.length] }) });
    const body = await res.json().catch(() => null);
    rows.push({ status: res.status, ms: Math.round(performance.now() - t0), requestId: body?.data?.message?.requestId, overall: body?.data?.message?.overallStatus, code: body?.error?.code });
  }));
}
await new Promise((r) => setTimeout(r, 300));
const meta = new Map(readFileSync(logFile, 'utf8').split('\n').filter((l) => l.includes('"chatBeta"')).map((l) => JSON.parse(l).chatBeta).map((m) => [m.requestId, m]));
const p = (v, x) => { const s = v.filter((n) => n != null).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(x * s.length) - 1)] : '—'; };
const count = (pick) => Object.entries(rows.reduce((acc, r) => { const k = pick(r) ?? '—'; return { ...acc, [k]: (acc[k] ?? 0) + 1 }; }, {})).map(([k, v]) => `${k}:${v}`).join(', ');
console.log(JSON.stringify({ scenario, n: rows.length, concurrency: Number(conc), p50: p(rows.map((r) => r.ms), 0.5), p95: p(rows.map((r) => r.ms), 0.95), max: Math.max(...rows.map((r) => r.ms)),
  http: count((r) => r.status), route: count((r) => meta.get(r.requestId)?.engine?.split('@')[0]), fallback: count((r) => meta.get(r.requestId)?.fallback), overall: count((r) => r.overall), errors: count((r) => r.code),
  serverMs: `${p(rows.map((r) => meta.get(r.requestId)?.ms), 0.5)}/${p(rows.map((r) => meta.get(r.requestId)?.ms), 0.95)}` }));
