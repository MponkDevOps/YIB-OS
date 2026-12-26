-- 001_core: YIB Wushu OS v0.1.0 (PostgreSQL 15+ / Neon)
BEGIN;

CREATE TYPE user_role AS ENUM ('superadmin','admin_all','admin_cabang','head_coach','coach','ortu_atlet','atlet');
CREATE TYPE invoice_status AS ENUM ('draft','issued','paid','void');
CREATE TYPE cycle_status AS ENUM ('draft','open','locked','cancelled');
CREATE TYPE attendance_status AS ENUM ('present','late','excused','sick','absent');

CREATE TABLE training_venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  address text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- pendukung: akun login (dibutuhkan untuk FK role & scope)
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL,
  role user_role NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE user_venue_scopes (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, venue_id)
);

CREATE TABLE athletes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),  -- = athlete_id di semua modul
  athlete_code text NOT NULL UNIQUE,
  full_name text NOT NULL,
  birth_date date NOT NULL,
  gender text NOT NULL CHECK (gender IN ('L','P')),
  nik text UNIQUE,            -- sensitif
  medical_notes text,         -- sensitif
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- pendukung: relasi akun ortu/atlet ke athlete_id
CREATE TABLE athlete_user_links (
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relation text NOT NULL CHECK (relation IN ('self','guardian')),
  PRIMARY KEY (athlete_id, user_id)
);
CREATE UNIQUE INDEX athlete_self_uq ON athlete_user_links (athlete_id) WHERE relation = 'self';
CREATE UNIQUE INDEX user_self_uq ON athlete_user_links (user_id) WHERE relation = 'self';
CREATE INDEX athlete_user_links_user_idx ON athlete_user_links (user_id);

CREATE TABLE athlete_venue_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT,
  is_primary boolean NOT NULL DEFAULT true,
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  end_date date,
  CHECK (end_date IS NULL OR end_date >= start_date)
);
CREATE UNIQUE INDEX ava_active_uq ON athlete_venue_assignments (athlete_id, venue_id) WHERE end_date IS NULL;
CREATE UNIQUE INDEX ava_primary_uq ON athlete_venue_assignments (athlete_id) WHERE end_date IS NULL AND is_primary;
CREATE INDEX ava_venue_idx ON athlete_venue_assignments (venue_id, athlete_id);

CREATE TABLE athlete_pb_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  organization text NOT NULL DEFAULT 'PBWI',
  registration_number text NOT NULL,
  period_year smallint NOT NULL,
  registered_at date,
  valid_until date,
  UNIQUE (athlete_id, organization, period_year),
  UNIQUE (organization, registration_number, period_year)
);

CREATE TABLE master_jurus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  level text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE master_jibengong (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE student_jibengong_mastery (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  jibengong_id uuid NOT NULL REFERENCES master_jibengong(id) ON DELETE RESTRICT,
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT, -- venue penilaian terakhir
  mastery_level smallint NOT NULL CHECK (mastery_level BETWEEN 0 AND 5),
  assessed_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  assessed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sjm_athlete_jibengong_uq UNIQUE (athlete_id, jibengong_id)
);

CREATE TABLE attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT,
  session_date date NOT NULL,
  session_label text NOT NULL DEFAULT 'reguler',
  status attendance_status NOT NULL,
  recorded_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (athlete_id, venue_id, session_date, session_label)
);
CREATE INDEX attendance_venue_date_idx ON attendance (venue_id, session_date);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  line_items jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(line_items) = 'array'),
  total_amount bigint NOT NULL CHECK (total_amount >= 0), -- rupiah
  status invoice_status NOT NULL DEFAULT 'draft',
  paid_at timestamptz,
  snapshot jsonb,
  locked_at timestamptz,
  CHECK ((status = 'paid') = (locked_at IS NOT NULL)),
  CHECK (status <> 'paid' OR (paid_at IS NOT NULL AND snapshot IS NOT NULL))
);
CREATE INDEX invoices_venue_idx ON invoices (venue_id, status);
CREATE INDEX invoices_athlete_idx ON invoices (athlete_id);

CREATE TABLE belt_grading_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES training_venues(id) ON DELETE RESTRICT,
  name text NOT NULL,
  exam_date date NOT NULL,
  status cycle_status NOT NULL DEFAULT 'draft',
  locked_at timestamptz,
  locked_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  UNIQUE (id, venue_id),
  CHECK ((status = 'locked') = (locked_at IS NOT NULL)),
  CHECK (status <> 'locked' OR locked_by IS NOT NULL)
);

CREATE TABLE belt_grading_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL,
  venue_id uuid NOT NULL,
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  belt_from text,
  belt_to text NOT NULL,
  scores jsonb NOT NULL DEFAULT '{}',
  total_score numeric(6,2),
  passed boolean NOT NULL,
  examiner_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  snapshot jsonb,
  locked_at timestamptz,
  FOREIGN KEY (cycle_id, venue_id) REFERENCES belt_grading_cycles (id, venue_id) ON DELETE RESTRICT,
  UNIQUE (cycle_id, athlete_id),
  CHECK ((locked_at IS NULL) = (snapshot IS NULL))
);
CREATE INDEX bgr_athlete_idx ON belt_grading_results (athlete_id);

-- ===== venue_id harus cocok dengan penempatan atlet =====
CREATE FUNCTION assert_athlete_in_venue() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.athlete_id = OLD.athlete_id AND NEW.venue_id = OLD.venue_id THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM athlete_venue_assignments
                 WHERE athlete_id = NEW.athlete_id AND venue_id = NEW.venue_id) THEN
    RAISE EXCEPTION 'athlete % tidak terdaftar di venue %', NEW.athlete_id, NEW.venue_id;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER sjm_venue BEFORE INSERT OR UPDATE ON student_jibengong_mastery FOR EACH ROW EXECUTE FUNCTION assert_athlete_in_venue();
CREATE TRIGGER att_venue BEFORE INSERT OR UPDATE ON attendance FOR EACH ROW EXECUTE FUNCTION assert_athlete_in_venue();
CREATE TRIGGER inv_venue BEFORE INSERT OR UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION assert_athlete_in_venue();
CREATE TRIGGER bgr_venue BEFORE INSERT OR UPDATE ON belt_grading_results FOR EACH ROW EXECUTE FUNCTION assert_athlete_in_venue();

-- ===== Invoice: snapshot + lock saat lunas =====
CREATE FUNCTION guard_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.locked_at IS NOT NULL THEN
    RAISE EXCEPTION 'invoice % sudah lunas dan terkunci', OLD.invoice_number;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  -- snapshot & locked_at hanya diisi DB
  NEW.snapshot := NULL;
  NEW.locked_at := NULL;
  IF NEW.status = 'paid' THEN
    NEW.paid_at := COALESCE(NEW.paid_at, now());
    NEW.locked_at := now();
    NEW.snapshot := jsonb_build_object(
      'invoice_number', NEW.invoice_number,
      'athlete', (SELECT jsonb_build_object('id', id, 'code', athlete_code, 'name', full_name)
                  FROM athletes WHERE id = NEW.athlete_id),
      'venue', (SELECT jsonb_build_object('id', id, 'code', code, 'name', name)
                FROM training_venues WHERE id = NEW.venue_id),
      'issue_date', NEW.issue_date, 'due_date', NEW.due_date, 'paid_at', NEW.paid_at,
      'line_items', NEW.line_items, 'total_amount', NEW.total_amount);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inv_guard BEFORE INSERT OR UPDATE OR DELETE ON invoices FOR EACH ROW EXECUTE FUNCTION guard_invoice();

-- ===== Ujian sabuk: lock per cycle =====
CREATE FUNCTION guard_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.status = 'locked' THEN
    RAISE EXCEPTION 'cycle % sudah terkunci', OLD.id;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.status = 'locked' THEN
    IF TG_OP = 'INSERT' THEN RAISE EXCEPTION 'cycle baru tidak boleh langsung locked'; END IF;
    NEW.locked_at := now();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cycle_guard BEFORE INSERT OR UPDATE OR DELETE ON belt_grading_cycles FOR EACH ROW EXECUTE FUNCTION guard_cycle();

CREATE FUNCTION snapshot_cycle_results() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE belt_grading_results r SET
    locked_at = NEW.locked_at,
    snapshot = jsonb_build_object(
      'athlete', jsonb_build_object('id', a.id, 'code', a.athlete_code, 'name', a.full_name, 'birth_date', a.birth_date),
      'venue', jsonb_build_object('id', v.id, 'code', v.code, 'name', v.name),
      'cycle', jsonb_build_object('id', NEW.id, 'name', NEW.name, 'exam_date', NEW.exam_date),
      'belt_from', r.belt_from, 'belt_to', r.belt_to, 'scores', r.scores,
      'total_score', r.total_score, 'passed', r.passed,
      'examiner', (SELECT jsonb_build_object('id', id, 'name', full_name) FROM users WHERE id = r.examiner_id))
  FROM athletes a, training_venues v
  WHERE r.cycle_id = NEW.id AND a.id = r.athlete_id AND v.id = r.venue_id;
  RETURN NULL;
END $$;
CREATE TRIGGER cycle_snapshot AFTER UPDATE ON belt_grading_cycles FOR EACH ROW
  WHEN (NEW.status = 'locked') EXECUTE FUNCTION snapshot_cycle_results();

CREATE FUNCTION guard_result() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s cycle_status;
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.locked_at IS NOT NULL THEN
    RAISE EXCEPTION 'hasil ujian % sudah terkunci', OLD.id;
  END IF;
  -- update dari trigger cycle_snapshot
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 THEN RETURN NEW; END IF;
  -- FOR SHARE: cegah race dengan proses lock
  SELECT status INTO s FROM belt_grading_cycles
    WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.cycle_id ELSE NEW.cycle_id END FOR SHARE;
  IF s IN ('locked','cancelled') THEN RAISE EXCEPTION 'cycle berstatus %', s; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  NEW.locked_at := NULL;
  NEW.snapshot := NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER bgr_guard BEFORE INSERT OR UPDATE OR DELETE ON belt_grading_results FOR EACH ROW EXECUTE FUNCTION guard_result();

-- TRUNCATE melewati row trigger, jadi diblok terpisah
CREATE FUNCTION block_truncate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'TRUNCATE dilarang pada %', TG_TABLE_NAME; END $$;
CREATE TRIGGER inv_no_truncate BEFORE TRUNCATE ON invoices FOR EACH STATEMENT EXECUTE FUNCTION block_truncate();
CREATE TRIGGER cycle_no_truncate BEFORE TRUNCATE ON belt_grading_cycles FOR EACH STATEMENT EXECUTE FUNCTION block_truncate();
CREATE TRIGGER bgr_no_truncate BEFORE TRUNCATE ON belt_grading_results FOR EACH STATEMENT EXECUTE FUNCTION block_truncate();

COMMIT;
