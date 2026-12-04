// Seeds two staging portfolios through the website API (as each user). Synthetic trades.
import { readFileSync } from 'node:fs';
const accounts = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS, 'utf8'));
const base = 'http://127.0.0.1:3001/api/v1';
const book = { trader: [['FPT', 'buy', 200, 95000, '2026-11-20'], ['HPG', 'buy', 1000, 26000, '2026-11-21'], ['HPG', 'sell', 300, 27500, '2026-11-26']],
  retail: [['SSI', 'buy', 500, 31000, '2026-11-19']] };
for (const [name, trades] of Object.entries(book)) {
  const a = accounts[name];
  const token = (await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: a.email, password: a.password, client: 'mobile' }) })).json()).data.token;
  const h = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const have = (await (await fetch(`${base}/portfolio`, { headers: h })).json()).data;
  if (have.transactions?.length) { console.log(name, 'already has', have.transactions.length, 'trades'); continue; }
  for (const [symbol, side, quantity, unit_price, executed_at] of trades) {
    const r = await fetch(`${base}/portfolio/transactions`, { method: 'POST', headers: h, body: JSON.stringify({ symbol, side, quantity, unit_price, executed_at }) });
    console.log(name, symbol, side, r.status);
  }
}
