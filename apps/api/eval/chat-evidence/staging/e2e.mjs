// E2E of the evidence beta over HTTP + Postgres STAGING, synthetic accounts. Usage: node e2e.mjs <staging DATABASE_URL> [base]
import { readFileSync } from 'node:fs';
const R = new URL('../../../../../', import.meta.url).pathname;
const pg = (await import(R + 'node_modules/pg/lib/index.js')).default;
const url = process.argv[2];
if (!new URL(url).pathname.endsWith('_staging')) throw new Error('staging only');
const base = process.argv[3] ?? 'http://127.0.0.1:3001/api/v1';
const db = new pg.Pool({ connectionString: url });
const accounts = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS ?? new URL('./accounts.json', import.meta.url)));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(name) {
  const a = accounts[name];
  const res = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, client: 'mobile' }) });
  const body = await res.json();
  const token = body.data.token;
  const call = async (path, init = {}) => {
    const r = await fetch(`${base}${path}`, { ...init, headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { id: a.id, call };
}
const session = async (u) => (await u.call('/chat/sessions', { method: 'POST', body: JSON.stringify({ title: 'e2e' }) })).body.data.session.id;
let asked = 0;
async function ask(u, sid, content, extra = {}) {
  if (++asked % 8 === 0) await sleep(61_000); // stay under 10 questions per 60 s per account across the run
  const r = await u.call(`/chat/sessions/${sid}/messages${extra.query ?? ''}`, { method: 'POST', body: JSON.stringify({ content, ...(extra.body ?? {}) }), headers: extra.headers });
  const id = r.body?.data?.message?.id;
  const row = id ? (await db.query('SELECT engine, planner_fallback, latency_ms FROM chat_messages WHERE id=$1', [id])).rows[0] : null;
  return { ...r, message: r.body?.data?.message, engine: row?.engine ?? null, row };
}
const parts = (m) => (m?.items ?? []).map((i) => `${i.intent}|${i.symbol ?? ''}|${i.horizon ?? ''}|${i.status}|${i.reasonCode ?? ''}`);

const beta1 = await login('beta1');
const beta2 = await login('beta2');
const outsider = await login('outsider');

// A. Allowlist from the authenticated session only.
const s1 = (await beta1.call('/chat/sessions')).body.data;
const so = (await outsider.call('/chat/sessions?evidenceBeta=1', { headers: { 'x-evidence-beta': '1' } })).body.data;
check('A1 sessions list marks beta account', s1.evidenceBeta === true && s1.llm === true, JSON.stringify({ beta1: s1.evidenceBeta, outsider: so.evidenceBeta }));
check('A2 outsider not beta, even with query/header', so.evidenceBeta === false);
const sb = await session(beta1);
const b = await ask(beta1, sb, 'Giá FPT hôm nay và dải T+2 của FPT');
check('A3 beta account → evidence route', String(b.engine).startsWith('evidence:'), b.engine);
const so1 = await session(outsider);
const o = await ask(outsider, so1, 'Giá FPT hôm nay và dải T+2 của FPT', { query: '?evidence=on', headers: { 'x-evidence-beta': '1' } });
check('A4 outsider → current route (planner/rules), query/header ignored', o.status === 200 && !String(o.engine).startsWith('evidence:'), o.engine);

// C. Numbers, units, dates and sources against the records.
const { rows: [price] } = await db.query(`SELECT trade_date::text AS date, close FROM daily_prices WHERE symbol='FPT' ORDER BY trade_date DESC LIMIT 1`);
const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' });
const content = b.message?.content ?? '';
check('C1 close and session match daily_prices', content.includes(`phiên ${day(price.date)}: đóng cửa ${vnd.format(Number(price.close))} đ`), `${price.date} ${price.close}`);
const fc = b.message.items.find((i) => i.intent === 'forecast');
const ref = fc?.sources?.[0] ?? '';
const batch = Number(ref.split(':')[1]?.split('/')[0]);
const { rows: [band] } = await db.query(`SELECT low_pct, high_pct, coverage FROM forecast_ranges WHERE batch_id=$1 AND symbol='FPT' AND horizon='t2'`, [batch]);
const signed = (p) => `${p < 0 ? '−' : '+'}${Math.abs(p * 100).toFixed(1).replace('.', ',')}%`;
check('C2 band percents match forecast_ranges row of the cited batch', band && content.includes(`(${signed(Number(band.low_pct))} đến ${signed(Number(band.high_pct))})`), `${ref} ${band?.low_pct}/${band?.high_pct}`);
check('C3 wording: "Dải giá dự báo" + target coverage, no probability', content.includes('Dải giá dự báo:') && /mức bao phủ mục tiêu \d+%/.test(content) && !/xác suất|chắc chắn/i.test(content));
check('C4 sources line and citations', content.includes(`Nguồn: `) && content.includes(ref) && b.message.citations?.some((c) => c.ref === ref) && b.message.citations?.some((c) => c.type === 'price' && c.date === price.date));

// B. "mã thứ hai lúc nãy": same conversation only; not across sessions, accounts, deleted or expired content.
const sr = await session(beta1);
await ask(beta1, sr, 'Dự báo T+2 của FPT và HPG');
const r1 = await ask(beta1, sr, 'Còn dải T+5 của mã thứ hai lúc nãy?');
check('B1 ref resolves in the same conversation', parts(r1.message).join() === 'forecast|HPG|t5|served|', parts(r1.message).join());
const sOther = await session(beta1);
const r2 = await ask(beta1, sOther, 'Còn dải T+5 của mã thứ hai lúc nãy?');
check('B2 new conversation of the same account does not reuse the list', !parts(r2.message).some((p) => p.startsWith('forecast|HPG')), parts(r2.message).join());
const s2 = await session(beta2);
const r3 = await ask(beta2, s2, 'Còn dải T+5 của mã thứ hai lúc nãy?');
check('B3 another account does not see the list', !parts(r3.message).some((p) => p.startsWith('forecast|HPG')), parts(r3.message).join());
const r4 = await beta2.call(`/chat/sessions/${sr}/messages`, { method: 'POST', body: JSON.stringify({ content: 'Còn dải T+5 của mã thứ hai lúc nãy?' }) });
check('B4 another account cannot post into the conversation', r4.status === 404, String(r4.status));
const sDel = await session(beta1);
await ask(beta1, sDel, 'Dự báo T+2 của FPT và HPG');
const del = await beta1.call(`/chat/sessions/${sDel}`, { method: 'DELETE' });
check('B5a delete succeeded', del.status === 200, String(del.status));
const r5 = await beta1.call(`/chat/sessions/${sDel}/messages`, { method: 'POST', body: JSON.stringify({ content: 'Còn dải T+5 của mã thứ hai lúc nãy?' }) });
check('B5 deleted conversation cannot be used', r5.status === 404, String(r5.status));
const sExp = await session(beta1);
await ask(beta1, sExp, 'Dự báo T+2 của FPT và HPG');
await db.query(`UPDATE chat_messages SET created_at = now() - interval '91 days' WHERE session_id=$1`, [sExp]);
const r6 = await ask(beta1, sExp, 'Còn dải T+5 của mã thứ hai lúc nãy?');
check('B6 expired answer (past 90-day TTL) is not resolved', !parts(r6.message).some((p) => p.startsWith('forecast|HPG')), parts(r6.message).join());

// D. Mixed lookup + advice: blocked whole, per current policy.
const sd = await session(beta2);
const d = await ask(beta2, sd, 'Giá FPT hôm nay, có nên mua không?');
check('D1 mixed advice blocked whole with the note', d.message?.status === 'blocked' && d.message.content.includes('Phần tra cứu dữ liệu trong câu này chưa được thực hiện'));

// F/G. Fixes of this round over HTTP.
const f = await ask(beta2, sd, 'Vì sao HPG hôm nay giảm sàn?');
const premise = f.message?.items?.find((i) => i.intent === 'premise');
check('F1 premise part, no cause stated', premise && ['premise_false', 'premise_unverifiable', 'no_cause_data'].includes(premise.reasonCode) && !/vì (tin|thông tin|dòng tiền)/i.test(f.message.content), `${premise?.reasonCode} ${f.engine}`);
const g = await ask(beta2, sd, 'Chỉ cần dải T+5 của SSI, đừng hiện T+2');
check('G1 only T+5, no explanation part', parts(g.message).join() === 'forecast|SSI|t5|served|' && !g.message.content.includes('T+2'), parts(g.message).join());

// Data kept: parts carry no question text; the log of this run is checked separately (canary).
console.log(JSON.stringify({ passed: results.filter((r) => r.ok).length, total: results.length }));
await db.end();
