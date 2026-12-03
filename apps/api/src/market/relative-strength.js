// Relative strength against the VN30 index (pure, no DB): a symbol's 5- and 20-session return minus VN30's over the same
// two dates, in percentage points, and its rank 1-99 among the symbols given.

const HORIZONS = [5, 20];
const round2 = (value) => Math.round(value * 100) / 100;

// 1 = weakest, 99 = strongest; ties share a rank; fewer than two values cannot be ranked.
export function percentileRank(value, values) {
  if (values.length < 2) return null;
  return 1 + Math.round(98 * values.filter((x) => x < value).length / (values.length - 1));
}

// bars: { symbol, n, trade_date, close, adj_close } with n the newest-first bar index (1, 6, 21); vn30: { trade_date, close }.
export function relativeStrength(bars, vn30) {
  const index = new Map(vn30.filter((row) => row.trade_date).map((row) => [row.trade_date, Number(row.close)]));
  const newestIndexDate = [...index.keys()].sort().at(-1);
  const bySymbol = new Map();
  for (const row of bars) {
    if (!row.symbol || !row.trade_date || row.n == null) continue;
    if (!bySymbol.has(row.symbol)) bySymbol.set(row.symbol, {});
    bySymbol.get(row.symbol)[Number(row.n)] = row;
  }

  const out = new Map();
  for (const [symbol, rows] of bySymbol) {
    const end = rows[1];
    if (!end) continue;
    const entry = { asOf: end.trade_date, excess5: null, excess20: null, rs5: null, rs20: null };
    // A symbol whose newest bar is older than the index's would be measured over another window: leave it out.
    if (newestIndexDate && end.trade_date >= newestIndexDate) {
      for (const h of HORIZONS) {
        const start = rows[h + 1];
        const benchEnd = index.get(end.trade_date);
        const benchStart = start && index.get(start.trade_date);
        if (!start || !benchEnd || !benchStart) continue;
        // Adjusted closes only when both ends have them: mixing adjusted and traded prices fakes a move.
        const adjusted = end.adj_close != null && start.adj_close != null;
        const [to, from] = adjusted ? [end.adj_close, start.adj_close] : [end.close, start.close];
        if (!Number(from)) continue;
        entry[`excess${h}`] = round2((Number(to) / Number(from) - benchEnd / benchStart) * 100);
      }
    }
    out.set(symbol, entry);
  }

  for (const h of HORIZONS) {
    const values = [...out.values()].map((entry) => entry[`excess${h}`]).filter((value) => value != null);
    for (const entry of out.values()) {
      if (entry[`excess${h}`] != null) entry[`rs${h}`] = percentileRank(entry[`excess${h}`], values);
    }
  }
  return out;
}
