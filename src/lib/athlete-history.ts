import "server-only";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import {
  athleteAuditLogs as log, athleteVenueAssignments as ava, trainingVenues, users,
} from "@/db/schema";
import { ATHLETE_ADMIN_ROLES } from "@/lib/athletes";
import { VENUE_SCOPE_ROLES } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";

/**
 * Pemanggil WAJIB sudah memastikan atlet dalam scope (findAthletes).
 * Role cabang hanya melihat penempatan di venue-nya; venue lain disamarkan.
 * Catatan & pelaku audit hanya untuk role admin.
 */
export async function athleteHistory(user: SessionUser, athleteId: string) {
  const db = getDb();
  const venueScoped = VENUE_SCOPE_ROLES.includes(user.role);
  const admin = ATHLETE_ADMIN_ROLES.includes(user.role);
  const from = alias(trainingVenues, "from_venue");
  const to = alias(trainingVenues, "to_venue");
  const inScope = (id: string | null) => !venueScoped || (id !== null && user.venueIds.includes(id));

  const [assignments, logs] = await Promise.all([
    db.select({
      id: ava.id, venue: trainingVenues.name, isPrimary: ava.isPrimary,
      startDate: ava.startDate, endDate: ava.endDate,
    }).from(ava).innerJoin(trainingVenues, eq(trainingVenues.id, ava.venueId))
      .where(and(eq(ava.athleteId, athleteId), venueScoped ? inArray(ava.venueId, user.venueIds) : undefined))
      .orderBy(desc(ava.startDate), desc(ava.id)),
    db.select({
      id: log.id, action: log.action, note: log.note, at: log.createdAt, by: users.fullName,
      fromId: log.fromVenueId, toId: log.toVenueId, from: from.name, to: to.name,
    }).from(log)
      .innerJoin(users, eq(users.id, log.changedBy))
      .leftJoin(from, eq(from.id, log.fromVenueId))
      .leftJoin(to, eq(to.id, log.toVenueId))
      .where(and(eq(log.athleteId, athleteId), venueScoped ? or(
        inArray(log.fromVenueId, user.venueIds), inArray(log.toVenueId, user.venueIds),
        and(isNull(log.fromVenueId), isNull(log.toVenueId)),
      ) : undefined))
      .orderBy(desc(log.createdAt))
      .limit(100),
  ]);

  return {
    assignments,
    logs: logs.map((l) => {
      // Transfer dari/ke cabang di luar scope: nama & catatan tidak ikut keluar.
      const outside = (l.fromId !== null && !inScope(l.fromId)) || (l.toId !== null && !inScope(l.toId));
      return {
        id: l.id, action: l.action, at: l.at,
        from: l.fromId === null ? null : inScope(l.fromId) ? l.from : "Cabang lain",
        to: l.toId === null ? null : inScope(l.toId) ? l.to : "Cabang lain",
        note: admin && !outside ? l.note : null,
        by: admin ? l.by : null,
      };
    }),
  };
}
