-- Idempotent migration for Akuru V0.1 full pipeline schema

-- 1. sessions table updates
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS document_title text,
  ADD COLUMN IF NOT EXISTS terminology_registry jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE sessions DROP CONSTRAINT IF EXISTS sessions_status_check;
ALTER TABLE sessions
  ADD CONSTRAINT sessions_status_check
  CHECK (status IN ('uploading', 'queued', 'extracting', 'planning', 'generating', 'completed', 'partial', 'failed'));

-- 2. akus table updates
ALTER TABLE akus
  ADD COLUMN IF NOT EXISTS aku_index integer,
  ADD COLUMN IF NOT EXISTS concept_type text,
  ADD COLUMN IF NOT EXISTS core_explanation text,
  ADD COLUMN IF NOT EXISTS verbatim_terms jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source_pages_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS has_diagram_blueprint boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS diagram_description text;

ALTER TABLE akus
  ALTER COLUMN aku_code DROP NOT NULL,
  ALTER COLUMN category DROP NOT NULL,
  ALTER COLUMN content_json SET DEFAULT '{}'::jsonb;

-- 3. videos table updates
ALTER TABLE videos
  ADD COLUMN IF NOT EXISTS video_index integer,
  ADD COLUMN IF NOT EXISTS hook_idea text,
  ADD COLUMN IF NOT EXISTS target_duration_sec integer,
  ADD COLUMN IF NOT EXISTS aku_indices jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS visual_blueprint text,
  ADD COLUMN IF NOT EXISTS word_timestamps jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS duration_sec real,
  ADD COLUMN IF NOT EXISTS qa_notes jsonb;

ALTER TABLE videos
  ALTER COLUMN order_index DROP NOT NULL;

ALTER TABLE videos DROP CONSTRAINT IF EXISTS videos_status_check;
ALTER TABLE videos
  ADD CONSTRAINT videos_status_check
  CHECK (status IN ('planned', 'queued', 'scripting', 'voicing', 'rendering', 'qa', 'ready', 'failed'));

CREATE INDEX IF NOT EXISTS idx_akus_session_index ON akus(session_id, aku_index);
CREATE INDEX IF NOT EXISTS idx_videos_session_video_index ON videos(session_id, video_index);
