// Scenario sessions (profile ui): one computer + one phone per account (owner decision 2026-12-12). A new login signs
// out the account's other session of the same device type, and the browser that lost its session says why.
import { chromium } from 'playwright';
import { join } from 'node:path';
import { DEMO_PASSWORD, check, db, finish, http, login, secret } from '../lib.mjs';

const WEB = process.env.WEB_URL;
if (!WEB) { console.error('thiếu WEB_URL: scenario cần profile ui'); process.exit(2); }

const UA = {
  chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36',
};
const cookies = {};
const signIn = async (name) => { cookies[name] = (await login('investor', { userAgent: UA[name] })).cookie; };
const state = async () => Object.fromEntries(await Promise.all(Object.entries(cookies).map(async ([name, cookie]) => {
  const res = await http('/me', { cookie });
  return [name, res.status === 200 ? 200 : `${res.status} ${res.body?.error?.code}`];
})));
const expectState = async (criterion, label, expected) => {
  const actual = await state();
  check(criterion, label, JSON.stringify(actual) === JSON.stringify(expected), { expected, actual });
};
const REPLACED = '401 SESSION_REPLACED';

await signIn('safari'); await signIn('iphone');
await expectState('AC-SES-01', '1 máy tính + 1 điện thoại dùng song song', { safari: 200, iphone: 200 });
await signIn('chrome');
await expectState('AC-SES-02', 'Chrome trên máy tính đăng nhập: Safari trên máy tính bị đăng xuất, điện thoại giữ nguyên', { safari: REPLACED, iphone: 200, chrome: 200 });
await signIn('android');
await expectState('AC-SES-03', 'điện thoại thứ hai đăng nhập: điện thoại cũ bị đăng xuất, máy tính giữ nguyên', { safari: REPLACED, iphone: REPLACED, chrome: 200, android: 200 });
const feature = await http('/alerts/unread-count', { cookie: cookies.safari });
check('AC-SES-02', 'API tính năng (không chỉ /me) cũng trả SESSION_REPLACED', feature.status === 401 && feature.body?.error?.code === 'SESSION_REPLACED',
  { expected: REPLACED, actual: `${feature.status} ${feature.body?.error?.code}` });

await http('/auth/logout', { method: 'POST', cookie: cookies.android });
const loggedOut = await http('/me', { cookie: cookies.android });
check('AC-SES-04', 'tự đăng xuất thì không báo "đăng nhập ở nơi khác"', loggedOut.status === 401 && loggedOut.body?.error?.code === 'UNAUTHENTICATED',
  { expected: '401 UNAUTHENTICATED', actual: `${loggedOut.status} ${loggedOut.body?.error?.code}` });

// 3, not more: this scenario uses all 10 logins per minute the API allows one address.
await Promise.all(Array.from({ length: 3 }, () => login('investor', { userAgent: UA.chrome })));
const { rows: [{ active }] } = await db.query(`SELECT count(*)::int AS active FROM auth_sessions s JOIN users u ON u.id = s.user_id
  WHERE u.email = 'investor@stocksense.vn' AND s.revoked_at IS NULL`);
check('AC-SES-05', '3 lần đăng nhập đồng thời trên máy tính: chỉ còn 1 phiên', active === 1, { expected: 1, actual: active });

const browser = await chromium.launch();
try {
  const open = async () => {
    const context = await browser.newContext({ locale: 'vi-VN', viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    return page;
  };
  const submit = async (page) => {
    await page.fill('#lg-e', 'investor@stocksense.vn');
    await page.fill('#lg-p', DEMO_PASSWORD);
    await page.click('form.login-form button[type=submit]');
    await page.waitForURL((url) => url.pathname === '/overview');
    secret((await page.context().cookies()).find((cookie) => cookie.name === 'stocksense_session')?.value);
  };
  const notice = (page) => page.getByText('đăng nhập trên một trình duyệt khác');
  const seen = (locator) => locator.first().waitFor().then(() => true, () => false);

  const first = await open(); await first.goto(`${WEB}/login`); await submit(first);
  await first.goto(`${WEB}/`); await first.waitForLoadState('networkidle');   // "/" shows the landing page once signed out
  const second = await open(); await second.goto(`${WEB}/login`); await submit(second);
  await first.evaluate(() => window.dispatchEvent(new Event('focus')));
  const kicked = await seen(notice(first));
  await first.screenshot({ path: join(process.env.EVIDENCE_DIR, 'sessions-replaced.png') });
  check('AC-SES-UI-01', 'quay lại trình duyệt cũ: về màn hình đăng nhập kèm lý do', kicked && await first.locator('#lg-e').isVisible(), { expected: true, actual: kicked });
  if (kicked) {
    await submit(first);
    await second.reload();
    const onReload = await seen(notice(second));
    const cleared = await notice(first).count() === 0;
    check('AC-SES-UI-02', 'đăng nhập lại thì mất thông báo; trình duyệt kia tải lại trang cũng thấy lý do', cleared && onReload, { expected: { cleared: true, onReload: true }, actual: { cleared, onReload } });
  }
} finally {
  await browser.close();
}

await finish({ mode: 'fixture+browser', limits: ['Chỉ Chromium; Safari được giả lập bằng User-Agent.', 'LOGIN_OTP=off: bước nhập mã không chạy ở đây.'] });
