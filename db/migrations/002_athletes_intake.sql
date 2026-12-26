-- 002: quick-add incomplete, audit pindah cabang, relasi jurus<->jibengong
BEGIN;

ALTER TABLE athletes
  ADD COLUMN profile_status text NOT NULL DEFAULT 'complete'
    CHECK (profile_status IN ('incomplete','complete')),
  ALTER COLUMN birth_date DROP NOT NULL,
  ALTER COLUMN gender DROP NOT NULL,
  ADD CONSTRAINT athletes_complete_chk
    CHECK (profile_status = 'incomplete' OR (birth_date IS NOT NULL AND gender IS NOT NULL));

CREATE TABLE athlete_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  action text NOT NULL,
  from_venue_id uuid REFERENCES training_venues(id) ON DELETE RESTRICT,
  to_venue_id uuid REFERENCES training_venues(id) ON DELETE RESTRICT,
  note text,
  changed_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX athlete_audit_athlete_idx ON athlete_audit_logs (athlete_id, created_at);

CREATE TABLE master_jurus_jibengong (
  jurus_id uuid NOT NULL REFERENCES master_jurus(id) ON DELETE CASCADE,
  jibengong_id uuid NOT NULL REFERENCES master_jibengong(id) ON DELETE CASCADE,
  PRIMARY KEY (jurus_id, jibengong_id)
);

COMMIT;
