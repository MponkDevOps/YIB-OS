# Changelog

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
