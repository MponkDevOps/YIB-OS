import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { athletes, athleteVenueAssignments as ava } from "@/db/schema";
import { notFound, uuidOr404 } from "@/lib/api";
import { athleteScope } from "@/lib/athletes";
import { assertVenueScope } from "@/lib/auth/guard";
import type { Role } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";

// Sesuai docs/ROLES.md
export const MASTERY_READ_ROLES: readonly Role[] = [
  "superadmin", "admin_all", "admin_cabang", "head_coach", "coach", "ortu_atlet", "atlet",
];
export const MASTERY_WRITE_ROLES: readonly Role[] = ["superadmin", "head_coach", "coach"];

export const isOwnRole = (role: Role) => role === "ortu_atlet" || role === "atlet";

/** venue_id wajib. Role ALL/V dicek scope; role OWN dibatasi lewat athlete_id. */
export function readVenueId(user: SessionUser, value: unknown): string {
  const venueId = uuidOr404(value);
  if (!isOwnRole(user.role)) assertVenueScope(user, venueId);
  return venueId;
}

/** 404 jika atlet di luar scope user ATAU tidak aktif ditempatkan di venue ini. */
export async function assertAthleteAtVenue(user: SessionUser, athleteId: string, venueId: string) {
  const [row] = await getDb().select({ id: athletes.id }).from(athletes)
    .innerJoin(ava, and(eq(ava.athleteId, athletes.id), eq(ava.venueId, venueId), isNull(ava.endDate)))
    .where(and(eq(athletes.id, athleteId), athleteScope(user)));
  if (!row) throw notFound();
}
