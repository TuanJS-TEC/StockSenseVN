-- Latest EPS, P/E and P/B of each symbol as Finhay computes them (trailing 4 quarters to fiscal_period, shares listed on
-- trade_date), via AI_Core ai_core.fusion.stocksense_financials. One row per symbol, replaced daily. pe is NULL when EPS is
-- not positive. shares_pending: the price was already adjusted for new shares the share count does not have yet, so all
-- three would mislead; the chat withholds them.
CREATE TABLE symbol_valuations (
  symbol text PRIMARY KEY REFERENCES symbols(symbol) ON DELETE CASCADE,
  trade_date date NOT NULL,
  close numeric NOT NULL,
  eps numeric NOT NULL,
  pe numeric,
  pb numeric,
  fiscal_period text NOT NULL CHECK (fiscal_period ~ '^Q[1-4] \d{4}$'),
  shares_pending boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
