-- End-of-session market digest: one inbox alert per active user and session, plus an email to the account address
-- unless the user switched it off (digest_enabled; on by default, separate from the price-alert email channel).
ALTER TABLE notification_preferences ADD COLUMN digest_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE user_alerts DROP CONSTRAINT IF EXISTS user_alerts_alert_type_check;
ALTER TABLE user_alerts ADD CONSTRAINT user_alerts_alert_type_check
  CHECK (alert_type IN ('price_crossed_above', 'price_crossed_below',
  'plan_entry_reached', 'plan_stop_hit', 'plan_target_hit', 'plan_expired',
  'job_failed', 'market_digest'));
CREATE UNIQUE INDEX user_alerts_market_digest_idx ON user_alerts(user_id, trade_date) WHERE alert_type = 'market_digest';

ALTER TABLE admin_job_runs DROP CONSTRAINT IF EXISTS admin_job_runs_job_key_check;
ALTER TABLE admin_job_runs ADD CONSTRAINT admin_job_runs_job_key_check
  CHECK (job_key IN ('market.sync', 'news.sync', 'notifications.deliver', 'session.profile', 'chat.retention', 'market.digest'));
ALTER TABLE admin_worker_instances DROP CONSTRAINT IF EXISTS admin_worker_instances_active_job_key_check;
ALTER TABLE admin_worker_instances ADD CONSTRAINT admin_worker_instances_active_job_key_check
  CHECK (active_job_key IN ('market.sync', 'news.sync', 'notifications.deliver', 'session.profile', 'chat.retention', 'market.digest'));
