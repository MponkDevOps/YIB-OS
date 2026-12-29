import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ApiError, handleError, notFound, readJson, uuidOr404 } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { MASTER_VERIFY_ROLES, UNVERIFIED, masterTable, parseKind, verifiedBy } from "@/lib/master";

/** Body: {"verified": true|false}. Hanya head_coach / superadmin. */
export async function POST(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  try {
    const user = await requireRole(...MASTER_VERIFY_ROLES);
    const p = await params;
    const table = masterTable(parseKind(p.kind));
    const id = uuidOr404(p.id);
    const { verified } = await readJson(request, ["verified"]);
    if (typeof verified !== "boolean") throw new ApiError(400, "verified wajib boolean");
    const [data] = await getDb().update(table).set(verified ? verifiedBy(user.id) : UNVERIFIED)
      .where(eq(table.id, id)).returning();
    if (!data) throw notFound();
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}
