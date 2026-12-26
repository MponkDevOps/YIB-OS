import { asc, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { trainingVenues } from "@/db/schema";
import { ApiError, handleError } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { ALL_SCOPE_ROLES, VENUE_READ_ROLES, VENUE_WRITE_ROLES } from "@/lib/auth/roles";

export async function GET() {
  try {
    const user = await requireRole(...VENUE_READ_ROLES);
    const seesAll = ALL_SCOPE_ROLES.includes(user.role);
    if (!seesAll && user.venueIds.length === 0) return Response.json({ data: [] });

    const data = await getDb()
      .select()
      .from(trainingVenues)
      .where(seesAll ? undefined : inArray(trainingVenues.id, user.venueIds))
      .orderBy(asc(trainingVenues.code));
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(...VENUE_WRITE_ROLES);
    // Wajib JSON: form lintas situs tidak bisa mengirim content-type ini tanpa preflight.
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      throw new ApiError(415, "Content-Type harus application/json");
    }
    const body = await request.json().catch(() => null);
    const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const address = typeof body?.address === "string" ? body.address.trim() || null : null;
    if (!code || !name) throw new ApiError(400, "code dan name wajib diisi");

    const [venue] = await getDb()
      .insert(trainingVenues)
      .values({ code, name, address })
      .onConflictDoNothing({ target: trainingVenues.code })
      .returning();
    if (!venue) throw new ApiError(409, "code sudah dipakai");
    return Response.json({ data: venue }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
