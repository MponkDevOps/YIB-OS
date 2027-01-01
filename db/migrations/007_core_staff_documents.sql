-- 007_core: profil staf, dokumen atlet, sabuk awal. Aman dijalankan ulang.
BEGIN;

CREATE TABLE IF NOT EXISTS staff_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nik_ktp text,
  phone text,
  address text,
  bank_name text,
  bank_account_no text,
  bank_account_holder text,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS athlete_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES athletes(id) ON DELETE RESTRICT,
  doc_type text NOT NULL CHECK (doc_type IN ('kk','birth_cert','ktp','bpjs_tk','insurance','photo')),
  provider_name text,
  storage_key text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','application/pdf')),
  file_size integer NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
  uploaded_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS athlete_documents_athlete_idx ON athlete_documents (athlete_id);

ALTER TABLE athletes ADD COLUMN IF NOT EXISTS current_belt text;

COMMIT;
