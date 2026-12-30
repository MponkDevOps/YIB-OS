import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { athleteAuditLogs, athletes, athleteVenueAssignments as ava } from "@/db/schema";
import { ApiError, handleError, notFound, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import type { SessionUser } from "@/lib/auth/session";
import {
  ADMIN_FIELDS, ATHLETE_ADMIN_ROLES, ATHLETE_READ_ROLES,
  checkVenue, findAthletes, parseProfile, rethrowDuplicate,
} from "@/lib/athletes";

type Context = { params: Promise<{ athleteId: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function load(user: SessionUser, { params }: Context) {
  const { athleteId } = await params;
  if (!UUID.test(athleteId)) throw notFound();
  const [athlete] = await findAthletes(user, eq(athletes.id, athleteId));
  if (!athlete) throw notFound();
  return athlete;
}

/** Kunci baris atlet; admin_cabang hanya boleh menulis jika primary venue ada di scope-nya. */
async function lockWritable(tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0], user: SessionUser, id: string) {
  const [athlete] = await tx.select({ birthDate: athletes.birthDate, gender: athletes.gender, isActive: athletes.isActive })
    .from(athletes).where(eq(athletes.id, id)).for("update");
  const [primary] = await tx.select({ id: ava.id, venueId: ava.venueId }).from(ava)
    .where(and(eq(ava.athleteId, id), eq(ava.isPrimary, true), isNull(ava.endDate)));
  if (!athlete) throw notFound();
  if (user.role === "admin_cabang" && !(primary && user.venueIds.includes(primary.venueId))) throw notFound();
  return { athlete, primary };
}

export async function GET(_request: Request, context: Context) {
  try {
    const user = await requireRole(...ATHLETE_READ_ROLES);
    return Response.json({ data: await load(user, context) });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireRole(...ATHLETE_ADMIN_ROLES);
    const { athlete_id: id } = await load(user, context);
    const body = await readJson(request, [...ADMIN_FIELDS, "is_active", "transfer_note"]);
    const changes = parseProfile(body);
    if ("is_active" in body) {
      if (typeof body.is_active !== "boolean") throw new ApiError(400, "is_active tidak valid");
      changes.isActive = body.is_active;
    }
    const target = "primary_venue_id" in body ? await checkVenue(user, body.primary_venue_id) : null;
    const note = typeof body.transfer_note === "string" ? body.transfer_note.trim() || null : null;

    await getDb().transaction(async (tx) => {
      const { athlete, primary } = await lockWritable(tx, user, id);
      const birthDate = changes.birthDate === undefined ? athlete.birthDate : changes.birthDate;
      const gender = changes.gender === undefined ? athlete.gender : changes.gender;
      if (birthDate && gender) changes.profileStatus = "complete";
      else if (changes.birthDate === null || changes.gender === null) changes.profileStatus = "incomplete";
      if (Object.keys(changes).length) await tx.update(athletes).set(changes).where(eq(athletes.id, id));

      if (changes.isActive !== undefined && changes.isActive !== athlete.isActive) {
        await tx.insert(athleteAuditLogs).values({
          athleteId: id, action: changes.isActive ? "activated" : "deactivated", changedBy: user.id,
        });
      }

      if (!target || target === primary?.venueId) return;
      if (primary) await tx.update(ava).set({ endDate: sql`CURRENT_DATE` }).where(eq(ava.id, primary.id));
      const promoted = await tx.update(ava).set({ isPrimary: true })
        .where(and(eq(ava.athleteId, id), eq(ava.venueId, target), isNull(ava.endDate)))
        .returning({ id: ava.id });
      if (!promoted.length) await tx.insert(ava).values({ athleteId: id, venueId: target });
      await tx.insert(athleteAuditLogs).values({
        athleteId: id, action: "primary_venue_changed", note,
        fromVenueId: primary?.venueId ?? null, toVenueId: target, changedBy: user.id,
      });
    }).catch(rethrowDuplicate);

    return Response.json({ data: await load(user, context) });
  } catch (error) {
    return handleError(error);
  }
}

/** Soft delete: data tetap ada (athlete_id = SSOT). */
export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireRole(...ATHLETE_ADMIN_ROLES);
    const { athlete_id: id } = await load(user, context);
    await getDb().transaction(async (tx) => {
      await lockWritable(tx, user, id);
      await tx.update(athletes).set({ isActive: false }).where(eq(athletes.id, id));
      await tx.insert(athleteAuditLogs).values({ athleteId: id, action: "deactivated", changedBy: user.id });
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}
