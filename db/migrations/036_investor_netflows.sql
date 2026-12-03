-- Foreign and proprietary traded value per symbol and session (VND), from Finhay via AI_Core ai_core.fusion.stocksense_flows.
-- Upserted: the source revises recent sessions.
CREATE TABLE investor_netflows (
  symbol text NOT NULL REFERENCES symbols(symbol) ON DELETE CASCADE,
  trade_date date NOT NULL,
  investor text NOT NULL CHECK (investor IN ('foreign', 'proprietary')),
  buy_value bigint NOT NULL,
  sell_value bigint NOT NULL,
  net_value bigint NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (symbol, trade_date, investor)
);
CREATE INDEX investor_netflows_date ON investor_netflows (trade_date);
