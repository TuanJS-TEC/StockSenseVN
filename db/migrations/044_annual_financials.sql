-- Net profit after tax and owner's equity (VND, both with minority interests) per symbol and fiscal year, from Finhay via
-- AI_Core ai_core.fusion.stocksense_financials. ROE is computed from them (apps/api/src/market/roe.js). Upserted: the
-- source restates past years; NULL when it serves only one of the two for a year.
CREATE TABLE annual_financials (
  symbol text NOT NULL REFERENCES symbols(symbol) ON DELETE CASCADE,
  fiscal_year integer NOT NULL,
  net_profit bigint,
  equity bigint,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (symbol, fiscal_year)
);
