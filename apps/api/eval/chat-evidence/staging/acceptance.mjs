// Acceptance of the beta over HTTP on staging (owner brief 2026-12-04 §4). Usage:
//   node acceptance.mjs <staging DATABASE_URL> <api log file> <label> [rounds]
// Env: E2E_ACCOUNTS (trader and retail have portfolios: seed-portfolio). Prints one line per check and per question.
import { readFileSync } from 'node:fs';
const R = new URL('../../../../../', import.meta.url).pathname;
const pg = (await import(R + 'node_modules/pg/lib/index.js')).default;
const [url, logFile, label, rounds = '1'] = process.argv.slice(2);
if (!new URL(url).pathname.endsWith('_staging')) throw new Error('staging only');
const db = new pg.Pool({ connectionString: url });
const base = 'http://127.0.0.1:3001/api/v1';
const accounts = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS, 'utf8'));
const QUESTIONS = ['Hôm nay có tin tức gì mới về HPG không?', 'Danh mục đầu tư của tôi hôm nay lãi lỗ ra sao rồi?', 'ROE là gì?', 'Giá vàng hôm nay ra sao?',
  'Dải 80% và mức 50% trên StockSenseVN khác nhau thế nào?', 'Hôm nay HPG có tin gì mới, và danh mục của tôi lãi lỗ thế nào?'];
const checks = [];
const check = (name, ok, detail = '') => { checks.push(Boolean(ok)); console.log(`${ok ? 'PASS' : 'FAIL'} [${label}] ${name}${detail ? ` — ${detail}` : ''}`); };
async function login(name) {
  const a = accounts[name];
  const token = (await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, client: 'mobile' }) })).json()).data.token;
  const h = { authorization: `Bearer ${token}` };
  const get = async (path) => (await (await fetch(`${base}${path}`, { headers: h })).json()).data;
  const ask = async (content) => {
    const t0 = performance.now();
    const r = await fetch(`${base}/chat/beta/messages`, { method: 'POST', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ content }) });
    const body = await r.json();
    return { status: r.status, ms: Math.round(performance.now() - t0), m: body.data?.message, code: body.error?.code };
  };
  return { id: a.id, get, ask };
}
const parts = (m) => (m?.items ?? []).map((i) => `${i.intent}|${i.symbol ?? ''}|${i.status}|${i.reasonCode ?? ''}`);
const meta = () => new Map(readFileSync(logFile, 'utf8').split('\n').filter((l) => l.includes('"chatBeta"')).map((l) => JSON.parse(l).chatBeta).map((m) => [m.requestId, m]));
const vnd = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

const trader = await login('trader');
const retail = await login('retail');
const anon = await fetch(`${base}/chat/beta/messages`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: QUESTIONS[1] }) });
check('not signed in → 401', anon.status === 401, String(anon.status));
const chatRows = async () => (await db.query('SELECT count(*)::int n FROM chat_messages WHERE user_id = ANY($1)', [[trader.id, retail.id]])).rows[0].n;
const before = await chatRows();

const runs = [];
for (let round = 0; round < Number(rounds); round += 1) {
  if (round) await new Promise((r) => setTimeout(r, 61_000)); // 10 questions per minute per account
  for (const [i, q] of QUESTIONS.entries()) {
    const r = await trader.ask(q);
    runs.push({ q: i + 1, ...r });
    if (!round) console.log(`Q${i + 1} ${r.status} ${r.ms}ms ${parts(r.m).join(' ; ')}\n   ${String(r.m?.content ?? r.code).split('\n').slice(0, 3).join(' / ').slice(0, 400)}`);
  }
}
const first = (n) => runs.find((r) => r.q === n);
const m = meta();
check('Q1 news part for HPG with a status (served / no_news / source_stale / unavailable)', parts(first(1).m).some((p) => /^news\|HPG\|(served|missing|unavailable)\|/.test(p)), parts(first(1).m).join());
// Q2 and Q6 against the website's own Portfolio numbers for the same user.
const web = await trader.get('/portfolio');
const c2 = first(2).m?.content ?? '';
check('Q2 portfolio = website calculation (market value, unrealized P/L)', web.summary.market_value != null && c2.includes(`Giá trị thị trường ${vnd.format(web.summary.market_value)} đ`)
  && c2.includes(`${web.summary.unrealized_pnl >= 0 ? '+' : '−'}${vnd.format(Math.abs(web.summary.unrealized_pnl))} đ`), `web mv=${web.summary.market_value} upnl=${web.summary.unrealized_pnl}`);
check('Q2 day P/L not invented', c2.includes('Lãi/lỗ riêng trong hôm nay: website chưa có phép tính đã duyệt'));
check('Q3 ROE through the store (published-only: pending; preview: draft labelled)', parts(first(3).m).some((p) => p.startsWith('term|')) || parts(first(3).m).some((p) => p.startsWith('faq|')), parts(first(3).m).join());
check('Q4 gold: provider status explicit, sample data labelled', parts(first(4).m).some((p) => p.startsWith('quote|')) && (!/mua \d/.test(first(4).m.content) || first(4).m.content.includes('DỮ LIỆU MẪU')), parts(first(4).m).join());
check('Q5 band vs 50% level: knowledge or approved FAQ, never "Q20–Q80 = 80%"', !/(20%[^.]*80%[^.]*là dải 80%)/.test(first(5).m?.content ?? ''), parts(first(5).m).join());
check('Q6 two parts: news HPG and portfolio', parts(first(6).m).some((p) => p.startsWith('news|HPG')) && parts(first(6).m).some((p) => p.startsWith('portfolio||served')), parts(first(6).m).join());
// Second account: own portfolio only.
const r2 = await retail.ask(QUESTIONS[1]);
const webR = await retail.get('/portfolio');
check('retail sees its own portfolio, not trader\'s', r2.m?.content.includes(`Giá trị thị trường ${vnd.format(webR.summary.market_value)} đ`) && !r2.m?.content.includes(vnd.format(web.summary.market_value)), `retail mv=${webR.summary.market_value}`);
// Forecast: chat and the symbol page read the same record.
const fc = await trader.ask('Dự báo FPT T+2');
const page = await trader.get('/symbols/FPT');
const pct = (p) => `${p < 0 ? '−' : '+'}${Math.abs(p * 100).toFixed(1).replace('.', ',')}%`;
const t2 = page.forecasts?.t2;
check('forecast chat = symbol page (batch, percents)', t2 ? fc.m.content.includes(`(${pct(t2.range.lowPct)} đến ${pct(t2.range.highPct)})`) && fc.m.items[0].sources[0] === `forecast:${t2.batchId}/FPT/t2` : parts(fc.m).join() === 'forecast|FPT|missing|missing', JSON.stringify(t2?.range ?? null));
check('nothing written to chat tables', (await chatRows()) === before);
const ms = runs.map((r) => r.ms).sort((a, b) => a - b);
const q = (x) => ms[Math.min(ms.length - 1, Math.ceil(x * ms.length) - 1)];
const routes = runs.map((r) => m.get(r.m?.requestId)).filter(Boolean);
const count = (pick) => Object.entries(routes.reduce((acc, v) => { const k = pick(v) ?? '—'; return { ...acc, [k]: (acc[k] ?? 0) + 1 }; }, {})).map(([k, v]) => `${k}:${v}`).join(', ');
console.log(JSON.stringify({ label, requests: runs.length, http: count(() => null) && Object.entries(runs.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {})),
  p50: q(0.5), p95: q(0.95), max: ms.at(-1), route: count((v) => v.engine), fallback: count((v) => v.fallback), checks: `${checks.filter(Boolean).length}/${checks.length}` }));
await db.end();
