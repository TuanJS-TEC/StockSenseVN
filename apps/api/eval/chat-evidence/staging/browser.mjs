// Browser E2E of the knowledge beta (Playwright): web on 5174 proxying to the staging beta API. Env: E2E_ACCOUNTS, PLAYWRIGHT_MODULE.
// Browser E2E of the knowledge beta: transcript survives reload for the same account, is gone after logout/other account.
import { readFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright'); // a Playwright install outside the repo
const accounts = JSON.parse(readFileSync(process.env.E2E_ACCOUNTS, 'utf8'));
const base = 'http://127.0.0.1:5174';
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`); };
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
async function login(name) {
  await page.goto(`${base}/login`);
  await page.fill('#lg-e', accounts[name].email);
  await page.fill('#lg-p', accounts[name].password);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
}
async function logout() { await page.getByRole('button', { name: 'Đăng xuất' }).first().click(); await page.locator('#lg-e').waitFor({ timeout: 15000 }); }
const keys = () => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('stocksense.chatBeta.')));

await login('trader');
await page.goto(`${base}/chat`);
await page.getByText('Chat thử nghiệm — dữ liệu và dự báo chỉ để tham khảo, không phải khuyến nghị đầu tư.').waitFor({ timeout: 15000 });
check('W1 beta banner for an invited account', true);
await page.fill('#chat-beta-message', 'Mức bao phủ dự báo là gì?');
await page.keyboard.press('Enter');
await page.getByText('mức bao phủ mục tiêu 80%').first().waitFor({ timeout: 20000 });
check('W2 answer shown', true);
await page.reload();
await page.getByText('Mức bao phủ dự báo là gì?').first().waitFor({ timeout: 15000 });
check('W3 transcript survives reload (same tab, same account)', true, JSON.stringify(await keys()));
await logout();
check('W4 logout clears the transcript', (await keys()).length === 0, JSON.stringify(await keys()));
await login('analyst');
await page.goto(`${base}/chat`);
await page.getByText('Chat thử nghiệm').first().waitFor({ timeout: 15000 });
const leaked = await page.getByText('Mức bao phủ dự báo là gì?').count();
check('W5 another account sees nothing of the previous one', leaked === 0);
// Planted copy of another account (as if left by a crash) is not restored and is removed.
await page.evaluate((id) => sessionStorage.setItem(`stocksense.chatBeta.${id}`, JSON.stringify({ userId: id, messages: [{ id: 'x', role: 'user', content: 'CÂU CỦA TRADER', created_at: new Date().toISOString() }] })), accounts.trader.id);
await page.reload();
await page.getByText('Chat thử nghiệm').first().waitFor({ timeout: 15000 });
check('W6 a copy of another account is not restored and is removed', (await page.getByText('CÂU CỦA TRADER').count()) === 0 && !(await keys()).includes(`stocksense.chatBeta.${accounts.trader.id}`), JSON.stringify(await keys()));
await logout();
await login('outsider');
await page.goto(`${base}/chat`);
await page.waitForTimeout(2000);
check('W7 account outside the allowlist: no beta page', (await page.getByText('Chat thử nghiệm').count()) === 0 && (await page.locator('#chat-beta-message').count()) === 0);
console.log(JSON.stringify({ passed: results.filter(Boolean).length, total: results.length }));
await browser.close();
