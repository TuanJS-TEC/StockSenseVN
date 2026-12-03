-- SBV interbank rates (% a year) and overnight volume (bn VND) per day, from Finhay via AI_Core. NULL when the source has
-- not published a tenor yet; upserted when it does.
CREATE TABLE interbank_rates (
  trade_date date PRIMARY KEY,
  on_rate numeric,
  w1_rate numeric,
  m1_rate numeric,
  on_volume numeric,
  updated_at timestamptz NOT NULL DEFAULT now()
);
