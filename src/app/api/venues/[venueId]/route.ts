import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { trainingVenues } from "@/db/schema";
import { ApiError, handleError, notFound, uuidOr404 } from "@/lib/api";
import { rethrowDuplicate } from "@/lib/athletes";
import { readBody } from "@/lib/body";
import { assertVenueScope, requireRole } from "@/lib/auth/guard";
import { VENUE_READ_ROLES, VENUE_WRITE_ROLES } from "@/lib/auth/roles";

export async function GET(_request: Request, { params }: { params: Promise<{ venueId: string }> }) {
  try {
    const user = await requireRole(...VENUE_READ_ROLES);
    const { venueId } = await params;
    assertVenueScope(user, venueId);

    const [venue] = await getDb().select().from(trainingVenues).where(eq(trainingVenues.id, venueId));
    if (!venue) throw notFound();
    return Response.json({ data: venue });
  } catch (error) {
    return handleError(error);
  }
}

type Context = { params: Promise<{ venueId: string }> };
const patchSchema = z.strictObject({
  code: z.string().trim().toUpperCase().min(1).max(30),
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(500).nullable().transform((v) => v || null),
  is_active: z.boolean(),
}).partial();

export async function PATCH(request: Request, { params }: Context) {
  try {
    await requireRole(...VENUE_WRITE_ROLES);
    const venueId = uuidOr404((await params).venueId);
    const { is_active, ...rest } = await readBody(request, patchSchema);
    const changes = { ...rest, ...(is_active !== undefined && { isActive: is_active }) };
    if (!Object.keys(changes).length) throw new ApiError(400, "Tidak ada perubahan");
    const [venue] = await getDb().update(trainingVenues).set(changes)
      .where(eq(trainingVenues.id, venueId)).returning().catch(rethrowDuplicate);
    if (!venue) throw notFound();
    return Response.json({ data: venue });
  } catch (error) {
    return handleError(error);
  }
}

/** Hapus permanen hanya untuk cabang yang belum dipakai; selain itu nonaktifkan. */
export async function DELETE(_request: Request, { params }: Context) {
  try {
    await requireRole(...VENUE_WRITE_ROLES);
    const venueId = uuidOr404((await params).venueId);
    const [venue] = await getDb().delete(trainingVenues).where(eq(trainingVenues.id, venueId))
      .returning({ id: trainingVenues.id }).catch((error) => {
        if (error?.cause?.code === "23503") throw new ApiError(409, "Cabang sudah dipakai. Nonaktifkan saja.");
        throw error;
      });
    if (!venue) throw notFound();
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}
