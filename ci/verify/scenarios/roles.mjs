// Scenario roles (profile ui): the role set after the 2026-12-09 consolidation (no analyst, no self upgrade/downgrade,
// no analyst requests, no dead capabilities), checked on the real API and in the real web app (headless Chromium).
// Accounts are the seed demo accounts of the throwaway database (db/seed-demo.js).
import { chromium } from 'playwright';
import { join } from 'node:path';
import { ROLE_CAPABILITIES } from '../../../packages/core/src/access/roles.js';
import { check, db, finish, http, login, save, secret } from '../lib.mjs';

const WEB = process.env.WEB_URL;
if (!WEB) { console.error('thiếu WEB_URL: scenario cần profile ui'); process.exit(2); }

const DEAD = ['forecast.explanation.basic', 'forecast.explanation.trader', 'forecast.explanation.full', 'forecast.hit-rate.read',
  'news.impact.read', 'screener.advanced', 'portfolio.overview.self', 'forecast.audit.read', 'forecast.inputs.read',
  'forecast.replay.create', 'models.evaluation.read', 'models.versions.read', 'models.summary.read',
  'profile.role.manage.self', 'admin.role-requests.manage'];
const present = Object.entries(ROLE_CAPABILITIES).flatMap(([role, caps]) => caps.filter((cap) => DEAD.includes(cap)).map((cap) => `${role}:${cap}`));
check('AC-ROLE-01', 'roles.js chỉ còn retail, trader, admin', JSON.stringify(Object.keys(ROLE_CAPABILITIES).sort()) === '["admin","retail","trader"]',
  { expected: ['admin', 'retail', 'trader'], actual: Object.keys(ROLE_CAPABILITIES).sort() });
check('AC-ROLE-02', 'không role nào còn quyền chết hoặc quyền của luồng đã xoá', present.length === 0, { expected: [], actual: present });

const { rows: [{ analysts }] } = await db.query("SELECT count(*)::int AS analysts FROM users WHERE role = 'analyst'");
check('AC-ROLE-03', 'sau seed không còn tài khoản analyst', analysts === 0, { expected: 0, actual: analysts });

const accounts = {};
for (const role of ['retail', 'trader', 'admin']) {
  const { status, cookie } = await login(role);
  accounts[role] = cookie;
  check('AC-ROLE-00', `đăng nhập ${role} seed`, status === 200 && !!cookie, { expected: 200, actual: status });
}
const call = (role, path, options = {}) => http(path, { ...options, cookie: accounts[role] });

const chatLog = { admin: (await call('admin', '/admin/chat-log')).status, trader: (await call('trader', '/admin/chat-log')).status,
  retail: (await call('retail', '/admin/chat-log')).status, anonymous: (await http('/admin/chat-log')).status };
check('AC-ROLE-05', 'nhật ký chat: admin 200, trader/retail 403, chưa đăng nhập 401',
  chatLog.admin === 200 && chatLog.trader === 403 && chatLog.retail === 403 && chatLog.anonymous === 401, { expected: { admin: 200, trader: 403, retail: 403, anonymous: 401 }, actual: chatLog });

// Phase 1 must not change what each role can do today (Phase 2 widens retail).
const today = { traderStats: (await call('trader', '/journal/stats')).status, retailStats: (await call('retail', '/journal/stats')).status,
  retailConsents: (await call('retail', '/me/consents')).status, traderConsents: (await call('trader', '/me/consents')).status };
check('AC-ROLE-07', 'quyền hiện có giữ nguyên: trader thống kê Journal 200, retail 403; lịch sử đồng ý 200',
  today.traderStats === 200 && today.retailStats === 403 && today.retailConsents === 200 && today.traderConsents === 200,
  { expected: { traderStats: 200, retailStats: 403, retailConsents: 200, traderConsents: 200 }, actual: today });

const browser = await chromium.launch();
const pageErrors = [];
async function signIn(role) {
  const context = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error) => pageErrors.push(`${role}: ${String(error.message).slice(0, 200)}`));
  await page.goto(`${WEB}/login`);
  await page.fill('#lg-e', `${role}@stocksense.vn`);
  await page.fill('#lg-p', `${role}12345678`);
  await page.click('form.login-form button[type=submit]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
  secret((await context.cookies()).find((cookie) => cookie.name === 'stocksense_session')?.value);
  return page;
}
const bodyText = (page) => page.locator('body').innerText();
try {
  const retail = await signIn('retail');
  await retail.goto(`${WEB}/overview`);
  await retail.waitForLoadState('networkidle');
  const overview = await bodyText(retail);
  // FocusShell draws icon-only nav buttons: the label lives in data-tip, not in the visible text.
  const evalMenu = await retail.locator('[data-tip*="Đánh giá mô hình"], [title*="Đánh giá mô hình"]').count() + (overview.includes('Đánh giá mô hình') ? 1 : 0);
  const navButtons = await retail.locator('[data-tip]').count();
  check('AC-ROLE-UI-01', 'menu của nhà đầu tư không còn "Đánh giá mô hình" (chữ, data-tip, title)', navButtons > 0 && evalMenu === 0,
    { expected: { navButtons: '> 0', evalMenu: 0 }, actual: { navButtons, evalMenu } });

  await retail.goto(`${WEB}/settings/account`);
  const consentsShown = await retail.getByText('Đồng ý đã lưu').waitFor().then(() => true, () => false);
  const account = await bodyText(retail);
  await retail.screenshot({ path: join(process.env.EVIDENCE_DIR, 'roles-account.png'), fullPage: true });
  const leftovers = ['Nâng cấp lên Trader', 'Hạ cấp về', 'Yêu cầu quyền Analyst'].filter((text) => account.includes(text));
  check('AC-ROLE-UI-02', 'trang Tài khoản không còn nâng/hạ cấp và yêu cầu Analyst; lịch sử đồng ý vẫn hiện', consentsShown && leftovers.length === 0,
    { expected: { consentsShown: true, leftovers: [] }, actual: { consentsShown, leftovers } });

  const admin = await signIn('admin');
  await admin.goto(`${WEB}/admin/chat-log`);
  const chatLogShown = await admin.getByText('Nhật ký Chat').first().waitFor().then(() => true, () => false);
  const adminText = await bodyText(admin);
  await admin.screenshot({ path: join(process.env.EVIDENCE_DIR, 'roles-admin.png'), fullPage: true });
  save('roles-ui.txt', `--- retail /overview\n${overview}\n--- retail /settings/account\n${account}\n--- admin /admin/chat-log\n${adminText}\n`);
  check('AC-ROLE-UI-03', 'admin vẫn có "Nhật ký Chat", không còn tab "Yêu cầu nâng quyền"', chatLogShown && !adminText.includes('Yêu cầu nâng quyền'),
    { expected: { chatLogShown: true, roleRequestsTab: false }, actual: { chatLogShown, roleRequestsTab: adminText.includes('Yêu cầu nâng quyền') } });
  check('AC-ROLE-UI-04', 'không có lỗi JavaScript chưa bắt', pageErrors.length === 0, { expected: [], actual: pageErrors });
} finally {
  await browser.close();
}
// Last: on the old code these calls revoke sessions (downgrade, role change), so they run after everything else.
const removed = [
  ['retail', '/me/upgrade/trader', { body: { experience: 'none', purpose: 'personal', acknowledged: true } }],
  ['trader', '/me/downgrade/retail', { method: 'POST' }],
  ['retail', '/me/role-requests', {}],
  ['retail', '/me/role-requests', { body: { organization: 'x', position: 'x', work_email: 'a@b.vn', purpose: 'x' } }],
  ['admin', '/admin/role-requests', {}],
  ['admin', '/admin/role-requests/00000000-0000-4000-8000-000000000000/approve', { method: 'POST' }],
];
const removedStatus = [];
for (const [role, path, options] of removed) removedStatus.push(`${options.body || options.method ? 'POST' : 'GET'} ${path} as ${role}: ${(await call(role, path, options)).status}`);
check('AC-ROLE-04', 'endpoint nâng/hạ cấp và yêu cầu Analyst đã xoá: 404', removedStatus.every((line) => line.endsWith(': 404')),
  { expected: 'mọi dòng 404', actual: removedStatus });

const { rows: [retailUser] } = await db.query("SELECT id FROM users WHERE email = 'retail@stocksense.vn'");
const roleWrites = {
  create: (await call('admin', '/admin/users', { body: { email: 'verify-analyst@example.com', role: 'analyst' } })).status,
  patch: (await call('admin', `/admin/users/${retailUser.id}`, { method: 'PATCH', body: { role: 'analyst' } })).status,
};
check('AC-ROLE-06', "admin không tạo hoặc đổi sang role 'analyst' được: 422", roleWrites.create === 422 && roleWrites.patch === 422,
  { expected: { create: 422, patch: 422 }, actual: roleWrites });

await finish({ mode: 'fixture+browser', limits: [
  'Tài khoản seed của database tạm; web chạy bằng vite dev, không phải bản build Caddy phục vụ.',
  'Ảnh chụp roles-*.png chỉ hỗ trợ; kết luận dựa trên assertion.',
] });
