CREATE TABLE IF NOT EXISTS master_jurus_sessions (
  id bigserial PRIMARY KEY,
  jurus_id uuid NOT NULL REFERENCES master_jurus(id) ON DELETE CASCADE,
  session_no integer NOT NULL CHECK (session_no > 0),
  title text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_master_jurus_sessions_jurus_no UNIQUE (jurus_id, session_no)
);
CREATE TABLE IF NOT EXISTS student_jurus_session_progress (
  id bigserial PRIMARY KEY,
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE CASCADE,
  jurus_id uuid NOT NULL REFERENCES master_jurus(id) ON DELETE CASCADE,
  session_no integer NOT NULL CHECK (session_no > 0),
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT,
  completed_at timestamptz,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_student_jurus_session_progress UNIQUE (athlete_id, jurus_id, session_no),
  CONSTRAINT fk_student_jurus_session_def FOREIGN KEY (jurus_id, session_no)
    REFERENCES master_jurus_sessions (jurus_id, session_no) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS student_jurus_session_progress_history (
  id bigserial PRIMARY KEY,
  progress_id bigint,
  athlete_id uuid NOT NULL,
  jurus_id uuid NOT NULL,
  session_no integer NOT NULL,
  venue_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('COMPLETED','UNCOMPLETED','NOTE_UPDATED','UPSERTED')),
  completed_at timestamptz,
  recorded_by uuid,
  note text,
  request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
