// Annual ROE of one symbol (annual_financials, migration 044; Finhay via AI_Core), pure, no DB: net profit after tax over
// the average of opening and closing equity, as the knowledge entry `roe` defines it.
const YEARS = 3;

// rows: { fiscal_year, net_profit, equity } of one symbol → [{ year, pct }], newest first, or null when no year can be computed.
export function annualRoe(rows) {
  const byYear = new Map(rows.map((row) => [row.fiscal_year, row]));
  const out = [...byYear.values()].sort((a, b) => b.fiscal_year - a.fiscal_year).flatMap((row) => {
    const [opening, closing] = [Number(byYear.get(row.fiscal_year - 1)?.equity), Number(row.equity)];
    if (row.net_profit == null || !(opening > 0) || !(closing > 0)) return [];
    return [{ year: row.fiscal_year, pct: Math.round((Number(row.net_profit) / ((opening + closing) / 2)) * 1000) / 10 }];
  });
  return out.length ? out.slice(0, YEARS) : null;
}
