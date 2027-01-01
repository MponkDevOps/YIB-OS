import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { masterJibengong, studentJibengongMastery as mastery, studentJibengongMasteryHistory as history } from "@/db/schema";
import { ApiError, handleError, notFound, readJson, uuidOr404 } from "@/lib/api";
import { rethrowDuplicate } from "@/lib/athletes";
import { requireRole } from "@/lib/auth/guard";
import { MASTER_WRITE_ROLES, UNVERIFIED } from "@/lib/master";

type Context = { params: Promise<{ id: string }> };

const schema = z.strictObject({
  code: z.string().trim().min(1).max(40).toUpperCase(),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  sort_order: z.number().int().min(-1_000_000).max(1_000_000),
  is_active: z.boolean(),
}).partial();

export async function PATCH(request: Request, { params }: Context) {
  try {
    await requireRole(...MASTER_WRITE_ROLES);
    const id = uuidOr404((await params).id);
    const parsed = schema.safeParse(await readJson(request, Object.keys(schema.shape)));
    if (!parsed.success) throw new ApiError(400, `${String(parsed.error.issues[0]?.path[0] ?? "data")} tidak valid`);
    if (!Object.keys(parsed.data).length) throw new ApiError(400, "Tidak ada perubahan");
    const { sort_order, is_active, ...fields } = parsed.data;
    const data = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(masterJibengong).where(eq(masterJibengong.id, id)).for("update");
      if (!current) throw notFound();
      // Ubah isi = kembali draft. Aktif/nonaktif dan urutan tidak mereset.
      const edited = (["code", "name", "category"] as const).some((k) => fields[k] !== undefined && fields[k] !== current[k]);
      const [row] = await tx.update(masterJibengong).set({
        ...fields,
        ...(sort_order !== undefined && { sortOrder: sort_order }),
        ...(is_active !== undefined && { isActive: is_active }),
        ...(edited && UNVERIFIED),
      }).where(eq(masterJibengong.id, id)).returning();
      return row;
    }).catch(rethrowDuplicate);
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

/** Mapping jurus ikut terhapus (cascade); riwayat evaluasi atlet tidak boleh. */
export async function DELETE(_request: Request, { params }: Context) {
  try {
    await requireRole(...MASTER_WRITE_ROLES);
    const id = uuidOr404((await params).id);
    const used = await getDb().transaction(async (tx) => {
      const [row] = await tx.select({ id: masterJibengong.id }).from(masterJibengong)
        .where(eq(masterJibengong.id, id)).for("update");
      if (!row) throw notFound();
      const [current] = await tx.select({ id: mastery.id }).from(mastery).where(eq(mastery.jibengongId, id)).limit(1);
      const [past] = await tx.select({ id: history.id }).from(history).where(eq(history.jibengongId, id)).limit(1);
      if (current || past) return true;
      await tx.delete(masterJibengong).where(eq(masterJibengong.id, id));
      return false;
    });
    if (used) {
      return Response.json(
        { error: "JibenGong sudah punya evaluasi atlet, tidak bisa dihapus. Nonaktifkan saja.", canDeactivate: true },
        { status: 409 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
