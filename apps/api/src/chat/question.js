// Which symbols and horizons a chat question names.

// Capitalised 3-letter words that are not tickers.
export const ACRONYMS = new Set(['RSI', 'EMA', 'SMA', 'ROE', 'ROA', 'EPS', 'NAV', 'ROI', 'ETF', 'IPO', 'ESG', 'CEO', 'GDP', 'CPI', 'FDI', 'VND', 'USD', 'HNX', 'API', 'PDF', 'CSV', 'ATM', 'TMCP']);

// Unicode-aware edges: with \b, a Vietnamese letter ends a "word", so "nghĩa" would yield the ticker NGH.
const TICKER = /(?<![\p{L}\p{N}])[A-Z0-9]{3}(?![\p{L}\p{N}])/gu;
const CAPITALS = /(?<![\p{L}\p{N}])[A-Z]{3}(?![\p{L}\p{N}])/gu;
const AFTER_MA = /(?<![\p{L}\p{N}])m[ãa]\s+([A-Za-z0-9]{3,5})(?![\p{L}\p{N}])/giu;

// Named symbols win over the page symbol. A named symbol that is not tracked is reported, never replaced by the page one.
// ponytail: a made-up ticker typed in lower case without "mã" is not recognised; the answer then names the page symbol.
export function resolveSymbols({ text, contextSymbol, known }) {
  const nfc = String(text ?? '').normalize('NFC');
  const symbols = [...new Set((nfc.toUpperCase().match(TICKER) ?? []).filter((token) => known.has(token)))];
  const candidates = [...[...nfc.matchAll(AFTER_MA)].map((match) => match[1].toUpperCase()), ...(nfc.match(CAPITALS) ?? [])];
  const unknown = [...new Set(candidates.filter((token) => !known.has(token) && !ACRONYMS.has(token)))];
  if (symbols.length || unknown.length || !contextSymbol) return { symbols, unknown, fromContext: false };
  return known.has(contextSymbol) ? { symbols: [contextSymbol], unknown: [], fromContext: true }
    : { symbols: [], unknown: [contextSymbol], fromContext: true };
}

const OTHER_PERIODS = [[/\btuan (sau|toi)\b/, 'tuần sau'], [/\bthang (sau|toi)\b/, 'tháng sau'], [/\bngay mai\b/, 'ngày mai']];

// `norm` is normalize(question). Only T+2 and T+5 exist; anything else asked is reported, never swapped for them.
export function parseHorizons(norm) {
  const asked = [...norm.matchAll(/\bt\s*\+\s*(\d+)|\bt([25])\b/g)].map((match) => Number(match[1] ?? match[2]));
  const unsupported = [...new Set([...asked.filter((n) => n !== 2 && n !== 5).map((n) => `T+${n}`),
    ...OTHER_PERIODS.filter(([pattern]) => pattern.test(norm)).map(([, label]) => label)])];
  const horizons = [2, 5].filter((n) => asked.includes(n)).map((n) => `t${n}`);
  return { horizons: horizons.length || unsupported.length ? horizons : ['t2', 't5'], unsupported };
}
