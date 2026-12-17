import { buildBoardQuote } from '@stocksense/core/price-board';
import { esc, processNotificationOutbox } from './notification-delivery.js';

const INDEX_LABELS = { VNINDEX: 'VN-Index', VN30: 'VN30', HNXINDEX: 'HNX-Index' };
const BREADTH = [['VNINDEX', 'HOSE'], ['HNXIndex', 'HNX']]; // SSI exchange-index id, exchange

const fixed = (digits) => new Intl.NumberFormat('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const two = fixed(2);
const billions = (vnd) => `${fixed(0).format(Math.abs(vnd) / 1e9)} tỷ đồng`;
const percent = (value) => `${value > 0 ? '+' : value < 0 ? '-' : ''}${two.format(Math.abs(value))}%`;
const toNumber = (value) => (value == null ? null : Number(value));

const signed = (value) => `${value > 0 ? '+' : value < 0 ? '-' : ''}${two.format(Math.abs(value))}`;
const tone = (value) => (value > 0 ? '#0a7d32' : value < 0 ? '#c62828' : '#555555');
// Email HTML: tables with inline styles only (Gmail/Outlook drop <style>), every value escaped.
const CELL = 'padding:6px 10px;border-bottom:1px solid #e5e7eb;';
const td = (value, { right = false, color } = {}) => `<td style="${CELL}${right ? 'text-align:right;' : ''}${color ? `color:${color};` : ''}">${esc(value)}</td>`;
function table(heading, header, rows) {
  const head = header.map((label, i) => `<th style="${CELL}background:#f3f4f6;text-align:${i ? 'right' : 'left'};">${esc(label)}</th>`).join('');
  return `<h3 style="margin:20px 0 6px;font-size:15px;color:#111827;">${esc(heading)}</h3>`
    + `<table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;font-size:14px;">`
    + `<tr>${head}</tr>${rows.map((cells) => `<tr>${cells.join('')}</tr>`).join('')}</table>`;
}

// Full sentences, so the text also reads well where line breaks collapse; the same figures again as tables for the email.
// Sections without data for `date` are left out of both.
export function composeDigest({ date, indices, breadth, quotes, flows }) {
  const day = date.split('-').reverse().join('/');
  const vnindex = indices.find((index) => index.code === 'VNINDEX');
  const title = `Tổng kết phiên ${day}: VN-Index ${two.format(vnindex.close)} (${percent(vnindex.change)})`;
  const label = (code) => INDEX_LABELS[code] ?? code;
  const lines = indices.map(({ code, close, points, change }) => `${label(code)}: ${two.format(close)} điểm, ${
    points > 0 ? `tăng ${two.format(points)}` : points < 0 ? `giảm ${two.format(-points)}` : 'đứng giá'} (${percent(change)}).`);
  const sections = [table('Chỉ số', ['Chỉ số', 'Điểm', '+/- điểm', '%'], indices.map(({ code, close, points, change }) => [
    td(label(code)), td(two.format(close), { right: true }), td(signed(points), { right: true, color: tone(points) }),
    td(percent(change), { right: true, color: tone(change) })]))];
  if (vnindex.turnover) {
    const versus = vnindex.previousTurnover ? (vnindex.turnover / vnindex.previousTurnover - 1) * 100 : null;
    lines.push(`Giá trị khớp lệnh HOSE: ${billions(vnindex.turnover)}${versus == null ? '' : `, ${percent(versus)} so với phiên trước`}.`);
    sections.push(table('Thanh khoản HOSE', ['Giá trị khớp lệnh', 'So với phiên trước'], [[td(billions(vnindex.turnover)),
      versus == null ? td('—', { right: true }) : td(percent(versus), { right: true, color: tone(versus) })]]));
  }
  for (const item of breadth) {
    lines.push(`Sàn ${item.exchange}: ${item.advances} mã tăng (${item.ceilings} trần), ${item.nochanges} mã đứng giá, ${item.declines} mã giảm (${item.floors} sàn).`);
  }
  if (breadth.length) {
    sections.push(table('Độ rộng thị trường', ['Sàn', 'Tăng (trần)', 'Đứng giá', 'Giảm (sàn)'], breadth.map((item) => [td(item.exchange),
      td(`${item.advances} (${item.ceilings})`, { right: true, color: tone(1) }), td(item.nochanges, { right: true }),
      td(`${item.declines} (${item.floors})`, { right: true, color: tone(-1) })])));
  }
  const list = (items) => items.map((item) => `${item.symbol} ${percent(item.change)}`).join(', ');
  const movers = (items) => items.map((item) => [td(item.symbol), td(percent(item.change), { right: true, color: tone(item.change) })]);
  const sorted = [...quotes].sort((a, b) => b.change - a.change);
  const up = sorted.filter((item) => item.change > 0).slice(0, 3);
  const down = sorted.filter((item) => item.change < 0).slice(-3).reverse();
  if (up.length) {
    lines.push(`Tăng mạnh nhất trong ${quotes.length} mã StockSense theo dõi: ${list(up)}.`);
    sections.push(table(`Tăng mạnh nhất (trong ${quotes.length} mã StockSense theo dõi)`, ['Mã', '%'], movers(up)));
  }
  if (down.length) {
    lines.push(`Giảm mạnh nhất trong ${quotes.length} mã StockSense theo dõi: ${list(down)}.`);
    sections.push(table(`Giảm mạnh nhất (trong ${quotes.length} mã StockSense theo dõi)`, ['Mã', '%'], movers(down)));
  }
  if (flows.length) {
    const net = flows.reduce((sum, item) => sum + item.net, 0);
    const ranked = [...flows].sort((a, b) => b.net - a.net);
    const side = (value) => (value < 0 ? 'bán ròng' : 'mua ròng');
    const Side = (value) => (value < 0 ? 'Bán ròng' : 'Mua ròng');
    const extremes = [ranked[0].net > 0 && ranked[0], ranked.at(-1).net < 0 && ranked.at(-1)].filter(Boolean);
    lines.push(`Khối ngoại trên ${flows.length} mã có số liệu: ${side(net)} ${billions(net)}${extremes.length
      ? `; ${extremes.map((item) => `${side(item.net)} nhiều nhất ${item.symbol} (${billions(item.net)})`).join(', ')}` : ''}.`);
    sections.push(table(`Khối ngoại (trên ${flows.length} mã có số liệu)`, ['', 'Mã', 'Giá trị'], [
      [td(`Tổng: ${Side(net)}`), td('—', { right: true }), td(billions(net), { right: true, color: tone(net) })],
      ...extremes.map((item) => [td(`${Side(item.net)} nhiều nhất`), td(item.symbol, { right: true }),
        td(billions(item.net), { right: true, color: tone(item.net) })])]));
  }
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;color:#111827;">`
    + `<h2 style="margin:0 0 4px;font-size:18px;">${esc(title)}</h2>${sections.join('')}</div>`;
  return { date, title, message: lines.join('\n'), html };
}

export async function latestSession(pool) {
  const { rows } = await pool.query("SELECT max(trade_date)::text AS date FROM market_index_daily WHERE code='VNINDEX'");
  return rows[0].date;
}

export async function loadDigest({ pool, provider, date, logger = console }) {
  const [indexRows, barRows, flowRows, breadth] = await Promise.all([
    pool.query(`SELECT i.code, i.close, i.change_points, i.change_percent, i.turnover, previous.turnover AS previous_turnover
      FROM market_index_daily i LEFT JOIN LATERAL (
        SELECT turnover FROM market_index_daily WHERE code=i.code AND trade_date < i.trade_date ORDER BY trade_date DESC LIMIT 1
      ) previous ON true
      WHERE i.trade_date=$1 ORDER BY array_position(ARRAY['VNINDEX','VN30','HNXINDEX'], i.code::text)`, [date]),
    pool.query(`SELECT s.symbol, s.exchange, bars.items FROM symbols s JOIN LATERAL (
        SELECT json_agg(bar ORDER BY bar.date DESC) AS items FROM (
          SELECT trade_date::text AS date, close, volume, turnover, adj_close AS "adjClose" FROM daily_prices
          WHERE symbol=s.symbol AND source='ssi' AND trade_date <= $1 ORDER BY trade_date DESC LIMIT 2) bar
      ) bars ON true WHERE s.is_enabled AND bars.items->0->>'date' = $1::text`, [date]),
    pool.query("SELECT symbol, net_value FROM investor_netflows WHERE trade_date=$1 AND investor='foreign'", [date]),
    Promise.all(BREADTH.map(async ([id, exchange]) => {
      try { return { ...await provider.fetchBreadth(id), exchange }; }
      catch (error) { logger.warn(`[StockSense digest] ${exchange} breadth left out: ${error.message}`); return null; }
    })),
  ]);
  if (!indexRows.rows.some((row) => row.code === 'VNINDEX')) throw new Error(`No VN-Index close for ${date} yet.`);
  return composeDigest({
    date,
    indices: indexRows.rows.map((row) => ({ code: row.code, close: Number(row.close), points: Number(row.change_points), change: Number(row.change_percent),
      turnover: toNumber(row.turnover), previousTurnover: toNumber(row.previous_turnover) })),
    breadth: breadth.filter((item) => item?.date === date), // SSI only serves the newest session
    quotes: barRows.rows.map((row) => ({ symbol: row.symbol, change: buildBoardQuote(row.exchange, row.items[0], row.items[1]).changePercent }))
      .filter((item) => item.change != null),
    flows: flowRows.rows.map((row) => ({ symbol: row.symbol, net: Number(row.net_value) })),
  });
}

// Safe to re-run: the unique indexes keep one alert and one email per user and session.
export async function queueDigest(pool, { date, title, message, html }) {
  const { rowCount } = await pool.query(`INSERT INTO user_alerts(user_id, trade_date, alert_type, title, message, payload)
    SELECT id, $1, 'market_digest', $2, $3, $4::jsonb FROM users WHERE is_active
    ON CONFLICT (user_id, trade_date) WHERE alert_type='market_digest' DO NOTHING`, [date, title, message, JSON.stringify({ html })]);
  await pool.query(`INSERT INTO notification_outbox(user_id, alert_id, channel)
    SELECT a.user_id, a.id, 'email' FROM user_alerts a JOIN users u ON u.id=a.user_id
    LEFT JOIN notification_preferences p ON p.user_id=a.user_id
    WHERE a.alert_type='market_digest' AND a.trade_date=$1 AND u.is_active AND u.email_verified_at IS NOT NULL
      AND COALESCE(p.digest_enabled, true)
    ON CONFLICT (alert_id, channel) DO NOTHING`, [date]);
  return rowCount;
}

// shortcut: one SMTP account sends this and the login codes; move the digest to a mail service before its daily limit (Gmail: ~500).
export async function runMarketDigest({ pool, provider, date, deliver = processNotificationOutbox, logger = console }) {
  const digest = await loadDigest({ pool, provider, date, logger });
  const total = { date, alerts: await queueDigest(pool, digest), sent: 0, skipped: 0, retrying: 0, failed: 0, blocked: false };
  for (;;) {
    const batch = await deliver({ pool, logger });
    if (batch.waiting_for_provider || batch.skipped_locked) total.blocked = true;
    for (const key of ['sent', 'skipped', 'retrying', 'failed']) total[key] += batch[key];
    if (!batch.claimed) return total;
  }
}
