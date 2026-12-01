-- Spec 2026-11-30 §10.2: the staff chat log shows metadata only; request id and latency are stored on the answer.
ALTER TABLE chat_messages
  ADD COLUMN request_id text,
  ADD COLUMN latency_ms integer CHECK (latency_ms >= 0);
