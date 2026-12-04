CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Anonymous PDF-to-Feed Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pdf_filename      text NOT NULL,
  pdf_storage_path  text NOT NULL,
  page_count        integer,
  status            text NOT NULL DEFAULT 'extracting'
                    CHECK (status IN ('extracting', 'planning', 'generating', 'completed', 'failed')),
  terminology_json  jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_videos      integer NOT NULL DEFAULT 0,
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- 2. Atomic Knowledge Units (Lossless Concept Registry)
CREATE TABLE IF NOT EXISTS akus (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  aku_code          text NOT NULL,
  title             text NOT NULL,
  category          text NOT NULL,
  source_pages      integer[] NOT NULL DEFAULT '{}',
  content_json      jsonb NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- 3. Individual 9:16 Reels
CREATE TABLE IF NOT EXISTS videos (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id        uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  order_index       integer NOT NULL,
  title             text NOT NULL,
  hook_text         text,
  aku_ids           uuid[] NOT NULL DEFAULT '{}',
  duration_seconds  real,
  status            text NOT NULL DEFAULT 'queued'
                    CHECK (status IN ('queued', 'scripting', 'voicing', 'rendering', 'qa', 'ready', 'failed')),
  video_url         text,
  audio_url         text,
  script_json       jsonb,
  qa_report_json    jsonb,
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, order_index)
);

CREATE INDEX IF NOT EXISTS idx_akus_session_id ON akus(session_id);
CREATE INDEX IF NOT EXISTS idx_videos_session_order ON videos(session_id, order_index);
