import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { trainingVenues } from "@/db/schema";
import { ALL_SCOPE_ROLES, VENUE_SCOPE_ROLES } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";

/** Venue aktif dalam scope user. Role OWN: kosong. */
export async function scopedVenues(user: SessionUser) {
  const all = ALL_SCOPE_ROLES.includes(user.role);
  if (!all && !(VENUE_SCOPE_ROLES.includes(user.role) && user.venueIds.length)) return [];
  return getDb().select({ id: trainingVenues.id, code: trainingVenues.code, name: trainingVenues.name })
    .from(trainingVenues)
    .where(and(eq(trainingVenues.isActive, true), all ? undefined : inArray(trainingVenues.id, user.venueIds)))
    .orderBy(asc(trainingVenues.code));
}
