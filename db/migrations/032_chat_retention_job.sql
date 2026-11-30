-- Spec 2026-11-30 §10.5: the daily chat.retention job joins the admin job queue.
ALTER TABLE admin_job_runs DROP CONSTRAINT IF EXISTS admin_job_runs_job_key_check;
ALTER TABLE admin_job_runs ADD CONSTRAINT admin_job_runs_job_key_check
  CHECK (job_key IN ('market.sync', 'news.sync', 'notifications.deliver', 'session.profile', 'chat.retention'));
ALTER TABLE admin_worker_instances DROP CONSTRAINT IF EXISTS admin_worker_instances_active_job_key_check;
ALTER TABLE admin_worker_instances ADD CONSTRAINT admin_worker_instances_active_job_key_check
  CHECK (active_job_key IN ('market.sync', 'news.sync', 'notifications.deliver', 'session.profile', 'chat.retention'));
