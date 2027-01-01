import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { userCredentials, users, userVenueScopes } from "@/db/schema";
import { ApiError, handleError } from "@/lib/api";
import { rethrowDuplicate } from "@/lib/athletes";
import { hashPassword } from "@/lib/auth/password";
import { requireRole } from "@/lib/auth/guard";
import { ALL_SCOPE_ROLES } from "@/lib/auth/roles";
import { readBody } from "@/lib/body";
import { checkStaffVenues, loadStaff, STAFF_ROLES, staffFields } from "@/lib/staff";

const schema = z.strictObject({ ...staffFields, is_active: z.boolean() }).partial();

export async function PATCH(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const actor = await requireRole(...ALL_SCOPE_ROLES);
    const staff = await loadStaff((await params).userId);
    const body = await readBody(request, schema);
    const role = body.role ?? (staff.role as (typeof STAFF_ROLES)[number]);
    if (staff.id === actor.id && (role !== staff.role || body.is_active === false)) {
      throw new ApiError(400, "Tidak bisa mengubah role atau menonaktifkan akun sendiri");
    }
    const current = await getDb().select().from(userVenueScopes).where(eq(userVenueScopes.userId, staff.id));
    const venueIds = await checkStaffVenues(role, body.venue_ids ?? current.map((s) => s.venueId));
    const passwordHash = body.password ? await hashPassword(body.password) : null;

    await getDb().transaction(async (tx) => {
      await tx.update(users).set({
        email: body.email ?? staff.email, fullName: body.full_name ?? staff.fullName,
        role, isActive: body.is_active ?? staff.isActive,
      }).where(eq(users.id, staff.id));
      await tx.delete(userVenueScopes).where(eq(userVenueScopes.userId, staff.id));
      if (venueIds.length) await tx.insert(userVenueScopes).values(venueIds.map((venueId) => ({ userId: staff.id, venueId })));
      if (passwordHash) {
        await tx.insert(userCredentials).values({ userId: staff.id, passwordHash }).onConflictDoUpdate({
          target: userCredentials.userId,
          set: { passwordHash, failedAttempts: 0, lockedUntil: null, updatedAt: new Date() },
        });
      }
    }).catch(rethrowDuplicate);
    return Response.json({ data: { id: staff.id } });
  } catch (error) {
    return handleError(error);
  }
}
