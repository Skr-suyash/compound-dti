CREATE TABLE presentation_runs (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  current_step integer NOT NULL DEFAULT 1 CHECK(current_step BETWEEN 1 AND 5),
  fun_job_id uuid REFERENCES lens_jobs(id),
  original_job_id uuid REFERENCES lens_jobs(id),
  revised_job_id uuid REFERENCES lens_jobs(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX presentation_runs_owner ON presentation_runs(owner_id,created_at DESC);

CREATE TABLE creator_coach_drafts (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id text REFERENCES posts(id) ON DELETE CASCADE,
  presentation_id uuid REFERENCES presentation_runs(id) ON DELETE CASCADE,
  base_revision text NOT NULL,
  source_job_id uuid REFERENCES lens_jobs(id),
  original_title text NOT NULL,
  original_body text NOT NULL,
  draft_title text NOT NULL,
  draft_body text NOT NULL,
  facts jsonb NOT NULL,
  guidance jsonb NOT NULL,
  model text,
  notice text,
  version text NOT NULL,
  cache_key text NOT NULL UNIQUE,
  applied_revision text,
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((post_id IS NULL) <> (presentation_id IS NULL))
);
CREATE INDEX creator_coach_owner_post ON creator_coach_drafts(owner_id,post_id,created_at DESC);
CREATE INDEX creator_coach_presentation ON creator_coach_drafts(owner_id,presentation_id,created_at DESC);
