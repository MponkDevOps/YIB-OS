// Cetak SQL idempotent untuk membuat akun / ganti password. Password tidak ikut tercetak.
// npm run -s password:sql -- <email> "<nama>" <role> [KODE_VENUE ...]
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

const [email, name, role, ...codes] = process.argv.slice(2);
const ROLES = ["superadmin", "admin_all", "admin_cabang", "head_coach", "coach", "ortu_atlet", "atlet"];
const fail = (msg) => { console.error(msg); process.exit(1); };
if (!email || !name || !ROLES.includes(role)) fail(`Argumen: <email> "<nama>" <role> [KODE_VENUE ...]\nRole: ${ROLES.join(", ")}`);

const ask = () => new Promise((resolve) => {
  process.stderr.write("Password (min 10 karakter): ");
  const muted = new Writable({ write: (_c, _e, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: !!process.stdin.isTTY });
  rl.once("line", (line) => { rl.close(); process.stderr.write("\n"); resolve(line); });
});
const password = await ask();
if (password.length < 10 || password.length > 200) fail("Password harus 10-200 karakter");

const salt = randomBytes(16);
const hash = `scrypt$${salt.toString("base64url")}$${scryptSync(password, salt, 32, { N: 16384, r: 8, p: 5 }).toString("base64url")}`;
const q = (v) => `'${v.replaceAll("'", "''")}'`;
const mail = q(email.trim().toLowerCase());
const where = `lower(email) = ${mail}`;

console.log(`BEGIN;
INSERT INTO users (email, full_name, role) VALUES (${mail}, ${q(name)}, ${q(role)})
  ON CONFLICT ((lower(email))) DO NOTHING;
INSERT INTO user_credentials (user_id, password_hash)
  SELECT id, ${q(hash)} FROM users WHERE ${where}
  ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash,
    failed_attempts = 0, locked_until = NULL, updated_at = now();${codes.length ? `
INSERT INTO user_venue_scopes (user_id, venue_id)
  SELECT u.id, v.id FROM users u, training_venues v
  WHERE lower(u.email) = ${mail} AND v.code IN (${codes.map(q).join(", ")})
  ON CONFLICT DO NOTHING;` : ""}
COMMIT;
-- Cek hasil (role akun lama tidak diubah; kode venue yang salah tidak muncul):
SELECT u.email, u.role, u.is_active, v.code FROM users u
  LEFT JOIN user_venue_scopes s ON s.user_id = u.id
  LEFT JOIN training_venues v ON v.id = s.venue_id WHERE lower(u.email) = ${mail};`);
