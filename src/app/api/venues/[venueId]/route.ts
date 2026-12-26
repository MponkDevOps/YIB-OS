import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { trainingVenues } from "@/db/schema";
import { handleError, notFound } from "@/lib/api";
import { assertVenueScope, requireRole } from "@/lib/auth/guard";
import { VENUE_READ_ROLES } from "@/lib/auth/roles";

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
