// Scenario roles (profile ui): the role consolidation of 2026-12-09 on the real API and web app (headless Chromium).
// The release goes expand -> contract, so the stage is read from roles.js and recorded in the evidence:
//   before-expand  retail, trader, analyst, admin (Phase 2: retail and trader share one feature set)
//   expand         ROLES = investor, admin; legacy retail/trader/analyst rows are still recognized
//   contract       only investor and admin, in the code and in the database CHECK constraint
// Accounts are the seed demo accounts of the throwaway database (db/seed-demo.js).
import { chromium } from 'playwright';
import { join } from 'node:path';
import { ROLES, ROLE_CAPABILITIES } from '../../../packages/core/src/access/roles.js';
import { createAdminUsersRepository } from '../../../apps/api/src/admin/users-repository.js';
import { hashPassword } from '../../../apps/api/src/auth/password.js';
import { DEMO_PASSWORD, check, db, finish, http, login, save, secret } from '../lib.mjs';

const WEB = process.env.WEB_URL;
if (!WEB) { console.error('thiếu WEB_URL: scenario cần profile ui'); process.exit(2); }

const keys = Object.keys(ROLE_CAPABILITIES).sort();
const stage = !ROLES.INVESTOR ? 'before-expand' : keys.join() === 'admin,investor' ? 'contract' : 'expand';
const investor = stage === 'before-expand' ? 'retail' : 'investor';        // the account that uses the investor features
const otherInvestor = stage === 'before-expand' ? 'trader' : 'investor2';
const defaultRole = stage === 'before-expand' ? 'retail' : 'investor';     // what self-registration must create
console.error(`stage: ${stage}`);

const DEAD = ['forecast.explanation.basic', 'forecast.explanation.trader', 'forecast.explanation.full', 'forecast.hit-rate.read',
  'news.impact.read', 'screener.advanced', 'portfolio.overview.self', 'forecast.audit.read', 'forecast.inputs.read',
  'forecast.replay.create', 'models.evaluation.read', 'models.versions.read', 'models.summary.read', 'admin.models.manage',
  'profile.role.manage.self', 'admin.role-requests.manage'];
const present = Object.entries(ROLE_CAPABILITIES).flatMap(([role, caps]) => caps.filter((cap) => DEAD.includes(cap)).map((cap) => `${role}:${cap}`));
check('AC-ROLE-02', 'không role nào còn quyền chết hoặc quyền của luồng đã xoá', present.length === 0, { expected: [], actual: present });
if (stage === 'expand') {
  check('AC-ROLE-01', 'mở rộng: ROLES (gán được) chỉ còn investor, admin; retail/trader/analyst vẫn được nhận biết',
    JSON.stringify(Object.values(ROLES).sort()) === '["admin","investor"]' && ['retail', 'trader', 'analyst'].every((role) => ROLE_CAPABILITIES[role]),
    { expected: { assignable: ['admin', 'investor'], recognized: ['analyst', 'retail', 'trader'] }, actual: { assignable: Object.values(ROLES).sort(), recognized: keys } });
}
if (stage === 'contract') {
  check('AC-ROLE-01', 'thu hẹp: roles.js chỉ còn investor, admin', keys.join() === 'admin,investor', { expected: ['admin', 'investor'], actual: keys });
}
if (stage !== 'before-expand') {
  const { rows: [{ analysts }] } = await db.query("SELECT count(*)::int AS analysts FROM users WHERE role = 'analyst'");
  check('AC-ROLE-03', 'sau seed không còn tài khoản analyst', analysts === 0, { expected: 0, actual: analysts });
}

const accounts = {};
for (const name of [investor, otherInvestor, 'admin']) {
  const { status, cookie } = await login(name);
  accounts[name] = cookie;
  check('AC-ROLE-00', `đăng nhập tài khoản seed ${name}`, status === 200 && !!cookie, { expected: 200, actual: status });
}
const call = (name, path, options = {}) => http(path, { ...options, cookie: accounts[name] });
const idOf = async (email) => (await db.query('SELECT id FROM users WHERE email = $1', [email])).rows[0]?.id;

const chatLog = { admin: (await call('admin', '/admin/chat-log')).status, [investor]: (await call(investor, '/admin/chat-log')).status,
  [otherInvestor]: (await call(otherInvestor, '/admin/chat-log')).status, anonymous: (await http('/admin/chat-log')).status };
check('AC-ROLE-05', 'nhật ký chat: admin 200, nhà đầu tư 403, chưa đăng nhập 401',
  chatLog.admin === 200 && chatLog[investor] === 403 && chatLog[otherInvestor] === 403 && chatLog.anonymous === 401,
  { expected: { admin: 200, [investor]: 403, [otherInvestor]: 403, anonymous: 401 }, actual: chatLog });

// Phase 2: the investor account uses each former Trader feature through the API.
const started = Date.now();
const pdf = await fetch(`${process.env.BASE}/api/v1/reports/journal.pdf`, { headers: { Cookie: accounts[investor] } });
const pdfMs = Date.now() - started;
const pdfType = pdf.headers.get('content-type'); await pdf.arrayBuffer();
const features = {
  import: (await call(investor, '/portfolio/transactions/import', { body: { transactions: [
    { symbol: 'FPT', side: 'buy', quantity: 100, unit_price: 52700, fee: 0, executed_at: '2026-10-07T09:15:00+07:00' }] } })).status,
  quantity: await call(investor, '/plans/calc', { body: { side: 'long', entry_price: 52700, stop_price: 50000, target_price: 58000, capital_vnd: 100_000_000, risk_pct: 1 } })
    .then((res) => `${res.status} max_quantity=${res.body?.data?.max_quantity ?? null}`),
  profile: (await call(investor, '/me/profile', { method: 'PUT', body: { capital_vnd: 100_000_000, risk_pct: 1 } })).status,
  journalManual: (await call(investor, '/journal', { body: { symbol: 'FPT', title: 'Ghi chép kiểm chứng phân quyền' } })).status,
  journalStats: (await call(investor, '/journal/stats')).status,
  journalPdf: `${pdf.status} ${pdfType}`,
  savedFilter: (await call(investor, '/screener/saved-filters', { body: { name: 'Kiểm chứng phân quyền', filters: { exchange: 'HOSE' } } })).status,
};
save('roles-features.json', { account: investor, features, journal_pdf_ms: pdfMs });
check('AC-ROLE-08', `${investor} dùng được tính năng Trader cũ: import, khối lượng, hồ sơ đầu tư, Journal (thủ công, thống kê, PDF), lưu bộ lọc`,
  features.import === 200 && /^200 max_quantity=\d+/.test(features.quantity) && features.profile === 200 && features.journalManual === 201 &&
  features.journalStats === 200 && features.journalPdf === '200 application/pdf' && features.savedFilter === 200,
  { expected: { import: 200, quantity: '200 max_quantity=<số>', profile: 200, journalManual: 201, journalStats: 200, journalPdf: '200 application/pdf', savedFilter: 200 }, actual: features });

// Registration: always the default role, whatever the payload asks for.
const newEmail = `verify-${process.env.RUN_ID.toLowerCase()}@example.com`;
const registered = await http('/auth/register', { body: { email: newEmail, password: DEMO_PASSWORD, age_confirmed: true, terms_accepted: true,
  privacy_accepted: true, role: 'admin' } });
const { rows: [newUser] } = await db.query('SELECT role FROM users WHERE email = $1', [newEmail]);
check('AC-ROLE-11', `đăng ký mới nhận role mặc định '${defaultRole}', bỏ qua role trong payload`, registered.status === 202 && newUser?.role === defaultRole,
  { expected: { status: 202, role: defaultRole }, actual: { status: registered.status, role: newUser?.role ?? null } });

// No self-elevation: profile payload, admin API as a non-admin.
const investorId = await idOf(`${investor}@stocksense.vn`);
const elevation = {
  profileWithRole: (await call(investor, '/me/profile', { method: 'PUT', body: { capital_vnd: 100_000_000, risk_pct: 1, role: 'admin' } })).status,
  patchSelf: (await call(investor, `/admin/users/${investorId}`, { method: 'PATCH', body: { role: 'admin' } })).status,
  createAdmin: (await call(investor, '/admin/users', { body: { email: 'verify-elevate@example.com', role: 'admin' } })).status,
  roleAfter: (await call(investor, '/me')).body?.data?.user?.role ?? null,
};
check('AC-ROLE-10', 'nhà đầu tư không tự nâng thành admin (hồ sơ có role, PATCH, tạo user): role giữ nguyên',
  elevation.patchSelf === 403 && elevation.createAdmin === 403 && elevation.roleAfter === defaultRole,
  { expected: { patchSelf: 403, createAdmin: 403, roleAfter: defaultRole }, actual: elevation });

if (stage === 'expand') {
  // Rows still holding legacy values must keep working until the data migration.
  const hash = await hashPassword(DEMO_PASSWORD);
  const legacy = {};
  for (const role of ['retail', 'trader', 'analyst']) {
    await db.query(`INSERT INTO users(email, password_hash, role, must_change_password, email_verified_at, created_via)
      VALUES ($1, $2, $3, false, now(), 'admin')`, [`legacy-${role}@stocksense.vn`, hash, role]);
    const { status, cookie } = await login(`legacy-${role}`);
    legacy[role] = { login: status, me: (await http('/me', { cookie })).body?.data?.user?.role ?? null,
      journalStats: (await http('/journal/stats', { cookie })).status, chatLog: (await http('/admin/chat-log', { cookie })).status };
  }
  const adminList = (await call('admin', '/admin/users')).status;
  check('AC-ROLE-13', 'mở rộng: tài khoản còn giữ retail/trader/analyst đăng nhập được, có tính năng nhà đầu tư; trang admin liệt kê được',
    ['retail', 'trader', 'analyst'].every((role) => legacy[role].login === 200 && legacy[role].me === role && legacy[role].journalStats === 200) &&
    legacy.retail.chatLog === 403 && legacy.trader.chatLog === 403 && legacy.analyst.chatLog === 200 && adminList === 200,
    { expected: 'login 200, journal 200; chat-log: retail/trader 403, analyst 200 (như trước); /admin/users 200', actual: { ...legacy, adminList } });
  await db.query("DELETE FROM users WHERE email LIKE 'legacy-%@stocksense.vn'");
}
// Release step d (migration 040) follows the contract deploy (step c): the CHECK is only asserted once 040 is applied.
const has040 = (await db.query("SELECT 1 FROM schema_migrations WHERE version LIKE '040\\_%'")).rowCount > 0;
if (stage === 'contract' && has040) {
  const rejected = [];
  for (const role of ['retail', 'trader', 'analyst', 'superuser']) {
    await db.query(`INSERT INTO users(email, password_hash, role, created_via) VALUES ($1, 'x', $2, 'admin')`, [`check-${role}@example.com`, role])
      .then(() => db.query('DELETE FROM users WHERE email = $1', [`check-${role}@example.com`]), (error) => { if (error.code === '23514') rejected.push(role); });
  }
  check('AC-ROLE-14', 'thu hẹp: CHECK constraint của DB từ chối retail, trader, analyst', rejected.join() === 'retail,trader,analyst,superuser',
    { expected: ['retail', 'trader', 'analyst', 'superuser'], actual: rejected });
}

const browser = await chromium.launch();
const pageErrors = [];
async function signIn(name) {
  const context = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error) => pageErrors.push(`${name}: ${String(error.message).slice(0, 200)}`));
  await page.goto(`${WEB}/login`);
  await page.fill('#lg-e', `${name}@stocksense.vn`);
  await page.fill('#lg-p', DEMO_PASSWORD);
  await page.click('form.login-form button[type=submit]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
  const session = (await context.cookies()).find((cookie) => cookie.name === 'stocksense_session')?.value;
  secret(session);
  accounts[name] = `stocksense_session=${session}`;   // this login signed out the earlier desktop session of the account
  return page;
}
const bodyText = (page) => page.locator('body').innerText();
const shot = (page, name) => page.screenshot({ path: join(process.env.EVIDENCE_DIR, name), fullPage: true });
const seen = (locator) => locator.first().waitFor().then(() => true, () => false);
try {
  const user = await signIn(investor);
  await user.goto(`${WEB}/overview`);
  await user.waitForLoadState('networkidle');
  const overview = await bodyText(user);
  // FocusShell draws icon-only nav buttons: the label lives in data-tip, not in the visible text.
  const evalMenu = await user.locator('[data-tip*="Đánh giá mô hình"], [title*="Đánh giá mô hình"]').count() + (overview.includes('Đánh giá mô hình') ? 1 : 0);
  const navButtons = await user.locator('[data-tip]').count();
  check('AC-ROLE-UI-01', 'menu của nhà đầu tư không còn "Đánh giá mô hình" (chữ, data-tip, title)', navButtons > 0 && evalMenu === 0,
    { expected: { navButtons: '> 0', evalMenu: 0 }, actual: { navButtons, evalMenu } });

  await user.goto(`${WEB}/settings/account`);
  const consentsShown = await seen(user.getByText('Đồng ý đã lưu'));
  const account = await bodyText(user);
  await shot(user, 'roles-account.png');
  const leftovers = ['Nâng cấp lên Trader', 'Hạ cấp về', 'Yêu cầu quyền Analyst'].filter((text) => account.includes(text));
  check('AC-ROLE-UI-02', 'trang Tài khoản không còn nâng/hạ cấp và yêu cầu Analyst; lịch sử đồng ý vẫn hiện', consentsShown && leftovers.length === 0,
    { expected: { consentsShown: true, leftovers: [] }, actual: { consentsShown, leftovers } });

  // Phase 2 on screen: the four former Trader feature groups.
  await user.goto(`${WEB}/journal`);
  const journal = { manual: await seen(user.getByRole('button', { name: 'Ghi thủ công' })), export: await seen(user.locator('button[title="Xuất theo khoảng ngày đang lọc"]')) };
  await shot(user, 'roles-journal.png');
  await user.goto(`${WEB}/screener`);
  const savedFilters = await seen(user.getByText('Bộ lọc đã lưu:'));
  await shot(user, 'roles-screener.png');
  await user.goto(`${WEB}/plans`);
  const quantity = await seen(user.getByText('cp, làm tròn lô 100'));
  await shot(user, 'roles-plans.png');
  // Session Pulse needs live board rows; the harness runs without the live board, so it is checked in the release rehearsal.
  const screens = { journalManual: journal.manual, journalExport: journal.export, savedFilters, quantity };
  check('AC-ROLE-UI-05', `${investor} thấy tính năng Trader cũ trên giao diện: Journal thủ công + xuất PDF, bộ lọc đã lưu, khối lượng`,
    Object.values(screens).every(Boolean), { expected: 'mọi mục true', actual: screens });

  const admin = await signIn('admin');
  await admin.goto(`${WEB}/admin/chat-log`);
  const chatLogShown = await seen(admin.getByText('Nhật ký Chat'));
  const adminText = await bodyText(admin);
  await shot(admin, 'roles-admin.png');
  save('roles-ui.txt', `--- ${investor} /overview\n${overview}\n--- ${investor} /settings/account\n${account}\n--- admin /admin/chat-log\n${adminText}\n`);
  check('AC-ROLE-UI-03', 'admin vẫn có "Nhật ký Chat", không còn tab "Yêu cầu nâng quyền"', chatLogShown && !adminText.includes('Yêu cầu nâng quyền'),
    { expected: { chatLogShown: true, roleRequestsTab: false }, actual: { chatLogShown, roleRequestsTab: adminText.includes('Yêu cầu nâng quyền') } });
  check('AC-ROLE-UI-04', 'không có lỗi JavaScript chưa bắt', pageErrors.length === 0, { expected: [], actual: pageErrors });
} finally {
  await browser.close();
}

// Last: calls that change roles or remove endpoints run after everything else.
const removed = [
  [investor, '/me/upgrade/trader', { body: { experience: '1_3y', purpose: 'personal', acknowledged: true } }],
  [otherInvestor, '/me/downgrade/retail', { method: 'POST' }],
  [investor, '/me/role-requests', {}],
  [investor, '/me/role-requests', { body: { organization: 'x', position: 'x', work_email: 'a@b.vn', purpose: 'x' } }],
  ['admin', '/admin/role-requests', {}],
  ['admin', '/admin/role-requests/00000000-0000-4000-8000-000000000000/approve', { method: 'POST' }],
];
const removedStatus = [];
for (const [name, path, options] of removed) removedStatus.push(`${options.body || options.method ? 'POST' : 'GET'} ${path} as ${name}: ${(await call(name, path, options)).status}`);
check('AC-ROLE-04', 'endpoint nâng/hạ cấp và yêu cầu Analyst đã xoá: 404', removedStatus.every((line) => line.endsWith(': 404')),
  { expected: 'mọi dòng 404', actual: removedStatus });

// Admin may only assign roles in ROLES; values outside it are refused.
const otherId = await idOf(`${otherInvestor}@stocksense.vn`);
const invalid = stage === 'before-expand' ? ['superuser'] : ['superuser', 'analyst', 'retail', 'trader'];
const invalidStatus = {};
for (const role of invalid) {
  invalidStatus[`create:${role}`] = (await call('admin', '/admin/users', { body: { email: `verify-${role}@example.com`, role } })).status;
  invalidStatus[`patch:${role}`] = (await call('admin', `/admin/users/${otherId}`, { method: 'PATCH', body: { role } })).status;
}
check('AC-ROLE-12', `admin không gán được role ngoài ROLES (${invalid.join(', ')}): 422`, Object.values(invalidStatus).every((status) => status === 422),
  { expected: 'mọi giá trị 422', actual: invalidStatus });

// Admin PATCH keeps both guards: no change to oneself, always one active admin left.
const adminId = await idOf('admin@stocksense.vn');
const selfChange = { role: (await call('admin', `/admin/users/${adminId}`, { method: 'PATCH', body: { role: defaultRole } })).body?.error?.code ?? null,
  deactivate: (await call('admin', `/admin/users/${adminId}`, { method: 'PATCH', body: { is_active: false } })).body?.error?.code ?? null };
// No API caller can reach the last-admin guard (the caller is itself an active admin), so it is checked on the repository.
const lastAdmin = await createAdminUsersRepository(db).update(investorId, adminId, { role: defaultRole }).then(() => 'changed', (error) => error.code ?? String(error));
const { rows: [{ admins }] } = await db.query("SELECT count(*)::int AS admins FROM users WHERE role = 'admin' AND is_active");
check('AC-ROLE-09', 'admin PATCH: không sửa chính mình (409), luôn còn ít nhất một admin (409 LAST_ADMIN)',
  selfChange.role === 'SELF_MODIFICATION_BLOCKED' && selfChange.deactivate === 'SELF_MODIFICATION_BLOCKED' && lastAdmin === 'LAST_ADMIN' && admins === 1,
  { expected: { role: 'SELF_MODIFICATION_BLOCKED', deactivate: 'SELF_MODIFICATION_BLOCKED', lastAdmin: 'LAST_ADMIN', activeAdmins: 1 },
    actual: { ...selfChange, lastAdmin, activeAdmins: admins } });

await finish({ mode: `fixture+browser (stage ${stage})`, limits: [
  `Giai đoạn đọc từ roles.js: ${stage}. Tiêu chí riêng của giai đoạn khác không chạy trong lần này.`,
  ...(stage === 'contract' && !has040 ? ['NOT_RUN: AC-ROLE-14 (migration 040 chưa có trong database).'] : []),
  'Tài khoản seed của database tạm; web chạy bằng vite dev, không phải bản build Caddy phục vụ.',
  'NOT_RUN: Nhịp phiên chi tiết (cần bảng giá trực tuyến, harness tắt LIVE_BOARD); kiểm ở buổi diễn tập release.',
  `Xuất Journal PDF: ${pdfMs} ms trên database tạm (đo một lần, không phải tải thật).`,
  'Ảnh chụp roles-*.png chỉ hỗ trợ; kết luận dựa trên assertion.',
] });
