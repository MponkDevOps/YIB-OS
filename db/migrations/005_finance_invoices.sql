-- 005: finance. Upgrade invoices (001) + invoice_payments. Aman dijalankan berulang.
-- Enum diubah di luar BEGIN: nilai baru tidak boleh dipakai di transaksi yang menambahkannya.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_enum WHERE enumtypid = 'invoice_status'::regtype AND enumlabel = 'issued') THEN
    ALTER TYPE invoice_status RENAME VALUE 'issued' TO 'unpaid';
  END IF;
END $$;
ALTER TYPE invoice_status ADD VALUE IF NOT EXISTS 'partial' AFTER 'unpaid';

BEGIN;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES users(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX IF NOT EXISTS invoices_ref_uq ON invoices (id, athlete_id, venue_id);

-- Append-only. athlete_id & venue_id wajib sama dengan invoice-nya (FK komposit).
CREATE TABLE IF NOT EXISTS invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  athlete_id uuid NOT NULL,
  venue_id uuid NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('cash','transfer','qris','other')),
  paid_on date NOT NULL,
  reference text,
  note text,
  recorded_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id uuid NOT NULL UNIQUE, -- cegah pembayaran dobel
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (invoice_id, athlete_id, venue_id) REFERENCES invoices (id, athlete_id, venue_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS invoice_payments_invoice_idx ON invoice_payments (invoice_id);

CREATE OR REPLACE FUNCTION guard_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE paid bigint;
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.locked_at IS NOT NULL THEN
    RAISE EXCEPTION 'invoice % sudah lunas dan terkunci', OLD.invoice_number;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;

  SELECT COALESCE(SUM(amount), 0) INTO paid FROM invoice_payments WHERE invoice_id = NEW.id;
  IF paid > 0 AND (NEW.invoice_number, NEW.athlete_id, NEW.venue_id, NEW.line_items, NEW.total_amount)
       IS DISTINCT FROM (OLD.invoice_number, OLD.athlete_id, OLD.venue_id, OLD.line_items, OLD.total_amount) THEN
    RAISE EXCEPTION 'nominal/item tidak boleh diubah setelah ada pembayaran';
  END IF;
  -- status harus cocok dengan total pembayaran
  IF NOT (CASE NEW.status::text
       WHEN 'paid' THEN paid = NEW.total_amount AND paid > 0
       WHEN 'partial' THEN paid > 0 AND paid < NEW.total_amount
       ELSE paid = 0 END) THEN
    RAISE EXCEPTION 'status % tidak cocok dengan pembayaran', NEW.status;
  END IF;

  NEW.updated_at := now();
  NEW.snapshot := NULL;
  NEW.locked_at := NULL;
  IF NEW.status::text = 'paid' THEN
    NEW.paid_at := COALESCE(NEW.paid_at, now());
    NEW.locked_at := now();
    NEW.snapshot := jsonb_build_object(
      'invoice_number', NEW.invoice_number,
      'athlete', (SELECT jsonb_build_object('id', id, 'code', athlete_code, 'name', full_name)
                  FROM athletes WHERE id = NEW.athlete_id),
      'venue', (SELECT jsonb_build_object('id', id, 'code', code, 'name', name)
                FROM training_venues WHERE id = NEW.venue_id),
      'issue_date', NEW.issue_date, 'due_date', NEW.due_date, 'paid_at', NEW.paid_at,
      'line_items', NEW.line_items, 'total_amount', NEW.total_amount,
      'payments', (SELECT jsonb_agg(jsonb_build_object('id', id, 'amount', amount, 'method', method,
                     'paid_on', paid_on, 'reference', reference) ORDER BY created_at, id)
                   FROM invoice_payments WHERE invoice_id = NEW.id));
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION guard_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE inv invoices; paid bigint;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'pembayaran tidak boleh diubah/dihapus'; END IF;
  SELECT * INTO inv FROM invoices WHERE id = NEW.invoice_id FOR UPDATE; -- serialisasi pembayaran paralel
  IF inv.status::text NOT IN ('unpaid','partial') THEN
    RAISE EXCEPTION 'invoice berstatus % tidak bisa dibayar', inv.status;
  END IF;
  SELECT COALESCE(SUM(amount), 0) INTO paid FROM invoice_payments WHERE invoice_id = NEW.invoice_id;
  IF paid + NEW.amount > inv.total_amount THEN RAISE EXCEPTION 'pembayaran melebihi sisa tagihan'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION apply_payment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE invoices SET status = CASE
      WHEN (SELECT SUM(amount) FROM invoice_payments WHERE invoice_id = NEW.invoice_id) >= total_amount
      THEN 'paid'::invoice_status ELSE 'partial'::invoice_status END
    WHERE id = NEW.invoice_id;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS pay_guard ON invoice_payments;
CREATE TRIGGER pay_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice_payments FOR EACH ROW EXECUTE FUNCTION guard_payment();
DROP TRIGGER IF EXISTS pay_apply ON invoice_payments;
CREATE TRIGGER pay_apply AFTER INSERT ON invoice_payments FOR EACH ROW EXECUTE FUNCTION apply_payment();
DROP TRIGGER IF EXISTS pay_no_truncate ON invoice_payments;
CREATE TRIGGER pay_no_truncate BEFORE TRUNCATE ON invoice_payments FOR EACH STATEMENT EXECUTE FUNCTION block_truncate();

COMMIT;
