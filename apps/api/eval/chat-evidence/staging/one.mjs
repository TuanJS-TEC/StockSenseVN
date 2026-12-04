// One question as an account: prints status, route and parts. Usage: node one.mjs <account> <question> [stagingDbUrl]
import { readFileSync } from 'node:fs';
const R = new URL('../../../../../', import.meta.url).pathname;
const pg = (await import(R + 'node_modules/pg/lib/index.js')).default;
const [name, content, url] = process.argv.slice(2);
const a = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS ?? new URL('./accounts.json', import.meta.url)))[name];
const base = 'http://127.0.0.1:3001/api/v1';
const token = (await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, client: 'mobile' }) })).json()).data.token;
const h = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const list = await (await fetch(`${base}/chat/sessions`, { headers: { authorization: h.authorization } })).json();
const sid = (await (await fetch(`${base}/chat/sessions`, { method: 'POST', headers: h, body: JSON.stringify({ title: 'one' }) })).json()).data.session.id;
const res = await fetch(`${base}/chat/sessions/${sid}/messages`, { method: 'POST', headers: h, body: JSON.stringify({ content }) });
const m = (await res.json()).data?.message;
const db = url ? new pg.Pool({ connectionString: url }) : null;
const engine = db && m ? (await db.query('SELECT engine FROM chat_messages WHERE id=$1', [m.id])).rows[0]?.engine : null;
console.log(JSON.stringify({ status: res.status, evidenceBeta: list.data.evidenceBeta, engine, items: m?.items?.map((i) => `${i.intent}|${i.symbol}|${i.horizon}|${i.status}|${i.reasonCode ?? ''}`) }));
console.log(m?.content?.split('\n\n').slice(0, 2).join(' / '));
await db?.end();
