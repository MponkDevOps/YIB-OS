-- 004: kredensial login, terpisah dari users agar hash tidak ikut ter-SELECT. Aman dijalankan berulang.
BEGIN;
CREATE TABLE IF NOT EXISTS user_credentials (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
