import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { masterJibengong, masterJurus } from "@/db/schema";
import { ApiError, handleError, notFound, readJson, uuidOr404 } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { rethrowDuplicate } from "@/lib/athletes";
import { MASTER_WRITE_ROLES, UNVERIFIED, masterFields, parseKind, parseMaster } from "@/lib/master";

type Context = { params: Promise<{ kind: string; id: string }> };

/** Ubah isi master = kembali draft. Aktif/nonaktif dan sort_order tidak mereset verifikasi. */
export async function PATCH(request: Request, { params }: Context) {
  try {
    await requireRole(...MASTER_WRITE_ROLES);
    const p = await params;
    const kind = parseKind(p.kind);
    const id = uuidOr404(p.id);
    const changes = parseMaster(await readJson(request, masterFields(kind)));
    if (!Object.keys(changes).length) throw new ApiError(400, "Tidak ada perubahan");
    const reset = ["code", "name", "category", "level"].some((k) => k in changes) ? UNVERIFIED : {};
    const set = { ...changes, ...reset };
    const db = getDb();
    const [data] = await (kind === "jurus"
      ? db.update(masterJurus).set(set).where(eq(masterJurus.id, id)).returning()
      : db.update(masterJibengong).set(set).where(eq(masterJibengong.id, id)).returning()
    ).catch(rethrowDuplicate);
    if (!data) throw notFound();
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}
