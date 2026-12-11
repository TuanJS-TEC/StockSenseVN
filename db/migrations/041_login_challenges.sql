-- Login OTP (owner request 2026-12-11): a correct password opens a challenge; the 6-digit code mailed to the account
-- email turns it into a session. Only the code's sha256 is stored; a challenge dies after 10 minutes or 5 wrong codes.
CREATE TABLE login_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash bytea NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_challenges_expires_idx ON login_challenges(expires_at);
