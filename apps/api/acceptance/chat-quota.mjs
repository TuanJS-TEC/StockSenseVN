// Staging acceptance for the chat quota and clientMessageId (plan 1b Task 6, spec 2026-11-30 §7, §10.1).
// Run: BASE=http://127.0.0.1:3200 node --env-file=.env apps/api/acceptance/chat-quota.mjs
// Uses the demo accounts trader / analyst (db/seed-demo.js) and removes their chat_admissions rows when done.
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createChatQuota } from '../src/chat/quota.js';

const { BASE = 'http://127.0.0.1:3200', DATABASE_URL, API_PORT } = process.env;
if (!DATABASE_URL || !new URL(DATABASE_URL).pathname.endsWith('_staging')) throw new Error('refusing: DATABASE_URL is not a _staging database');
if (new URL(BASE).port !== String(API_PORT)) throw new Error(`refusing: BASE ${BASE} is not the staging API port ${API_PORT}`);

const failures = [];
const check = (ok, label) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`); if (!ok) failures.push(label); };

async function login(role) {
  const r = await fetch(`${BASE}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${role}@stocksense.vn`, password: `${role}12345678` }) });
  if (!r.ok) throw new Error(`login ${role}: HTTP ${r.status}`);
  const cookie = r.headers.getSetCookie()[0].split(';')[0];
  return async (path, body, method) => {
    const res = await fetch(`${BASE}/api/v1${path}`, { method: method ?? (body ? 'POST' : 'GET'),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Cookie: cookie }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

const pool = new pg.Pool({ connectionString: DATABASE_URL });
const quota = createChatQuota(pool);
const userId = async (role) => (await pool.query('SELECT id FROM users WHERE email = $1', [`${role}@stocksense.vn`])).rows[0].id;
const used = async (id) => Number((await pool.query(`SELECT count(*) FROM chat_admissions WHERE user_id = $1 AND status <> 'refunded'`, [id])).rows[0].count);
const ids = { trader: await userId('trader'), analyst: await userId('analyst') };
const clean = () => pool.query('DELETE FROM chat_admissions WHERE user_id = ANY($1)', [Object.values(ids)]);

try {
  await clean();
  const admit = (now) => quota.admit({ userId: ids.trader, sessionId: null, clientMessageId: null, payloadHash: 'x', now: Date.parse(now) });

  // Minute boundary on a day outside today, so the HTTP cases below do not see these rows.
  for (let i = 0; i < 10; i += 1) await admit(`2026-12-05T03:00:59.${String(i * 100).padStart(3, '0')}Z`);
  check((await admit('2026-12-05T03:01:00.500Z')).kind === 'limit', '11th question just after the minute changes: 429 (sliding 60 s, not a calendar minute)');
  check((await admit('2026-12-05T03:01:58.999Z')).kind === 'limit', 'still 429 while all 10 are inside the last 60 s');
  check((await admit('2026-12-05T03:01:59.050Z')).kind === 'admitted', 'admitted once the first one left the window');

  // Day boundary: 30 accepted on 2026-12-06 (Vietnam), spread over the day.
  await pool.query(`INSERT INTO chat_admissions(user_id, status, accepted_at)
    SELECT $1, 'done', timestamptz '2026-12-05T17:30:00Z' + n * interval '20 minutes' FROM generate_series(0, 29) n`, [ids.trader]);
  check((await admit('2026-12-06T16:59:59Z')).kind === 'limit', '31st question at 23:59:59 Vietnam time: 429');
  check((await admit('2026-12-06T17:00:00Z')).kind === 'admitted', 'first question at 00:00 Vietnam time: admitted');
  await clean();

  // HTTP: 10 quick questions, the 11th is too fast.
  const trader = await login('trader');
  const session = (await trader('/chat/sessions', {})).body.data.session.id;
  const send = (call, s, body) => call(`/chat/sessions/${s}/messages`, body);
  const statuses = [];
  for (let i = 0; i < 11; i += 1) statuses.push((await send(trader, session, { content: 'Giá FPT' })).status);
  const eleventh = statuses.at(-1);
  check(statuses.slice(0, 10).every((s) => s === 200) && eleventh === 429, `10 × 200 then 429 over HTTP (got ${statuses.join(',')})`);
  const tooFast = await send(trader, session, { content: 'Giá FPT' });
  check(tooFast.body?.error?.message === 'Bạn hỏi quá nhanh: tối đa 10 câu trong 60 giây.', '429 carries the "too fast" sentence');
  check(await used(ids.trader) === 10, '429s were not counted');

  // HTTP: one question left today, two sent at once.
  const analyst = await login('analyst');
  await pool.query(`INSERT INTO chat_admissions(user_id, status, accepted_at)
    SELECT $1, 'done', now() - interval '2 minutes' - n * interval '1 second' FROM generate_series(1, 29) n`, [ids.analyst]);
  const aSession = (await analyst('/chat/sessions', {})).body.data.session.id;
  const both = await Promise.all([send(analyst, aSession, { content: 'Giá FPT' }), send(analyst, aSession, { content: 'Giá HPG' })]);
  check(both.map((r) => r.status).sort().join() === '200,429', `two at once with one left: one 200, one 429 (got ${both.map((r) => r.status).join(',')})`);

  // HTTP: the same clientMessageId sent again (trader again, after clearing the minute filled above).
  await pool.query('DELETE FROM chat_admissions WHERE user_id = $1', [ids.trader]);
    const mSession = (await trader('/chat/sessions', {})).body.data.session.id;
  const clientMessageId = randomUUID();
  const first = await send(trader, mSession, { content: 'Dự báo FPT', clientMessageId });
  const before = await used(ids.trader);
  const again = await send(trader, mSession, { content: 'Dự báo FPT', clientMessageId });
  check(first.status === 200 && again.status === 200 && again.body.data.message.id === first.body.data.message.id, 'resend: same message id');
  check(again.body.data.message.items?.length === first.body.data.message.items?.length, 'resend: same items');
  check(await used(ids.trader) === before, 'resend: not counted again');
  check((await send(trader, mSession, { content: 'Giá FPT', clientMessageId })).status === 409, 'same id, other content: 409');
  const beforeDelete = await used(ids.trader);
  await trader(`/chat/sessions/${mSession}`, undefined, 'DELETE');
  check(await used(ids.trader) === beforeDelete, 'deleting the chat keeps the day count');
} finally {
  await clean();
  await pool.end();
}
if (failures.length) { console.error(`${failures.length} failed`); process.exit(1); }
console.log('chat-quota: all passed');
