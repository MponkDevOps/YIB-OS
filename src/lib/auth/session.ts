import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { cache } from "react";
import { cookies } from "next/headers";
import { getDb } from "@/db";
import { users, userVenueScopes } from "@/db/schema";
import type { Role } from "./roles";

export const SESSION_COOKIE = "yib_session";

export type SessionUser = { id: string; role: Role; venueIds: string[] };

/** Token = base64url(JSON {sub, exp}) + "." + HMAC-SHA256. Role & scope TIDAK disimpan di token. */
function sign(payload: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET minimal 32 karakter");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export const SESSION_TTL = 8 * 60 * 60;

export function createToken(userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL;
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token: string): string | null {

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof sub !== "string" || typeof exp !== "number" || exp * 1000 < Date.now()) return null;
    return sub;
  } catch {
    return null;
  }
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = token ? verifyToken(token) : null;
  if (!userId) return null;

  const rows = await getDb()
    .select({ id: users.id, role: users.role, isActive: users.isActive, venueId: userVenueScopes.venueId })
    .from(users)
    .leftJoin(userVenueScopes, eq(userVenueScopes.userId, users.id))
    .where(eq(users.id, userId));

  const user = rows[0];
  if (!user?.isActive) return null;
  return { id: user.id, role: user.role, venueIds: rows.flatMap((r) => (r.venueId ? [r.venueId] : [])) };
});
