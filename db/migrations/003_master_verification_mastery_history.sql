-- 003: verifikasi draft master + riwayat penilaian jibengong
BEGIN;

ALTER TABLE master_jurus
  ADD COLUMN verification_status text NOT NULL DEFAULT 'draft' CHECK (verification_status IN ('draft','verified')),
  ADD COLUMN verified_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN verified_at timestamptz,
  ADD CONSTRAINT master_jurus_verified_chk CHECK (
    (verification_status = 'verified') = (verified_by IS NOT NULL) AND (verified_by IS NULL) = (verified_at IS NULL));

ALTER TABLE master_jibengong
  ADD COLUMN verification_status text NOT NULL DEFAULT 'draft' CHECK (verification_status IN ('draft','verified')),
  ADD COLUMN verified_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN verified_at timestamptz,
  ADD CONSTRAINT master_jibengong_verified_chk CHECK (
    (verification_status = 'verified') = (verified_by IS NOT NULL) AND (verified_by IS NULL) = (verified_at IS NULL));

ALTER TABLE master_jurus_jibengong
  ADD COLUMN verification_status text NOT NULL DEFAULT 'draft' CHECK (verification_status IN ('draft','verified')),
  ADD COLUMN verified_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN verified_at timestamptz,
  ADD CONSTRAINT master_jj_verified_chk CHECK (
    (verification_status = 'verified') = (verified_by IS NOT NULL) AND (verified_by IS NULL) = (verified_at IS NULL));

ALTER TABLE student_jibengong_mastery ADD COLUMN note text;

CREATE TABLE student_jibengong_mastery_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  jibengong_id uuid NOT NULL REFERENCES master_jibengong(id) ON DELETE RESTRICT,
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT,
  mastery_level smallint NOT NULL CHECK (mastery_level BETWEEN 0 AND 5),
  assessed_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  assessed_at timestamptz NOT NULL,
  note text
);
CREATE INDEX sjmh_athlete_idx ON student_jibengong_mastery_history (athlete_id, jibengong_id, assessed_at);

INSERT INTO student_jibengong_mastery_history (athlete_id, jibengong_id, venue_id, mastery_level, assessed_by, assessed_at)
SELECT athlete_id, jibengong_id, venue_id, mastery_level, assessed_by, assessed_at FROM student_jibengong_mastery;

-- Riwayat diisi DB, atomik dengan penilaian
CREATE FUNCTION log_mastery() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO student_jibengong_mastery_history
    (athlete_id, jibengong_id, venue_id, mastery_level, assessed_by, assessed_at, note)
  VALUES (NEW.athlete_id, NEW.jibengong_id, NEW.venue_id, NEW.mastery_level, NEW.assessed_by, NEW.assessed_at, NEW.note);
  RETURN NULL;
END $$;
CREATE TRIGGER sjm_history AFTER INSERT OR UPDATE ON student_jibengong_mastery
  FOR EACH ROW EXECUTE FUNCTION log_mastery();

CREATE FUNCTION block_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'riwayat penilaian tidak boleh diubah'; END $$;
CREATE TRIGGER sjmh_immutable BEFORE UPDATE OR DELETE ON student_jibengong_mastery_history
  FOR EACH ROW EXECUTE FUNCTION block_history_change();
CREATE TRIGGER sjmh_no_truncate BEFORE TRUNCATE ON student_jibengong_mastery_history
  FOR EACH STATEMENT EXECUTE FUNCTION block_truncate();

COMMIT;
