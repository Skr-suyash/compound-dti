CREATE TABLE reading_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day date NOT NULL,
  intention text NOT NULL CHECK (intention IN ('learn','relax','connect')),
  budget_minutes integer NOT NULL CHECK (budget_minutes IN (3,5,7,10,15)),
  focus_topic text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','ended')),
  pool_ids text[] NOT NULL,
  plan jsonb NOT NULL,
  active_seconds integer NOT NULL DEFAULT 0 CHECK (active_seconds BETWEEN 0 AND 86400),
  last_heartbeat timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  reflection text NOT NULL DEFAULT '',
  receipt jsonb,
  UNIQUE(user_id,day)
);
CREATE TABLE session_visits (
  session_id uuid NOT NULL REFERENCES reading_sessions(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  opened_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(session_id,post_id)
);
CREATE TABLE session_ticks (
  event_id uuid PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES reading_sessions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ratings ADD COLUMN reason text CHECK (reason IN ('understood','laughed','connected','useful','misleading','repetitive','not_relevant','other'));
ALTER TABLE ratings ADD COLUMN note text NOT NULL DEFAULT '';
ALTER TABLE ratings ADD COLUMN reach_value integer CHECK (reach_value IN (-1,0,1,2));
ALTER TABLE saves ADD COLUMN saved_day date;
UPDATE saves SET saved_day=(created_at AT TIME ZONE 'Asia/Kolkata')::date;
ALTER TABLE saves ALTER COLUMN saved_day SET NOT NULL;
ALTER TABLE saves ALTER COLUMN saved_day SET DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date;
ALTER TABLE posts ADD COLUMN simulated_ratings integer NOT NULL DEFAULT 0;
CREATE TABLE later_reflections (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  value integer NOT NULL CHECK (value IN (-1,0,1)),
  note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,post_id)
);
