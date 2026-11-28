-- NV1 / NV2 (new_usecase.md M15, M16): session pulse profile and the forecast band saved with a trade plan.

-- UC-33: per-symbol profile used during the session after trade_date (σ and β over 250 sessions, 20-session liquidity,
-- average cumulative volume at each 15-minute mark from DNSE 1-minute candles). Rebuilt by the worker job session.profile.
CREATE TABLE symbol_session_profile (
  symbol varchar(12) NOT NULL REFERENCES symbols(symbol) ON DELETE CASCADE,
  trade_date date NOT NULL,
  sessions integer NOT NULL CHECK (sessions >= 0),
  sigma250_pct numeric(10, 4) CHECK (sigma250_pct > 0),
  beta250 numeric(10, 4),
  beta_sessions integer NOT NULL DEFAULT 0 CHECK (beta_sessions >= 0),
  adv20_value numeric(22, 2) CHECK (adv20_value >= 0),
  vol20 numeric(20, 2) CHECK (vol20 >= 0),
  vol_buckets jsonb NOT NULL DEFAULT '{}'::jsonb,
  minute_sessions integer NOT NULL DEFAULT 0 CHECK (minute_sessions >= 0),
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (symbol, trade_date)
);
CREATE INDEX symbol_session_profile_latest_idx ON symbol_session_profile(symbol, trade_date DESC);

-- UC-35, BR-M16-06: the band a plan was checked against. Rows are never rewritten; "cập nhật theo dải mới" adds a row.
-- trade_plans.snapshot stays immutable and unchanged.
CREATE TABLE trade_plan_band_snapshots (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  plan_id uuid NOT NULL REFERENCES trade_plans(id) ON DELETE CASCADE,
  batch_id bigint REFERENCES market_batches(id) ON DELETE SET NULL,
  model_version text NOT NULL,
  data_date date NOT NULL,
  stale boolean NOT NULL DEFAULT false,
  band jsonb NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, batch_id)
);
CREATE INDEX trade_plan_band_snapshots_plan_idx ON trade_plan_band_snapshots(plan_id, captured_at);

-- Only ON DELETE SET NULL of a removed batch may touch a row.
CREATE OR REPLACE FUNCTION prevent_band_snapshot_update() RETURNS trigger AS $$
BEGIN
  IF NEW.batch_id IS NULL AND (NEW.plan_id, NEW.model_version, NEW.data_date, NEW.stale, NEW.band, NEW.captured_at)
      IS NOT DISTINCT FROM (OLD.plan_id, OLD.model_version, OLD.data_date, OLD.stale, OLD.band, OLD.captured_at) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'trade_plan_band_snapshots rows are immutable';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trade_plan_band_snapshots_immutable BEFORE UPDATE ON trade_plan_band_snapshots
  FOR EACH ROW EXECUTE FUNCTION prevent_band_snapshot_update();

-- The worker job that builds symbol_session_profile joins the admin job queue.
ALTER TABLE admin_job_runs DROP CONSTRAINT IF EXISTS admin_job_runs_job_key_check;
ALTER TABLE admin_job_runs ADD CONSTRAINT admin_job_runs_job_key_check
  CHECK (job_key IN ('market.sync', 'news.sync', 'notifications.deliver', 'session.profile'));
ALTER TABLE admin_worker_instances DROP CONSTRAINT IF EXISTS admin_worker_instances_active_job_key_check;
ALTER TABLE admin_worker_instances ADD CONSTRAINT admin_worker_instances_active_job_key_check
  CHECK (active_job_key IN ('market.sync', 'news.sync', 'notifications.deliver', 'session.profile'));
