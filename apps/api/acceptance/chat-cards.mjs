// Staging acceptance: every forecast card in chat must match the record the website serves.
// Two independent sources per card: GET /symbols/:symbol (what the symbol page reads) and the stored row named by the
// card's citation. Numbers are formatted here on purpose, not with the chat's own code.
// Use: BASE=http://127.0.0.1:3200 CHAT_EMAIL=… CHAT_PASSWORD=… CASE=A|B|C node --env-file=.env apps/api/acceptance/chat-cards.mjs
//   A: data as served live   B: T+5 is older than T+2 and tagged stale   C: T+5 is missing
import { pathToFileURL } from 'node:url';

const N = { t2: 2, t5: 5 };
const pct = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v * 100).toFixed(1).replace('.', ',')}%`;
const money = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const date = (iso) => { const [y, m, d] = iso.split('-'); return `${Number(d)}/${Number(m)}/${y}`; };
const width = (range) => Math.round((range.highPct - range.lowPct) * 1000) / 10;

// Errors of the card of (symbol, horizon) in a reply, against the served forecast and the stored row.
export function checkCard({ symbol, horizon, reply, forecast, row }) {
  const errors = [];
  const head = `${symbol} T+${N[horizon]}`;
  const block = reply.content.split('\n\n').find((part) => part.startsWith(`${head}:`));
  const citation = reply.citations.find((item) => item.ref?.endsWith(`/${symbol}/${horizon}`));
  if (!block) return [`${head}: no card in the answer`];
  if (!forecast?.riskLevel) {
    if (block !== `${head}: chưa có dự báo.`) errors.push(`${head}: should say there is no forecast`);
    if (citation) errors.push(`${head}: cites a forecast that is not served`);
    return errors;
  }
  const { lowPct, highPct } = forecast.range;
  const expected = [`${pct(lowPct)} đến ${pct(highPct)}`, `Ngày dữ liệu ${date(forecast.dataDate)}`, `mô hình ${forecast.modelVersion}`,
    `forecast:${forecast.batchId}/${symbol}/${horizon}`,
    ...(forecast.baseClose == null ? [] : [`giá đóng cửa ${money(forecast.baseClose)} đ`,
      `${money(forecast.baseClose * (1 + lowPct))} – ${money(forecast.baseClose * (1 + highPct))} đ`])];
  for (const part of expected) if (!block.includes(part)) errors.push(`${head}: card lacks "${part}"`);
  if (block.includes('dự báo cũ') !== Boolean(forecast.stale)) errors.push(`${head}: stale tag differs from the served forecast`);
  if (citation?.ref !== `forecast:${forecast.batchId}/${symbol}/${horizon}`) errors.push(`${head}: citation ref ${citation?.ref}`);
  if (citation?.date !== forecast.dataDate) errors.push(`${head}: citation date ${citation?.date}`);
  if (!row) errors.push(`${head}: no stored row for the cited batch`);
  else if (row.data_date !== forecast.dataDate || row.model_version !== forecast.modelVersion
    || Math.abs(row.low_pct - lowPct) > 1e-6 || Math.abs(row.high_pct - highPct) > 1e-6) errors.push(`${head}: stored row differs from the served forecast`);
  return errors;
}

export function checkComparison({ horizon, reply, a, b }) {
  const [fa, fb] = [a.forecast, b.forecast];
  const comparable = Boolean(fa?.riskLevel && fb?.riskLevel && !fa.stale && !fb.stale && fa.dataDate === fb.dataDate && fa.modelVersion === fb.modelVersion);
  if (!comparable) {
    return reply.content.includes(`Không so được T+${N[horizon]}`) && !reply.content.includes('rộng hơn') ? [] : ['comparison: should refuse to compare'];
  }
  if (width(fa.range) === width(fb.range)) return reply.content.includes('rộng bằng nhau') ? [] : ['comparison: widths are equal'];
  const [wide, narrow] = width(fa.range) > width(fb.range) ? [a, b] : [b, a];
  return reply.content.includes(`dải của ${wide.symbol} rộng hơn dải của ${narrow.symbol}`) ? [] : [`comparison: ${wide.symbol} has the wider band`];
}

// Fails when the staging data does not actually show the case asked for, so B and C cannot pass untested.
export function checkCase(name, { t2, t5 }) {
  if (name === 'A') return t2?.riskLevel && t5?.riskLevel ? [] : ['case A: FPT needs both horizons'];
  if (name === 'B') return t2?.riskLevel && t5?.riskLevel && t5.stale && t5.dataDate < t2.dataDate ? [] : ['case B: T+5 must be older than T+2 and stale'];
  if (name === 'C') return t2?.riskLevel && !t5?.riskLevel ? [] : ['case C: T+5 must be missing'];
  return [`unknown case ${name}`];
}

async function main() {
  const { BASE = 'http://127.0.0.1:3200', CHAT_EMAIL, CHAT_PASSWORD, DATABASE_URL, CASE = 'A' } = process.env;
  if (!CHAT_EMAIL || !CHAT_PASSWORD || !DATABASE_URL) throw new Error('CHAT_EMAIL, CHAT_PASSWORD and DATABASE_URL are required');
  if (!new URL(DATABASE_URL).pathname.endsWith('_staging')) throw new Error('refusing: DATABASE_URL is not a _staging database');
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
  const { session } = await call('/chat/sessions', { title: `acceptance ${CASE}` });
  const ask = async (content) => (await call(`/chat/sessions/${session.id}/messages`, { content })).message;

  const { default: pg } = await import('pg');
  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();
  const failures = [];
  try {
    const reply = await ask('Dự báo T+2 và T+5 của FPT');
    const served = (await call('/symbols/FPT')).forecasts ?? {};
    failures.push(...checkCase(CASE, served));
    for (const horizon of ['t2', 't5']) {
      const forecast = served[horizon];
      const cited = reply.citations.find((item) => item.ref?.endsWith(`/FPT/${horizon}`))?.ref.match(/^forecast:(\d+)\//)?.[1];
      const row = cited ? (await db.query(`SELECT to_char(b.data_date, 'YYYY-MM-DD') AS data_date, b.model_version, r.low_pct::float8 AS low_pct, r.high_pct::float8 AS high_pct
        FROM forecast_ranges r JOIN market_batches b ON b.id = r.batch_id WHERE b.id = $1 AND r.symbol = 'FPT' AND r.horizon = $2`, [cited, horizon])).rows[0] : null;
      const errors = checkCard({ symbol: 'FPT', horizon, reply, forecast, row });
      failures.push(...errors);
      console.log(`${errors.length ? 'FAIL' : 'ok  '} FPT ${horizon}: ${forecast?.riskLevel ? `${forecast.dataDate} batch ${forecast.batchId}${forecast.stale ? ' stale' : ''}` : 'no forecast'}`);
    }
    const compared = await ask('So sánh FPT và HPG ở T+5');
    const hpg = (await call('/symbols/HPG')).forecasts ?? {};
    const errors = checkComparison({ horizon: 't5', reply: compared, a: { symbol: 'FPT', forecast: served.t5 }, b: { symbol: 'HPG', forecast: hpg.t5 } });
    failures.push(...errors);
    console.log(`${errors.length ? 'FAIL' : 'ok  '} FPT vs HPG T+5`);
  } finally {
    await db.end();
  }
  for (const failure of failures) console.error(failure);
  console.log(failures.length ? `case ${CASE}: ${failures.length} failure(s)` : `case ${CASE}: passed`);
  process.exitCode = failures.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
