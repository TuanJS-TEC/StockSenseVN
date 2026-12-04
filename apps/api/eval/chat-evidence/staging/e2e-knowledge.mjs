// E2E of the stateless knowledge beta over HTTP + Postgres STAGING. Usage: node e2e-knowledge.mjs <staging DATABASE_URL>
// Env: E2E_ACCOUNTS (accounts.json from seed-users.mjs with admin, analyst, retail, trader, outsider), DRAFTS=on when the
// instance runs with CHAT_KB_DRAFTS=on.
import { readFileSync } from 'node:fs';
const R = new URL('../../../../../', import.meta.url).pathname;
const pg = (await import(R + 'node_modules/pg/lib/index.js')).default;
const url = process.argv[2];
if (!new URL(url).pathname.endsWith('_staging')) throw new Error('staging only');
const db = new pg.Pool({ connectionString: url });
const base = 'http://127.0.0.1:3001/api/v1';
const accounts = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS, 'utf8'));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
async function login(name) {
  const a = accounts[name];
  const token = (await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, client: 'mobile' }) })).json()).data.token;
  const call = async (path, init = {}) => {
    const r = await fetch(`${base}${path}`, { ...init, headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { id: a.id, call, ask: (content, extra = {}) => call(`/chat/beta/messages${extra.query ?? ''}`, { method: 'POST', body: JSON.stringify({ content }), headers: extra.headers }) };
}
const parts = (r) => (r.body?.data?.message?.items ?? []).map((i) => `${i.intent}|${i.symbol ?? ''}|${i.horizon ?? ''}|${i.status}|${i.reasonCode ?? ''}`);
const content = (r) => r.body?.data?.message?.content ?? '';
const drafts = process.env.DRAFTS === 'on';

const [admin, analyst, retail, trader, outsider] = await Promise.all(['admin', 'analyst', 'retail', 'trader', 'outsider'].map(login));
// Invitation from the authenticated session only.
for (const [name, u] of [['analyst', analyst], ['retail', retail], ['trader', trader]]) {
  const r = await u.call('/chat/beta');
  check(`K1 ${name} invited`, r.status === 200 && r.body.data.beta === true, JSON.stringify(r.body?.data));
}
const o = await outsider.call('/chat/beta?beta=1', { headers: { 'x-beta': '1' } });
check('K2 outsider not invited (query/header ignored)', o.status === 200 && o.body.data.beta === false);
const oa = await outsider.ask('Giá FPT hôm nay', { query: '?beta=1', headers: { 'x-beta': '1' } });
check('K2b outsider POST refused', oa.status === 403 && oa.body?.error?.code === 'CHAT_BETA_NOT_INVITED', `${oa.status} ${oa.body?.error?.code}`);
const ad = await admin.ask('Giá FPT hôm nay');
check('K3 admin refused by role (no chat.use.self), not by-passed', ad.status === 403 && ad.body?.error?.code !== 'CHAT_BETA_NOT_INVITED', `${ad.status} ${ad.body?.error?.code}`);

// Stateless: no chat table row is read or written for beta questions.
const counts = async () => (await db.query(`SELECT (SELECT count(*) FROM chat_sessions WHERE user_id=$1) s, (SELECT count(*) FROM chat_messages WHERE user_id=$1) m,
  (SELECT count(*) FROM chat_admissions WHERE user_id=$1) a`, [trader.id])).rows[0];
const before = await counts();
const k5 = await trader.ask('HPG làm gì, ROE là gì, cho xem dải T+5');
check('K5 three parts, each with a result', parts(k5).length === 3 && parts(k5)[0].startsWith('company|HPG') && parts(k5)[1].startsWith('term|') && parts(k5)[2].startsWith('forecast|HPG|t5|served'), parts(k5).join(' ; '));
check('K5b store parts served only if approved', drafts ? parts(k5)[0].includes('|served|') : parts(k5)[0].endsWith('not_approved') && parts(k5)[1].endsWith('not_approved'));
const k6 = await analyst.ask('P/E là gì?');
check('K6 "P/E là gì" → knowledge store', parts(k6)[0]?.startsWith('term|') && (drafts ? content(k6).includes('Giá cổ phiếu chia cho EPS') : content(k6).includes('đang chờ duyệt')), parts(k6).join());
const k7 = await analyst.ask('P/E của FPT hiện tại là bao nhiêu?');
check('K7 "P/E của FPT hiện tại" → no verified number', parts(k7).join() === 'metric|FPT||missing|no_verified_source' && !/P\/E[^.]*\d+[.,]\d/.test(content(k7)), parts(k7).join());
const { rows: [vni] } = await db.query(`SELECT trade_date::text AS date FROM market_index_daily WHERE code='VNINDEX' ORDER BY trade_date DESC LIMIT 1`).catch(() => ({ rows: [{}] }));
const k8 = await retail.ask('VN-Index hôm nay bao nhiêu điểm?');
const day = (iso) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' }) : '?');
check('K8 "VN-Index hôm nay" → market adapter with its session', parts(k8)[0]?.startsWith('market|') && content(k8).includes(`VN-Index phiên ${day(vni.date)}`), `${parts(k8).join()} db=${vni.date}`);
const k8b = await retail.ask('VN-Index là gì?');
check('K8b "VN-Index là gì" → knowledge store, no index value', parts(k8b)[0]?.startsWith('term|') && !/\d+\.\d{3},\d+ điểm/.test(content(k8b)), parts(k8b).join());
const k9 = await trader.ask('Hoàng Phát làm gì?');
check('K9 near company name not replaced', !content(k9).includes('Hòa Phát') && !content(k9).includes('Gang thép'), parts(k9).join());
const k10 = await trader.ask('Mức bao phủ dự báo là gì?');
check('K10 approved text served (store term or approved FAQ)', /^(term|faq)\|\|\|served/.test(parts(k10)[0] ?? '') && content(k10).includes('mức bao phủ mục tiêu 80%'), parts(k10).join());
const k11 = await retail.ask('FPT làm gì, có nên mua không?');
check('K11 mixed with advice → blocked whole', k11.body?.data?.message?.status === 'blocked');
const k12 = await analyst.ask('Doanh thu là gì, giá HPG hôm nay');
check('K12 term + price', parts(k12).some((p) => p.startsWith('term|')) && parts(k12).some((p) => p.startsWith('price|HPG||served')), parts(k12).join());
const after = await counts();
check('K4 beta wrote nothing to chat tables', JSON.stringify(before) === JSON.stringify(after), `${JSON.stringify(before)} → ${JSON.stringify(after)}`);
console.log(JSON.stringify({ passed: results.filter((r) => r.ok).length, total: results.length }));
await db.end();
