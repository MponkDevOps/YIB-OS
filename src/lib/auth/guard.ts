import "server-only";
import { ApiError, notFound } from "@/lib/api";
import { ALL_SCOPE_ROLES, VENUE_SCOPE_ROLES, type Role } from "./roles";
import { getSessionUser, type SessionUser } from "./session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 401 jika belum login, 403 jika role tidak punya hak atas aksi. */
export async function requireRole(...allowed: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "Belum login");
  if (!allowed.includes(user.role)) throw new ApiError(403, "Akses ditolak");
  return user;
}

/** 404 jika venue di luar scope. Role OWN (ortu_atlet, atlet) tidak punya scope venue. */
export function assertVenueScope(user: SessionUser, venueId: string): void {
  if (!UUID.test(venueId)) throw notFound();
  if (ALL_SCOPE_ROLES.includes(user.role)) return;
  if (VENUE_SCOPE_ROLES.includes(user.role) && user.venueIds.includes(venueId.toLowerCase())) return;
  throw notFound();
}
