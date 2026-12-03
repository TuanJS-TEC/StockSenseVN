-- AI_Core R16 price levels: the closes at probability 20/50/80% ("at or below"), as returns on the close of the batch's
-- session, like low_pct/high_pct. NULL for rows pushed without levels (before this column, or without levels.json).
ALTER TABLE forecast_ranges ADD COLUMN level_pcts double precision[]
  CHECK (level_pcts IS NULL OR cardinality(level_pcts) = 3);
