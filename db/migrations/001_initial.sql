CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  google_id text UNIQUE,
  handle text UNIQUE,
  name text,
  bio text NOT NULL DEFAULT '',
  tone text NOT NULL DEFAULT 'value',
  topics text[] NOT NULL DEFAULT '{}',
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  is_seed boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  activity_seen_at timestamptz NOT NULL DEFAULT 'epoch',
  demo_date date,
  CHECK (email IS NULL OR email = lower(email)),
  CHECK (handle IS NULL OR handle = lower(handle)),
  CHECK (cardinality(topics) <= 4)
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS auth_challenges (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS challenges_email ON auth_challenges(email, created_at DESC);
CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash text PRIMARY KEY,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_limits (
  key text NOT NULL,
  bucket bigint NOT NULL,
  hits integer NOT NULL DEFAULT 1,
  PRIMARY KEY(key,bucket)
);

CREATE TABLE IF NOT EXISTS posts (
  id text PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES users(id),
  topic text NOT NULL CHECK (topic IN ('coding','careers','design','science','finance')),
  type text NOT NULL CHECK (type IN ('text','link','video','image','spark','note')),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (length(body) <= 100000),
  url text,
  site text,
  media jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_minutes integer NOT NULL DEFAULT 1 CHECK (read_minutes > 0),
  status text NOT NULL DEFAULT 'screening' CHECK (status IN ('screening','screened','held','removed')),
  stage integer NOT NULL DEFAULT 0 CHECK (stage BETWEEN 0 AND 3),
  verdict text NOT NULL DEFAULT 'testing' CHECK (verdict IN ('testing','valuable','stopped','insufficient','junk')),
  ai jsonb NOT NULL,
  counts jsonb NOT NULL DEFAULT '{"wasted":0,"meh":0,"worth":0,"changed":0}',
  stage_ratings integer NOT NULL DEFAULT 0 CHECK (stage_ratings >= 0),
  stage_shown integer NOT NULL DEFAULT 0 CHECK (stage_shown >= 0),
  stage_target integer NOT NULL DEFAULT 20,
  impressions integer NOT NULL DEFAULT 0 CHECK (impressions >= 0),
  base_saves integer NOT NULL DEFAULT 0,
  base_reports integer NOT NULL DEFAULT 0,
  is_seed boolean NOT NULL DEFAULT false,
  client_key text,
  UNIQUE(author_id,client_key)
);
CREATE INDEX IF NOT EXISTS posts_discovery ON posts(topic,status,stage,created_at DESC);
CREATE INDEX IF NOT EXISTS posts_author ON posts(author_id,created_at DESC);
CREATE TABLE IF NOT EXISTS verdict_events (
  id uuid PRIMARY KEY,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  event jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_post ON verdict_events(post_id,created_at);

CREATE TABLE IF NOT EXISTS daily_feeds (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day date NOT NULL,
  completed_at timestamptz,
  UNIQUE(user_id,day)
);
CREATE TABLE IF NOT EXISTS feed_items (
  feed_id uuid NOT NULL REFERENCES daily_feeds(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  position integer NOT NULL,
  slot text NOT NULL CHECK (slot IN ('ranked','discovery','canon')),
  spark boolean NOT NULL DEFAULT false,
  PRIMARY KEY(feed_id,post_id),
  UNIQUE(feed_id,spark,position)
);
CREATE INDEX IF NOT EXISTS feed_items_post ON feed_items(post_id);
CREATE TABLE IF NOT EXISTS reads (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  day date NOT NULL,
  opened boolean NOT NULL DEFAULT true,
  seconds integer NOT NULL DEFAULT 0 CHECK (seconds BETWEEN 0 AND 86400),
  skipped boolean NOT NULL DEFAULT false,
  watched boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,post_id,day)
);
CREATE TABLE IF NOT EXISTS impressions (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  stage integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,post_id)
);
CREATE TABLE IF NOT EXISTS ratings (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  value integer NOT NULL CHECK (value IN (-1,0,1,2)),
  eligible boolean NOT NULL DEFAULT false,
  stage integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,post_id)
);
CREATE INDEX IF NOT EXISTS ratings_post ON ratings(post_id,eligible);
CREATE TABLE IF NOT EXISTS saves (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,post_id)
);
CREATE TABLE IF NOT EXISTS replies (
  id text PRIMARY KEY,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  base_helpful integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS replies_post ON replies(post_id,created_at);
CREATE TABLE IF NOT EXISTS reply_helpful (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reply_id text NOT NULL REFERENCES replies(id) ON DELETE CASCADE,
  PRIMARY KEY(user_id,reply_id)
);
CREATE TABLE IF NOT EXISTS follows (
  follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followed_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(follower_id,followed_id),
  CHECK (follower_id <> followed_id)
);
CREATE TABLE IF NOT EXISTS poll_votes (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  option_index integer NOT NULL CHECK (option_index BETWEEN 0 AND 5),
  PRIMARY KEY(user_id,post_id)
);
CREATE TABLE IF NOT EXISTS circles (
  id text PRIMARY KEY,
  name text NOT NULL,
  topic text NOT NULL,
  description text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS circle_members (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  circle_id text NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,circle_id)
);
CREATE TABLE IF NOT EXISTS reports (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT 'other',
  detail text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,post_id)
);
CREATE TABLE IF NOT EXISTS ledger_entries (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency text NOT NULL CHECK (currency IN ('merit','cred')),
  topic text,
  amount integer NOT NULL,
  reason text NOT NULL,
  post_id text REFERENCES posts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ledger_user ON ledger_entries(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS app_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  value jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id uuid PRIMARY KEY,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target text,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS media_assets (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_type text NOT NULL,
  data bytea NOT NULL CHECK (octet_length(data) <= 4194304),
  created_at timestamptz NOT NULL DEFAULT now()
);
