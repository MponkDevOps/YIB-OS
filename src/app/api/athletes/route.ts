import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { athletes, athleteVenueAssignments as ava } from "@/db/schema";
import { ApiError, handleError, readJson } from "@/lib/api";
import { assertVenueScope, requireRole } from "@/lib/auth/guard";
import {
  ADMIN_FIELDS, ATHLETE_ADMIN_ROLES, ATHLETE_CREATE_ROLES, ATHLETE_READ_ROLES, QUICK_FIELDS,
  checkVenue, findAthletes, parseProfile, rethrowDuplicate,
} from "@/lib/athletes";

export async function GET(request: Request) {
  try {
    const user = await requireRole(...ATHLETE_READ_ROLES);
    const query = new URL(request.url).searchParams;
    const limit = Math.min(Math.max(Math.trunc(Number(query.get("limit"))) || 50, 1), 200);
    const offset = Math.max(Math.trunc(Number(query.get("offset"))) || 0, 0);
    const venueId = query.get("venue_id");
    let where;
    if (venueId !== null) {
      assertVenueScope(user, venueId);
      where = inArray(athletes.id, getDb().select({ id: ava.athleteId }).from(ava)
        .where(and(isNull(ava.endDate), eq(ava.venueId, venueId))));
    }
    return Response.json({ data: await findAthletes(user, where, limit, offset) });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRole(...ATHLETE_CREATE_ROLES);
    const full = ATHLETE_ADMIN_ROLES.includes(user.role);
    const body = await readJson(request, full ? ADMIN_FIELDS : QUICK_FIELDS);
    const profile = parseProfile(body);
    const { fullName } = profile;
    if (!fullName) throw new ApiError(400, "full_name wajib diisi");
    if (full && (!profile.birthDate || !profile.gender)) {
      throw new ApiError(400, "birth_date dan gender wajib diisi");
    }
    const venueId = await checkVenue(user, body.primary_venue_id);

    const id = await getDb().transaction(async (tx) => {
      const [row] = await tx.insert(athletes).values({
        ...profile,
        fullName,
        athleteCode: `ATL-${randomBytes(5).toString("hex").toUpperCase()}`,
        profileStatus: full ? "complete" : "incomplete",
      }).returning({ id: athletes.id });
      await tx.insert(ava).values({ athleteId: row.id, venueId });
      return row.id;
    }).catch(rethrowDuplicate);

    const [data] = await findAthletes(user, eq(athletes.id, id));
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
