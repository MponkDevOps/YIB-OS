import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { athleteDocuments as docs } from "@/db/schema";
import { handleError, notFound, uuidOr404 } from "@/lib/api";
import { ATHLETE_ADMIN_ROLES, requireManagedAthlete } from "@/lib/athletes";
import { requireRole } from "@/lib/auth/guard";
import { removeObject, signedUrl } from "@/lib/storage";

type Context = { params: Promise<{ athleteId: string; documentId: string }> };

// Dokumen dicari dengan athlete_id sekaligus, supaya id milik atlet lain tidak tembus.
async function load({ params }: Context) {
  const user = await requireRole(...ATHLETE_ADMIN_ROLES);
  const p = await params;
  const athlete = await requireManagedAthlete(user, uuidOr404(p.athleteId));
  const [doc] = await getDb().select().from(docs)
    .where(and(eq(docs.id, uuidOr404(p.documentId)), eq(docs.athleteId, athlete.athlete_id)));
  if (!doc) throw notFound();
  return doc;
}

/** Signed URL 60 detik; tidak disimpan di DB. */
export async function GET(_request: Request, context: Context) {
  try {
    const doc = await load(context);
    return Response.json({ url: await signedUrl(doc.storageKey), expires_in: 60 }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const doc = await load(context);
    await removeObject(doc.storageKey);
    await getDb().delete(docs).where(eq(docs.id, doc.id));
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}
