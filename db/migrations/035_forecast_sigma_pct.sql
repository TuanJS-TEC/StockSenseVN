-- AI_Core rangecast: percentile (0-100) of the model's sigma among the symbol's previous <=249 sessions, the number its
-- risk_level cuts at 30/70. NULL for rows pushed before this column or with too little history.
ALTER TABLE forecast_ranges ADD COLUMN sigma_pct double precision CHECK (sigma_pct BETWEEN 0 AND 100);
