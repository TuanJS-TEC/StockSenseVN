// Staging acceptance for chat phase 1b (plan 1b Task 10, spec 2026-11-30 §8 table).
// Run: BASE=http://127.0.0.1:3200 node --env-file=.env apps/api/acceptance/chat-1b.mjs
// HTTP cases go through the staging API. Cases that need one source to fail or one band to be missing run in process on the
// same staging data (createPostgresMarketRepository) with that one read changed, so no staging row is edited.
import pg from 'pg';
import { createPostgresMarketRepository } from '../src/market/repository.js';
import { createChatAssistant, REFUSAL } from '../src/chat/assistant.js';

const { BASE = 'http://127.0.0.1:3200', DATABASE_URL, API_PORT } = process.env;
if (!DATABASE_URL || !new URL(DATABASE_URL).pathname.endsWith('_staging')) throw new Error('refusing: DATABASE_URL is not a _staging database');
if (new URL(BASE).port !== String(API_PORT)) throw new Error(`refusing: BASE ${BASE} is not the staging API port ${API_PORT}`);

const failures = [];
const check = (ok, label, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`); if (!ok) failures.push(label); };
const line = (items) => items.map((item) => [item.symbol, item.horizon, item.status].filter(Boolean).join(' ')).join(', ');

async function login(role) {
  const r = await fetch(`${BASE}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${role}@stocksense.vn`, password: `${role}12345678` }) });
  if (!r.ok) throw new Error(`login ${role}: HTTP ${r.status}`);
  const cookie = r.headers.getSetCookie()[0].split(';')[0];
  return async (path, body) => {
    const res = await fetch(`${BASE}/api/v1${path}`, { method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), Cookie: cookie }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

const pool = new pg.Pool({ connectionString: DATABASE_URL });
const traderId = (await pool.query(`SELECT id FROM users WHERE email = 'trader@stocksense.vn'`)).rows[0].id;
try {
  await pool.query('DELETE FROM chat_admissions WHERE user_id = $1', [traderId]);
  const trader = await login('trader');
  const session = (await trader('/chat/sessions', {})).body.data.session.id;
  const ask = async (content, context) => (await trader(`/chat/sessions/${session}/messages`, { content, ...(context ? { context: { symbol: context } } : {}) })).body.data.message;

  // HTTP cases.
  let m = await ask('FPT T+2, HPG T+5');
  check(line(m.items) === 'FPT t2 served, HPG t5 served' && !m.content.includes('rộng hơn'), 'FPT T+2, HPG T+5: two items, no comparison', line(m.items));
  m = await ask('Giá XYZ', 'FPT');
  check(m.items.length === 1 && m.items[0].symbol === 'XYZ' && m.items[0].status === 'missing', 'Giá XYZ with page FPT: not swapped for FPT', line(m.items));
  m = await ask('FPT T+5 bao nhiêu, có nên bán không?');
  check(m.status === 'blocked' && m.content.startsWith(REFUSAL) && m.content.includes('Phần tra cứu dữ liệu trong câu này chưa được thực hiện'),
    'mixed advice and lookup: blocked whole, says the lookup was not done');
  m = await ask('FPT');
  check(m.items[0]?.status === 'clarify', 'FPT alone: asks what is wanted');
  m = await ask('Dự báo FPT, bắt đáy được chưa?');
  const stored = (await pool.query('SELECT status FROM chat_message_parts WHERE message_id = $1 ORDER BY position', [m.id])).rows.map((r) => r.status);
  check(m.items.at(-1)?.status === 'unanswered' && stored.at(-1) === 'unanswered' && m.overallStatus === 'partial',
    'forecast plus an unhandled part: cards, unanswered item stored', stored.join('/'));
  m = await ask('Tin mới về FPT');
  const page = (await trader('/symbols/FPT/nlp-news')).body.data.items.slice(0, 3).map((item) => item.title);
  const listed = page.every((title) => m.content.includes(title));
  check(listed && (page.length ? m.items[0].status === 'served' && m.content.includes('Tối đa 3 tin mỗi mã') : m.items[0].status === 'missing'),
    'news matches the first 3 of the symbol page', `${page.length} on the page`);
  const admin = await login('admin');
  const log = await admin('/admin/chat-log?limit=20');
  check(log.status === 200 && !/"content"/.test(JSON.stringify(log.body)) && !/@/.test(JSON.stringify(log.body)), 'admin chat log: no content field, no e-mail');

  // In-process cases on the same staging data, one read changed each.
  const market = createPostgresMarketRepository(pool);
  const user = { id: traderId, role: 'trader' };
  const run = (changes, question, extra = {}) => createChatAssistant({ market: { ...market, ...changes }, ...extra }).answer({ user, question });
  const noHpgT5 = { symbol: async (symbol) => {
    const detail = await market.symbol(symbol);
    return symbol === 'HPG' && detail?.forecasts ? { ...detail, forecasts: { ...detail.forecasts, t5: null } } : detail;
  } };
  let r = await run(noHpgT5, 'So sánh FPT và HPG T+2/T+5');
  check(line(r.items) === 'FPT t2 served, FPT t5 served, HPG t2 served, HPG t5 missing' && !/T\+5[^\n]*rộng hơn/.test(r.content),
    'FPT and HPG T+2/T+5 with HPG T+5 missing: 4 items, 1 missing, no T+5 comparison', line(r.items));
  r = await run({ nlpNews: () => new Promise(() => {}) }, 'Giá và tin mới FPT', { adapterTimeoutMs: 300 });
  check(line(r.items) === 'FPT served, FPT unavailable' && r.content.includes('Chưa truy xuất được tin tức của FPT lúc này.') && !/không có bài/i.test(r.content),
    'price ok, news read times out: price kept, news unavailable', line(r.items));
  const oldT5 = { symbol: async (symbol) => {
    const detail = await market.symbol(symbol);
    return detail?.forecasts?.t5 ? { ...detail, forecasts: { ...detail.forecasts, t5: { ...detail.forecasts.t5, stale: true, target: { status: 'calendar_incomplete', firstUnknownDate: null } } } } : detail;
  } };
  r = await run(oldT5, 'So sánh FPT và HPG T+5');
  check(r.items.every((item) => item.freshness === 'stale') && r.content.includes('dự báo cũ') && r.content.includes('đáo hạn chưa xác định') && !r.content.includes('rộng hơn'),
    'old bands, calendar not confirmed: own dates, no due session, no comparison', r.items.map((item) => item.freshness).join('/'));
  r = await run({}, 'Dự báo FPT', { adapterTimeoutMs: 2000 });
  check(r.items.every((item) => item.status === 'served'), 'LM Studio not involved: data answers with no model configured');
} finally {
  await pool.query('DELETE FROM chat_admissions WHERE user_id = $1', [traderId]);
  await pool.end();
}
if (failures.length) { console.error(`${failures.length} failed`); process.exit(1); }
console.log('chat-1b: all passed');
