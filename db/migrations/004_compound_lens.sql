CREATE TABLE IF NOT EXISTS lens_jobs (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text REFERENCES posts(id) ON DELETE SET NULL,
  title text NOT NULL,
  source text NOT NULL CHECK (source IN ('text','youtube','video','post')),
  source_id text,
  content_hash text NOT NULL,
  transcript jsonb NOT NULL DEFAULT '[]',
  complete_transcript boolean NOT NULL DEFAULT true,
  video_path text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','complete','failed')),
  stage text NOT NULL DEFAULT 'Queued',
  report jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lens_jobs_owner ON lens_jobs(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS lens_jobs_cache ON lens_jobs(content_hash,status);
CREATE TABLE IF NOT EXISTS lens_feedback (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_hash text NOT NULL,
  job_id uuid NOT NULL REFERENCES lens_jobs(id) ON DELETE CASCADE,
  value integer NOT NULL CHECK (value IN (-1,0,1,2)),
  label integer CHECK (label IN (0,1)),
  note text NOT NULL DEFAULT '',
  reviewed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,content_hash)
);
CREATE TABLE IF NOT EXISTS lens_models (
  version integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  embedding_model text NOT NULL,
  weights jsonb NOT NULL,
  bias double precision NOT NULL,
  curated_count integer NOT NULL,
  reviewed_count integer NOT NULL,
  dataset_hash text NOT NULL,
  active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS lens_models_one_active ON lens_models(active) WHERE active;
CREATE TABLE IF NOT EXISTS lens_embeddings (
  content_hash text NOT NULL,
  model text NOT NULL,
  vector jsonb NOT NULL,
  PRIMARY KEY(content_hash,model)
);
CREATE TABLE IF NOT EXISTS lens_training_runs (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','complete','failed')),
  stage text NOT NULL DEFAULT 'Queued',
  result jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
