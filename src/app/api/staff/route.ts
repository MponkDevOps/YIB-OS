import { asc, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { userCredentials, users, userVenueScopes } from "@/db/schema";
import { handleError } from "@/lib/api";
import { rethrowDuplicate } from "@/lib/athletes";
import { hashPassword } from "@/lib/auth/password";
import { requireRole } from "@/lib/auth/guard";
import { ALL_SCOPE_ROLES } from "@/lib/auth/roles";
import { readBody } from "@/lib/body";
import { checkStaffVenues, STAFF_ROLES, staffFields } from "@/lib/staff";

export async function GET() {
  try {
    await requireRole(...ALL_SCOPE_ROLES);
    const db = getDb();
    const rows = await db.select({ id: users.id, email: users.email, full_name: users.fullName, role: users.role, is_active: users.isActive })
      .from(users).where(inArray(users.role, [...STAFF_ROLES])).orderBy(asc(users.fullName));
    const scopes = await db.select().from(userVenueScopes);
    return Response.json({ data: rows.map((u) => ({ ...u, venue_ids: scopes.filter((s) => s.userId === u.id).map((s) => s.venueId) })) });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(...ALL_SCOPE_ROLES);
    const body = await readBody(request, z.strictObject(staffFields));
    const venueIds = await checkStaffVenues(body.role, body.venue_ids);
    const passwordHash = await hashPassword(body.password);
    const id = await getDb().transaction(async (tx) => {
      const [row] = await tx.insert(users).values({ email: body.email, fullName: body.full_name, role: body.role })
        .returning({ id: users.id });
      await tx.insert(userCredentials).values({ userId: row.id, passwordHash });
      if (venueIds.length) await tx.insert(userVenueScopes).values(venueIds.map((venueId) => ({ userId: row.id, venueId })));
      return row.id;
    }).catch(rethrowDuplicate);
    return Response.json({ data: { id } }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
