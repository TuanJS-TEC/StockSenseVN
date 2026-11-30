// Staging acceptance for the chat access boundaries (plan 1b Task 8, spec 2026-11-30 §5).
// Run: BASE=http://127.0.0.1:3200 node --env-file=.env apps/api/acceptance/chat-access.mjs
// 1. CHAT_MARKET_DATABASE_URL (role stocksense_chat_market_ro) reads every market table and nothing else.
// 2. Two accounts on the same API never see each other's chats or data.
// 3. Every kind of data question answers through the API (start the API with CHAT_MARKET_DATABASE_URL set).
// Exit 0 all passed, 1 a check failed, 2 role checks skipped because CHAT_MARKET_DATABASE_URL is not set.
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const { BASE = 'http://127.0.0.1:3200', DATABASE_URL, API_PORT, CHAT_MARKET_DATABASE_URL } = process.env;
for (const [name, url] of [['DATABASE_URL', DATABASE_URL], ['CHAT_MARKET_DATABASE_URL', CHAT_MARKET_DATABASE_URL]]) {
  if (url && !new URL(url).pathname.endsWith('_staging')) throw new Error(`refusing: ${name} is not a _staging database`);
}
if (!DATABASE_URL) throw new Error('DATABASE_URL is required');
if (new URL(BASE).port !== String(API_PORT)) throw new Error(`refusing: BASE ${BASE} is not the staging API port ${API_PORT}`);

const MARKET_TABLES = ['symbols', 'daily_prices', 'market_batches', 'forecast_ranges', 'market_holidays', 'market_index_daily', 'market_indices',
  'market_summary', 'index_memberships', 'news_items', 'news_item_symbols', 'nlp_news', 'symbol_session_profile', 'market_calendar_coverage',
  'symbol_session_exceptions'];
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

const app = new pg.Pool({ connectionString: DATABASE_URL });
const ids = Object.fromEntries(await Promise.all(['trader', 'analyst'].map(async (role) =>
  [role, (await app.query('SELECT id FROM users WHERE email = $1', [`${role}@stocksense.vn`])).rows[0].id])));
const clean = async () => {
  await app.query('DELETE FROM chat_admissions WHERE user_id = ANY($1)', [Object.values(ids)]);
  await app.query("DELETE FROM portfolio_transactions WHERE user_id = ANY($1) AND note = 'acceptance chat-access'", [Object.values(ids)]);
};
let skippedRole = false;

try {
  await clean();
  // 1. The read-only role.
  if (!CHAT_MARKET_DATABASE_URL) {
    skippedRole = true;
    console.log('SKIP role checks: CHAT_MARKET_DATABASE_URL is not set');
  } else {
    const ro = new pg.Client({ connectionString: CHAT_MARKET_DATABASE_URL });
    await ro.connect();
    try {
      const me = (await ro.query('SELECT current_user AS name, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user')).rows[0];
      check(me.name === 'stocksense_chat_market_ro', `connected as the read-only role (got ${me.name})`);
      check(me.rolsuper === false && me.rolbypassrls === false, 'role is not superuser and cannot bypass RLS');
      for (const table of ['users', 'chat_messages', 'chat_admissions', 'portfolio_transactions']) {
        const code = await ro.query(`SELECT 1 FROM ${table} LIMIT 1`).then(() => 'read', (error) => error.code);
        check(code === '42501', `cannot read ${table} (got ${code})`);
      }
      for (const table of MARKET_TABLES) {
        const ok = await ro.query(`SELECT 1 FROM ${table} LIMIT 1`).then(() => true, () => false);
        check(ok, `reads ${table}`);
      }
      const write = await ro.query("UPDATE symbols SET symbol = symbol WHERE false").then(() => 'written', (error) => error.code);
      check(write === '42501', `cannot write symbols (got ${write})`);
    } finally {
      await ro.end();
    }
  }

  // 2. Two accounts, same API.
  const trader = await login('trader');
  const analyst = await login('analyst');
  const tSession = (await trader('/chat/sessions', {})).body.data.session.id;
  const clientMessageId = randomUUID();
  const asked = await trader(`/chat/sessions/${tSession}/messages`, { content: 'Giá FPT', clientMessageId });
  check(asked.status === 200, 'trader asks in their own chat');
  check((await analyst(`/chat/sessions/${tSession}/messages`)).status === 404, "analyst cannot read trader's chat (404)");
  check((await analyst(`/chat/sessions/${tSession}/messages`, { content: 'Giá FPT' })).status === 404, "analyst cannot post into trader's chat (404)");
  check((await analyst(`/chat/sessions/${tSession}/messages`, { content: 'Giá FPT', clientMessageId })).status === 404, "analyst cannot replay trader's message id (404)");
  check((await analyst(`/chat/sessions/${tSession}`, undefined, 'DELETE')).status === 404, "analyst cannot delete trader's chat (404)");
  check((await trader(`/chat/sessions/${tSession}/messages`)).body?.data?.items?.length === 2, "trader's chat is intact");
  const aSession = (await analyst('/chat/sessions', {})).body.data.session.id;
  const own = await analyst(`/chat/sessions/${aSession}/messages`, { content: 'Giá FPT', clientMessageId });
  check(own.status === 200 && own.body.data.message.id !== asked.body.data.message.id, 'the same message id in another account is a new question');

  // Staging has no user data: give each account one synthetic holding, removed again below.
  await app.query(`INSERT INTO portfolio_transactions(user_id, symbol, side, quantity, unit_price, executed_at, note)
    VALUES ($1, 'FPT', 'buy', 100, 50000, current_date, 'acceptance chat-access'), ($2, 'HPG', 'buy', 100, 25000, current_date, 'acceptance chat-access')`,
  [ids.trader, ids.analyst]);
  const held = async (role) => new Set((await app.query('SELECT DISTINCT symbol FROM portfolio_transactions WHERE user_id = $1', [ids[role]])).rows.map((r) => r.symbol));
  const holdings = { trader: await held('trader'), analyst: await held('analyst') };
  for (const [role, call, session, other] of [['trader', trader, tSession, 'analyst'], ['analyst', analyst, aSession, 'trader']]) {
    const reply = await call(`/chat/sessions/${session}/messages`, { content: 'Danh mục của tôi' });
    const onlyOther = [...holdings[other]].filter((symbol) => !holdings[role].has(symbol));
    const leaked = onlyOther.filter((symbol) => new RegExp(`\\b${symbol}\\b`).test(reply.body?.data?.message?.content ?? ''));
    const mine = [...holdings[role]].every((symbol) => (reply.body?.data?.message?.content ?? '').includes(symbol));
    check(reply.status === 200 && mine && !leaked.length, `"Danh mục của tôi" for ${role} shows none of ${other}'s symbols (${onlyOther.length} checked${leaked.length ? `, leaked ${leaked}` : ''})`);
  }

  // 3. Every kind of data question answers (Review Focus 6).
  for (const question of ['Giá FPT', 'Dự báo FPT', 'So sánh FPT và HPG T+5', 'Tin mới về FPT', 'RSI của FPT', 'VN-Index hôm nay thế nào?', 'Hôm nay có giao dịch không?']) {
    const reply = await analyst(`/chat/sessions/${aSession}/messages`, { content: question });
    const items = reply.body?.data?.message?.items ?? [];
    check(reply.status === 200 && !items.some((item) => item.status === 'unavailable'), `"${question}" answers (${reply.status}, ${items.map((item) => item.status).join('/')})`);
  }
} finally {
  await clean();
  await app.end();
}
if (failures.length) { console.error(`${failures.length} failed`); process.exit(1); }
if (skippedRole) { console.log('chat-access: account checks passed; role checks NOT RUN'); process.exit(2); }
console.log('chat-access: all passed');
