# Changelog

## [Unreleased]
### Added
- Modul CORE (migrasi `007`): CRUD cabang, akun staf + `staff_profiles`, dokumen atlet di Supabase Storage private, link ortu 1→N, `athletes.current_belt`.
- `PATCH`/`DELETE` `/api/master/jurus/[jurusId]` dan `/api/master/jibengong/[id]`, tombol Publish, Edit, Hapus di `/curriculum`.
- Hapus ditolak (409) jika sudah ada progres/evaluasi atlet; UI menawarkan nonaktifkan.
### Changed
- `PATCH /api/master/[kind]/[id]` dipindah ke route per jenis; edit isi tetap mengembalikan status ke draft.
- `admin_all` kini bisa verifikasi jurus lewat `PATCH` jurus.

## [0.9.0] - 2027-01-01
### Added
- Sesi jurus (migrasi `006`), `/api/jurus-progress`, menu "Evaluasi" dan hub `/evaluasi` (JibenGong, Mastery Jurus).
### Fixed
- Form dan riwayat JibenGong dipulihkan di `/evaluasi/jibengong`; `/curriculum/mastery` menjadi redirect.
- `/api/jurus-progress`: scope atlet dan `venue_id` penempatan aktif ditegakkan di server; simpan progres + riwayat atomik.

## [0.8.0] - 2026-12-30
### Added
- Halaman `/curriculum` (jurus, JibenGong, tambah jurus, verifikasi) dan `/curriculum/jurus/[jurusId]` (mapping).
- Halaman `/curriculum/mastery`: evaluasi per atlet sesuai scope cabang, penguasaan saat ini, riwayat.
- Menu "Kurikulum" (staf) / "Progres latihan" (ortu/atlet, hanya baca, tanpa catatan pelatih).
- Tidak ada migrasi baru.

## [0.7.0] - 2026-12-30
### Added
- `005_finance_invoices.sql`: `invoice_payments` (append-only), status `partial`, audit `created_at`/`updated_at`/`created_by`.
- `GET/POST /api/invoices`, `GET/PATCH /api/invoices/[id]` (terbit/batal), `POST /api/invoices/[id]/payments`.
- Halaman `/finance`, `/finance/new`, `/finance/[invoiceId]`; menu "Keuangan" untuk superadmin, admin_all, admin_cabang.
### Changed
- Status `issued` menjadi `unpaid`. Nominal/item terkunci sejak pembayaran pertama.

## [0.6.0] - 2026-12-30
### Added
- Halaman `/athletes/[athleteId]`: profil (NIK dimask), penempatan cabang, riwayat perubahan sesuai scope.
- Aksi pindah cabang dan aktif/nonaktif lewat `PATCH /api/athletes/[athleteId]`.
### Changed
- `PATCH` dengan `is_active` kini tercatat di `athlete_audit_logs` (`activated` / `deactivated`).
- Daftar atlet menaut ke detail; menu aktif mengikuti sub-halaman.

## [0.5.0] - 2026-12-30
### Added
- `004_auth_credentials.sql`: `user_credentials` (hash scrypt, kunci 15 menit setelah 5 gagal).
- `POST /api/auth/login`, `POST /api/auth/logout`, halaman `/login`, sesi 8 jam (cookie HttpOnly).
- AppShell (topbar + sidebar per role dan scope) untuk `/`, `/athletes`, `/athletes/new`.
- `npm run -s password:sql` untuk SQL akun/password di Neon.

## [0.4.0] - 2026-12-29
### Added
- `003_master_verification_mastery_history.sql`: status verifikasi master + relasi, `note` mastery, riwayat penilaian append-only.
- `/api/master/{jurus|jibengong}` (+ `/[id]`, `/[id]/verify`, `/jurus/[id]/jibengong`).
- `GET/POST/PATCH /api/mastery`.
- Halaman `/athletes` dan `/athletes/new`.

## [0.3.0] - 2026-12-27
### Added
- `002_athletes_intake.sql`: `profile_status`, `birth_date`/`gender` nullable, `athlete_audit_logs`, `master_jurus_jibengong`.
- `GET/POST /api/athletes`, `GET/PATCH/DELETE /api/athletes/[athleteId]` (DELETE = nonaktif).
- `db/seed-jibengong.sql`.
### Changed
- Log error DB tidak lagi memuat parameter query.

## [0.2.0] - 2026-12-26
### Added
- Scaffold Next.js App Router + TypeScript + Tailwind + Drizzle (`pg`, Node runtime).
- `getSessionUser()`, `requireRole()`, `assertVenueScope()`; cookie sesi HMAC (`SESSION_SECRET`).
- `GET/POST /api/venues`, `GET /api/venues/[venueId]`.
- Belum ada login.

## [0.1.0] - 2026-12-26
### Added
- `db/migrations/001_core.sql`: 12 tabel inti + `users`, `athlete_user_links`.
- Trigger validasi `venue_id`, snapshot/lock invoice lunas dan hasil ujian sabuk.
- `docs/SCHEMA.md`, `docs/ROLES.md`.
