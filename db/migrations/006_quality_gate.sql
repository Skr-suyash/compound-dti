ALTER TABLE posts ADD COLUMN quality_state text NOT NULL DEFAULT 'pending' CHECK (quality_state IN ('pending','allow','review','flag'));
ALTER TABLE posts ADD COLUMN quality_reason text NOT NULL DEFAULT 'Waiting for evidence-based quality review.';
ALTER TABLE posts ADD COLUMN quality_policy text NOT NULL DEFAULT 'compound-quality-1';
ALTER TABLE posts ADD COLUMN quality_revision uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE posts ADD COLUMN quality_job_id uuid REFERENCES lens_jobs(id) ON DELETE SET NULL;
ALTER TABLE posts ADD COLUMN quality_reviewed_by uuid REFERENCES users(id);
ALTER TABLE posts ADD COLUMN quality_decided_at timestamptz;
ALTER TABLE lens_jobs ADD COLUMN post_revision uuid;
UPDATE posts SET quality_state='allow',quality_reason='Illustrative seed content; not a model-verified safety claim.',quality_policy='illustrative-seed' WHERE is_seed AND status='screened';
UPDATE posts SET quality_state='review',quality_reason='Existing content requires a quality review before further distribution.' WHERE NOT is_seed;
CREATE TABLE quality_appeals (
  id uuid PRIMARY KEY,
  post_id text NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  revision uuid NOT NULL,
  explanation text NOT NULL CHECK (length(explanation) BETWEEN 10 AND 2000),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','superseded')),
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX quality_one_pending_appeal ON quality_appeals(post_id) WHERE status='pending';
