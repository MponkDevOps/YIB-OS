import { and, eq, inArray, notInArray } from "drizzle-orm";
import { getDb } from "@/db";
import { masterJibengong, masterJurus, masterJurusJibengong as mjj } from "@/db/schema";
import { ApiError, UUID_RE, handleError, notFound, readJson, uuidOr404 } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import {
  MASTER_READ_ROLES, MASTER_VERIFY_ROLES, MASTER_WRITE_ROLES, UNVERIFIED,
  jurusJibengong, requireJurus, verifiedBy,
} from "@/lib/master";

// Relasi jurus -> jibengong. Hanya berlaku untuk kind = jurus.
type Context = { params: Promise<{ kind: string; id: string }> };

async function jurusId({ params }: Context) {
  const { kind, id } = await params;
  if (kind !== "jurus") throw notFound();
  return uuidOr404(id);
}

export async function GET(_request: Request, context: Context) {
  try {
    await requireRole(...MASTER_READ_ROLES);
    const id = await jurusId(context);
    await requireJurus(id);
    return Response.json({ data: await jurusJibengong(id) });
  } catch (error) {
    return handleError(error);
  }
}

/** Ganti daftar relasi. Relasi yang tetap ada mempertahankan verifikasinya; yang baru = draft. */
export async function PUT(request: Request, context: Context) {
  try {
    await requireRole(...MASTER_WRITE_ROLES);
    const id = await jurusId(context);
    const { jibengong_ids: raw } = await readJson(request, ["jibengong_ids"]);
    if (!Array.isArray(raw) || raw.length > 500 || !raw.every((v) => typeof v === "string" && UUID_RE.test(v))) {
      throw new ApiError(400, "jibengong_ids harus array UUID");
    }
    const ids = [...new Set((raw as string[]).map((v) => v.toLowerCase()))];

    await getDb().transaction(async (tx) => {
      const [jurus] = await tx.select({ id: masterJurus.id }).from(masterJurus)
        .where(eq(masterJurus.id, id)).for("update");
      if (!jurus) throw notFound();
      if (ids.length) {
        const found = await tx.select({ id: masterJibengong.id }).from(masterJibengong)
          .where(inArray(masterJibengong.id, ids));
        if (found.length !== ids.length) throw new ApiError(400, "Ada jibengong_id yang tidak dikenal");
      }
      await tx.delete(mjj).where(and(eq(mjj.jurusId, id), ids.length ? notInArray(mjj.jibengongId, ids) : undefined));
      if (ids.length) {
        await tx.insert(mjj).values(ids.map((jibengongId) => ({ jurusId: id, jibengongId }))).onConflictDoNothing();
      }
    });
    return Response.json({ data: await jurusJibengong(id) });
  } catch (error) {
    return handleError(error);
  }
}

/** Verifikasi semua relasi jurus ini. Body: {"verified": true|false}. */
export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireRole(...MASTER_VERIFY_ROLES);
    const id = await jurusId(context);
    const { verified } = await readJson(request, ["verified"]);
    if (typeof verified !== "boolean") throw new ApiError(400, "verified wajib boolean");
    await requireJurus(id);
    await getDb().update(mjj).set(verified ? verifiedBy(user.id) : UNVERIFIED).where(eq(mjj.jurusId, id));
    return Response.json({ data: await jurusJibengong(id) });
  } catch (error) {
    return handleError(error);
  }
}
