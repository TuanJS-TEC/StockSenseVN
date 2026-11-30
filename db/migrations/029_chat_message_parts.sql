-- Spec 2026-11-30 §2: the result of each part of an answer, stored with the assistant message.
CREATE TABLE chat_message_parts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  message_id uuid NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  position smallint NOT NULL,
  intent text NOT NULL,
  symbol varchar(12),
  horizon text CHECK (horizon IN ('t2', 't5')),
  status text NOT NULL CHECK (status IN ('served', 'missing', 'unavailable', 'clarify', 'refused', 'unanswered')),
  reason_code text,
  freshness text CHECK (freshness IN ('current', 'stale', 'unknown')),
  ref text,
  UNIQUE (message_id, position)
);
