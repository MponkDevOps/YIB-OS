import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { trainingVenues, users } from "@/db/schema";
import { ApiError, notFound, uuidOr404 } from "@/lib/api";
import { VENUE_SCOPE_ROLES } from "@/lib/auth/roles";

/** Superadmin sengaja tidak bisa dibuat/diubah lewat aplikasi. */
export const STAFF_ROLES = ["admin_all", "admin_cabang", "head_coach", "coach"] as const;

export const staffFields = {
  email: z.string().trim().toLowerCase().pipe(z.email()),
  full_name: z.string().trim().min(1).max(120),
  role: z.enum(STAFF_ROLES),
  venue_ids: z.array(z.uuid()).max(100),
  password: z.string().min(10).max(200),
};

export async function loadStaff(value: string) {
  const userId = uuidOr404(value);
  const [staff] = await getDb().select().from(users)
    .where(and(eq(users.id, userId), inArray(users.role, [...STAFF_ROLES])));
  if (!staff) throw notFound();
  return staff;
}

/** admin_all = semua cabang (tanpa scope); role lain wajib minimal satu cabang yang ada. */
export async function checkStaffVenues(role: (typeof STAFF_ROLES)[number], ids: string[]) {
  if (!VENUE_SCOPE_ROLES.includes(role)) return [];
  const unique = [...new Set(ids)];
  if (!unique.length) throw new ApiError(400, "Pilih minimal satu cabang");
  const found = await getDb().select({ id: trainingVenues.id }).from(trainingVenues)
    .where(inArray(trainingVenues.id, unique));
  if (found.length !== unique.length) throw new ApiError(400, "Cabang tidak valid");
  return unique;
}
