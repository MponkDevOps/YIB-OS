# Matriks Role (v0.1.0, draft untuk dikonfirmasi)

Scope: **ALL** = semua venue · **V** = venue di `user_venue_scopes` · **OWN** = atlet di `athlete_user_links`.
C/R/U = create/read/update, `-` = tanpa akses.

| Modul | superadmin | admin_all | admin_cabang | head_coach | coach | ortu_atlet | atlet |
|---|---|---|---|---|---|---|---|
| Scope | ALL | ALL | V | V | V | OWN | OWN |
| Venue | CRU | CRU | R | R | R | - | - |
| User & scope | CRU | CRU¹ | R | - | - | - | - |
| Atlet & penempatan | CRU | CRU | CRU | R | R | R | R |
| Registrasi PB | CRU | CRU | CRU | R | R | R | R |
| Master jurus/jibengong | CRU | CRU | R | CRU | R | R | R |
| Mastery jibengong | CRU | R | R | CRU | CRU | R | R |
| Absensi | CRU | CRU | CRU | CRU | CRU | R | R |
| Invoice | CRU | CRU | CRU | - | - | R | R² |
| Cycle ujian | CRU | CRU | CRU | CRU | R | - | - |
| Hasil ujian (belum lock) | CRU | R | R | CRU | CRU | - | - |
| Hasil ujian (locked) | R | R | R | R | R | R | R |
| Lock cycle | ya | - | - | ya | - | - | - |
| Profil staf (KTP, rekening) | CRUD | CRUD | - | - | - | - | - |
| Dokumen atlet & link ortu | CRUD | CRUD | CRUD | - | - | - | - |

¹ Tidak boleh membuat/mengubah `superadmin`.
² Sembunyikan jika atlet di bawah umur.

`head_coach`/`coach` boleh quick-add atlet `incomplete` di venue-nya (tanpa `nik`/`medical_notes`). `admin_cabang` hanya boleh mengubah atlet yang primary venue-nya di scope; pindah cabang butuh scope di venue asal dan tujuan.

Verifikasi draft master jurus: `superadmin`, `admin_all`, `head_coach`. Verifikasi jibengong dan relasi jurus-jibengong: `superadmin`, `head_coach`.

Tidak ada role yang bisa mengubah invoice lunas atau hasil ujian terkunci.

## Data sensitif
| Data | Boleh lihat |
|---|---|
| `nik` | superadmin, admin_all, admin_cabang (V), ortu (OWN) |
| `medical_notes` | superadmin, admin_all, admin_cabang (V), head_coach (V), coach (V), ortu (OWN) |
| `birth_date` | semua role sesuai scope |
| Invoice | superadmin, admin_all, admin_cabang (V), ortu (OWN), atlet dewasa (OWN) |

## Aturan server
1. Ambil role dan scope dari DB/session, jangan dari request.
2. Setiap query difilter `venue_id` (V) atau `athlete_id` (OWN).
3. Pilih kolom eksplisit; jangan `SELECT *` pada `athletes`.
4. Di luar scope: balas 404.
