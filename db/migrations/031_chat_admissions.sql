-- Spec 2026-11-30 §7, §10.1: one row per accepted chat question. Counts the quota (30 a Vietnam day, 10 in a sliding
-- 60 seconds) and makes a resent clientMessageId idempotent. Not tied to chat_messages, so deleting a chat keeps the count.
CREATE TABLE chat_admissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id uuid REFERENCES chat_sessions(id) ON DELETE SET NULL,
  client_message_id uuid,
  payload_hash text,
  status text NOT NULL CHECK (status IN ('running', 'done', 'refunded')),
  message_id uuid REFERENCES chat_messages(id) ON DELETE SET NULL,
  accepted_at timestamptz NOT NULL
);
CREATE INDEX chat_admissions_user_accepted_idx ON chat_admissions(user_id, accepted_at);
CREATE UNIQUE INDEX chat_admissions_client_id_key ON chat_admissions(user_id, session_id, client_message_id);
