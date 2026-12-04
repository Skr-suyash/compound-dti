-- Distinguish retry attempts so a late response cannot overwrite a newer run.
ALTER TABLE lens_jobs ADD COLUMN IF NOT EXISTS run_token uuid;
