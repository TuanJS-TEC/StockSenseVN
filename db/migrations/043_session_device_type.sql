-- One computer + one phone per account (owner decision 2026-12-12, replaces "any 2 sessions"). revoked_reason lets the
-- signed-out browser say why. Sessions opened before this migration count as desktop until they expire (24 h).
ALTER TABLE auth_sessions
  ADD COLUMN device_type text NOT NULL DEFAULT 'desktop' CHECK (device_type IN ('desktop', 'phone')),
  ADD COLUMN revoked_reason text CHECK (revoked_reason IN ('new_login'));
