import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Format: scrypt$salt$hash. Parameter harus sama dengan scripts/password-sql.mjs.
const PARAMS = { N: 16384, r: 8, p: 5 };
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, PARAMS, (err, key) => (err ? reject(err) : resolve(key))));

const DUMMY = `scrypt$${randomBytes(16).toString("base64url")}$${randomBytes(32).toString("base64url")}`;

/** Tanpa hash tersimpan tetap menjalankan scrypt agar waktu respons tidak membocorkan akun. */
export async function verifyPassword(password: string, stored?: string | null): Promise<boolean> {
  const [, salt, hash] = (stored ?? DUMMY).split("$");
  const expected = Buffer.from(hash ?? "", "base64url");
  const actual = await derive(password, Buffer.from(salt ?? "", "base64url"));
  return expected.length === actual.length && timingSafeEqual(actual, expected) && !!stored;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64url")}$${(await derive(password, salt)).toString("base64url")}`;
}
