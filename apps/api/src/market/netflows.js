// Foreign and proprietary net flows of one symbol (investor_netflows, migration 036; Finhay via AI_Core), pure, no DB.
// Windows count the symbol's own sessions (daily_prices dates up to asOf), so a session the source has no row for counts
// as zero in the sums and ends a streak: a gap never stretches one.

const round1 = (value) => Math.round(value * 10) / 10;
const INVESTORS = ['foreign', 'proprietary'];

function investorSignals(rows, sessions) {
  if (!rows.length || !sessions.length || rows[0].trade_date !== sessions[0]) return null;
  const byDate = new Map(rows.map((row) => [row.trade_date, row]));
  const sum = (n, field) => (sessions.length < n ? null
    : sessions.slice(0, n).reduce((total, day) => total + Number(byDate.get(day)?.[field] ?? 0), 0));
  const net20 = sum(20, 'net_value');
  const gross20 = sessions.length < 20 ? 0 : sum(20, 'buy_value') + sum(20, 'sell_value');
  const sign = Math.sign(Number(rows[0].net_value));
  let length = 0;
  while (sign && length < sessions.length && Math.sign(Number(byDate.get(sessions[length])?.net_value ?? 0)) === sign) length += 1;
  return { asOf: sessions[0], net5: sum(5, 'net_value'), net20, ratio20: net20 != null && gross20 > 0 ? round1((net20 / gross20) * 100) : null,
    streak: sign ? { side: sign > 0 ? 'buy' : 'sell', sessions: length } : null };
}

// rows: { trade_date, investor, buy_value, sell_value, net_value } of one symbol; closes: { trade_date, close } of the same
// symbol, newest first; asOf: { foreign, proprietary }, each investor's newest trade_date in investor_netflows (Finhay
// publishes proprietary flows a day after foreign ones). An investor without a row on its own date is stale.
export function flowSignals(rows, closes, asOf) {
  const newest = Object.values(asOf ?? {}).filter(Boolean).sort().at(-1);
  if (!newest || !rows.length) return null;
  const dates = closes.map((row) => row.trade_date).sort().reverse();
  // An investor's own date is a session even when the symbol's close for it is not stored yet (the price catch-up can land
  // after the Finhay push): count it, so today's flows are not dropped for that hour.
  const sessionsTo = (day) => (day ? [...new Set([day, ...dates.filter((d) => d <= day)])] : []);
  const out = { asOf: newest, divergence: null, priceChange20: null };
  for (const investor of INVESTORS) {
    out[investor] = investorSignals(rows.filter((row) => row.investor === investor).sort((a, b) => (a.trade_date < b.trade_date ? 1 : -1)),
      sessionsTo(asOf[investor]));
  }
  // The price move is measured over the foreign window, the one the divergence compares it with.
  // shortcut: traded closes; a dividend inside the 20 sessions can fake a drop. Use adj_close on both ends if that shows up.
  const sessions = sessionsTo(asOf.foreign ?? newest);
  const close = new Map(closes.map((row) => [row.trade_date, Number(row.close)]));
  const [end, start] = [close.get(sessions[0]), close.get(sessions[20])];
  if (end && start) {
    out.priceChange20 = round1((end / start - 1) * 100);
    const ratio = out.foreign?.ratio20;
    if (ratio != null && Math.abs(out.priceChange20) >= 2 && Math.abs(ratio) >= 5 && Math.sign(ratio) !== Math.sign(out.priceChange20)) {
      out.divergence = out.priceChange20 > 0 ? 'price_up_foreign_net_sell' : 'price_down_foreign_net_buy';
    }
  }
  return out;
}
