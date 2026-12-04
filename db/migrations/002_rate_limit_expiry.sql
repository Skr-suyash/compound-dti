ALTER TABLE rate_limits ADD COLUMN IF NOT EXISTS expires_at timestamptz NOT NULL DEFAULT now()+interval '1 day';
CREATE INDEX IF NOT EXISTS rate_limits_expiry ON rate_limits(expires_at);
