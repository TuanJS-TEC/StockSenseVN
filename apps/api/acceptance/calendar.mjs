// Acceptance of the confirmed calendar on staging (plan 2026-11-29-market-calendar-coverage, Task 6): for FPT the symbol page
// target, the chat card and the Trade Plan band must give the same due date and status, from one calendar version. SHS has
// no forecast (display only), so only its Trade Plan settlement status is checked.
// BASE=http://127.0.0.1:3200 CHAT_EMAIL=… CHAT_PASSWORD=… CASE=A|B|C node --env-file=.env apps/api/acceptance/calendar.mjs
const vi = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('vi-VN', { timeZone: 'UTC' });

// What each case expects (staging data as described in README.md): FPT band targets, SHS settlement status.
const EXPECT = {
  A: { target: { status: 'confirmed' }, settlement: 'ok' },
  B: { target: { status: 'calendar_incomplete', firstUnknownDate: '2026-12-01' }, settlement: 'calendar_incomplete' },
  C: { target: { status: 'symbol_exception' }, settlement: 'symbol_exception' },
};

export function cardPhrase(target) {
  if (target.status === 'confirmed') return `đáo hạn ${vi(target.date)}`;
  if (target.status === 'symbol_exception') return 'mã tạm ngừng giao dịch trong kỳ';
  return target.firstUnknownDate ? `chưa xác nhận lịch từ ${vi(target.firstUnknownDate)}` : 'chưa xác nhận lịch giao dịch';
}

// One card is the block that starts with "SYM T+n:" (blocks are separated by a blank line).
const cardOf = (content, symbol, horizon) => content.split('\n\n').find((block) => block.startsWith(`${symbol} T+${horizon.slice(1)}:`)) ?? '';

async function main() {
  const { BASE = 'http://127.0.0.1:3200', CHAT_EMAIL, CHAT_PASSWORD, DATABASE_URL, CASE = 'A' } = process.env;
  if (!CHAT_EMAIL || !CHAT_PASSWORD || !DATABASE_URL) throw new Error('CHAT_EMAIL, CHAT_PASSWORD and DATABASE_URL are required');
  if (!new URL(DATABASE_URL).pathname.endsWith('_staging')) throw new Error('refusing: DATABASE_URL is not a _staging database');
  if (!EXPECT[CASE]) throw new Error(`unknown case ${CASE}`);
  // The staging .env names the staging API port; anything else may be the live API (3100).
  if (new URL(BASE).port !== String(process.env.API_PORT)) throw new Error(`refusing: BASE ${BASE} is not the staging API port ${process.env.API_PORT}`);
  let cookie = '';
  const call = async (path, body) => {
    const response = await fetch(`${BASE}/api/v1${path}`, { method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status} ${await response.text()}`);
    cookie ||= response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
    return (await response.json()).data;
  };
  await call('/auth/login', { email: CHAT_EMAIL, password: CHAT_PASSWORD });
  const { session } = await call('/chat/sessions', { title: `calendar acceptance ${CASE}` });
  const failures = [];
  const fail = (text) => { failures.push(`case ${CASE}: ${text}`); };

  const { default: pg } = await import('pg');
  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query("SELECT holiday::text FROM market_holidays WHERE holiday BETWEEN '2026-12-24' AND '2026-12-25'");
    if (rows.length) fail('halts of the HNX→HOSE move were written to market_holidays');
  } finally {
    await db.end();
  }

  const shs = await call('/market/settlement?symbol=SHS');
  if (shs.settlementStatus !== EXPECT[CASE].settlement) fail(`SHS settlement ${shs.settlementStatus}, expected ${EXPECT[CASE].settlement}`);
  console.log(`${shs.settlementStatus === EXPECT[CASE].settlement ? 'ok  ' : 'FAIL'} SHS settlement: ${shs.settlementStatus} (${shs.settlement.trade} → ${shs.settlement.sell})`);

  for (const symbol of ['FPT']) {
    const detail = await call(`/symbols/${symbol}`);
    const plan = await call(`/market/settlement?symbol=${symbol}`);
    const { message } = await call(`/chat/sessions/${session.id}/messages`, { content: `Dự báo T+2 và T+5 của ${symbol}` });
    if (message.engine && message.engine !== 'rule-based-1') fail(`chat engine ${message.engine}`);
    for (const horizon of ['t2', 't5']) {
      const target = detail.forecasts?.[horizon]?.target;
      const band = plan.bands?.[horizon];
      const label = `${symbol} ${horizon}`;
      if (!target) { fail(`${label}: no served target`); continue; }
      const want = EXPECT[CASE].target;
      for (const [key, value] of Object.entries(want)) if (target[key] !== value) fail(`${label}: target.${key} ${target[key]}, expected ${value}`);
      if (target.calendarVersion !== plan.calendarVersion) fail(`${label}: calendar version ${target.calendarVersion} vs Trade Plan ${plan.calendarVersion}`);
      if (!band || band.targetStatus !== target.status) fail(`${label}: Trade Plan band status ${band?.targetStatus}, symbol page ${target.status}`);
      if (target.status === 'confirmed' && band?.due !== target.date) fail(`${label}: Trade Plan due ${band?.due}, symbol page ${target.date}`);
      const card = cardOf(message.content, symbol, horizon);
      if (!card.includes(cardPhrase(target))) fail(`${label}: chat card lacks "${cardPhrase(target)}"`);
      console.log(`${failures.some((f) => f.includes(label)) ? 'FAIL' : 'ok  '} ${label}: ${target.status} ${target.date ?? target.firstUnknownDate ?? ''}`);
    }
  }
  if (failures.length) {
    for (const line of failures) console.error(line);
    process.exit(1);
  }
  console.log(`case ${CASE}: all channels agree`);
}

main().catch((error) => { console.error(error.message); process.exit(1); });
