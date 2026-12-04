-- Chat content is no longer stored on the server (2026-12-04 product requirement): an answer keeps one metadata row
-- (engine, intent, status, latency, parts) with content NULL, and no row is written for the question. Rows written
-- before this migration keep their content until a deletion plan is approved; this migration deletes nothing.
ALTER TABLE chat_messages ALTER COLUMN content DROP NOT NULL;
