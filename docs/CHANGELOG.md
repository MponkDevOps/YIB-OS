# Changelog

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
