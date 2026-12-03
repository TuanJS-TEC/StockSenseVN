// Foreign and proprietary net flows of one symbol (investor_netflows, migration 036; Finhay via AI_Core), pure, no DB.
// Windows count the symbol's own sessions (daily_prices dates up to asOf), so a session the source has no row for counts
// as zero in the sums and ends a streak: a gap never stretches one.

const round1 = (value) => Math.round(value * 10) / 10;
const INVESTORS = ['foreign', 'proprietary'];

function investorSignals(rows, sessions) {
  if (!rows.length || rows[0].trade_date !== sessions[0]) return null;
  const byDate = new Map(rows.map((row) => [row.trade_date, row]));
  const sum = (n, field) => (sessions.length < n ? null
    : sessions.slice(0, n).reduce((total, day) => total + Number(byDate.get(day)?.[field] ?? 0), 0));
  const net20 = sum(20, 'net_value');
  const gross20 = sessions.length < 20 ? 0 : sum(20, 'buy_value') + sum(20, 'sell_value');
  const sign = Math.sign(Number(rows[0].net_value));
  let length = 0;
  while (sign && length < sessions.length && Math.sign(Number(byDate.get(sessions[length])?.net_value ?? 0)) === sign) length += 1;
  return { net5: sum(5, 'net_value'), net20, ratio20: net20 != null && gross20 > 0 ? round1((net20 / gross20) * 100) : null,
    streak: sign ? { side: sign > 0 ? 'buy' : 'sell', sessions: length } : null };
}

// rows: { trade_date, investor, buy_value, sell_value, net_value } of one symbol; closes: { trade_date, close } of the same
// symbol, newest first; asOf: the newest trade_date in investor_netflows (an investor without a row that day is stale).
export function flowSignals(rows, closes, asOf) {
  if (!asOf || !rows.length) return null;
  const sessions = closes.map((row) => row.trade_date).filter((day) => day <= asOf).sort().reverse();
  if (sessions[0] !== asOf) return null;
  const out = { asOf, divergence: null, priceChange20: null };
  for (const investor of INVESTORS) {
    out[investor] = investorSignals(rows.filter((row) => row.investor === investor).sort((a, b) => (a.trade_date < b.trade_date ? 1 : -1)), sessions);
  }
  // shortcut: traded closes; a dividend inside the 20 sessions can fake a drop. Use adj_close on both ends if that shows up.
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
