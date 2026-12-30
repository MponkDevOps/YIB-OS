# Skema Inti (v0.1.0)

Sumber kebenaran: `db/migrations/001_core.sql`.

```mermaid
erDiagram
  athletes ||--o{ athlete_venue_assignments : ""
  training_venues ||--o{ athlete_venue_assignments : ""
  users ||--o{ user_venue_scopes : ""
  training_venues ||--o{ user_venue_scopes : ""
  users ||--o{ athlete_user_links : ""
  athletes ||--o{ athlete_user_links : ""
  athletes ||--o{ athlete_pb_registrations : ""
  athletes ||--o{ student_jibengong_mastery : ""
  master_jibengong ||--o{ student_jibengong_mastery : ""
  athletes ||--o{ attendance : ""
  athletes ||--o{ invoices : ""
  athletes ||--o{ belt_grading_results : ""
  belt_grading_cycles ||--o{ belt_grading_results : ""
  training_venues ||--o{ belt_grading_cycles : ""
  master_jurus
```

## `athlete_id` = Single Source of Truth
- Semua data atlet mereferensikan `athletes.id` (`ON DELETE RESTRICT`). Nonaktifkan lewat `is_active`, jangan hapus.
- Nama/kode atlet tidak diduplikasi, kecuali di `snapshot` (arsip historis).
- Unik: `(athlete_id, jibengong_id)` di mastery; `(cycle_id, athlete_id)` di hasil ujian.

## Scoping `venue_id`
- `attendance`, `invoices`, `student_jibengong_mastery`, `belt_grading_*` menyimpan `venue_id`.
- Trigger menolak `venue_id` yang tidak pernah jadi penempatan atlet. Trigger **tidak** memeriksa tanggal aktif; itu tugas server.
- Data level atlet (profil, PB, mastery): akses mengikuti penempatan **aktif** (`end_date IS NULL`).
- Data transaksi (absensi, invoice, ujian): akses mengikuti `venue_id` di baris.
- `venue_id` dari client wajib divalidasi terhadap `user_venue_scopes`. DB belum memakai RLS.

## Snapshot / lock
| Objek | Pemicu | Efek |
|---|---|---|
| Invoice | `status = 'paid'` (otomatis dari `invoice_payments`) | DB isi `snapshot` + `locked_at`; UPDATE/DELETE ditolak. Nominal/item terkunci sejak pembayaran pertama |
| Ujian sabuk | cycle `status = 'locked'` (+ `locked_by`) | semua hasil di-snapshot; cycle dan hasil jadi immutable |

Tidak ada unlock. Koreksi invoice/ujian terkunci butuh mekanisme revisi (belum dibuat).

## Catatan
- `users` dan `athlete_user_links` tambahan di luar daftar awal, untuk role dan akses ortu/atlet.
- `athlete_pb_registrations` diasumsikan registrasi Pengurus Besar (PBWI), bukan "personal best".
- `master_jurus` direlasikan ke `master_jibengong` lewat `master_jurus_jibengong` (002).
- 002: `athlete_audit_logs`, `athletes.profile_status`.
- 003: `verification_status`/`verified_by`/`verified_at` di master dan relasi; `student_jibengong_mastery_history` diisi trigger.
