import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { userCredentials as cred, users } from "@/db/schema";
import { ApiError, handleError, readJson } from "@/lib/api";
import { verifyPassword } from "@/lib/auth/password";
import { createToken, SESSION_COOKIE, SESSION_TTL } from "@/lib/auth/session";

const MAX_ATTEMPTS = 5;
// Satu pesan untuk semua kegagalan, supaya email terdaftar tidak bisa ditebak.
const failed = () => new ApiError(401, "Email atau password salah. Setelah 5 kali gagal, akun terkunci 15 menit.");

export async function POST(request: Request) {
  try {
    const { email, password } = await readJson(request, ["email", "password"]);
    if (typeof email !== "string" || typeof password !== "string" || !password || password.length > 200) throw failed();

    const db = getDb();
    const [user] = await db.select({ id: users.id, isActive: users.isActive, hash: cred.passwordHash })
      .from(users).innerJoin(cred, eq(cred.userId, users.id))
      .where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`);

    // Jatah percobaan diklaim secara atomik sebelum verifikasi (tahan request paralel).
    const last = sql`${cred.failedAttempts} + 1 >= ${MAX_ATTEMPTS}`;
    const claimed = user && (await db.update(cred).set({
      failedAttempts: sql`CASE WHEN ${last} THEN 0 ELSE ${cred.failedAttempts} + 1 END`,
      lockedUntil: sql`CASE WHEN ${last} THEN now() + interval '15 minutes' END`,
    }).where(and(eq(cred.userId, user.id), or(isNull(cred.lockedUntil), lt(cred.lockedUntil, sql`now()`))))
      .returning({ id: cred.userId })).length > 0;

    const valid = await verifyPassword(password, claimed ? user.hash : null);
    if (!valid || !user?.isActive) throw failed();

    await db.update(cred).set({ failedAttempts: 0, lockedUntil: null }).where(eq(cred.userId, user.id));
    (await cookies()).set(SESSION_COOKIE, createToken(user.id), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
