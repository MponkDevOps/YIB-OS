import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { masterJurus, studentJurusSessionProgress as progress, studentJurusSessionProgressHistory as history } from "@/db/schema";
import { ApiError, handleError, notFound, readJson, uuidOr404 } from "@/lib/api";
import { rethrowDuplicate } from "@/lib/athletes";
import { requireRole } from "@/lib/auth/guard";
import { MASTER_WRITE_ROLES, UNVERIFIED, verifiedBy } from "@/lib/master";

type Context = { params: Promise<{ jurusId: string }> };

const schema = z.strictObject({
  code: z.string().trim().min(1).max(40).toUpperCase(),
  name: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(80),
  level: z.string().trim().max(80).nullable(),
  is_active: z.boolean(),
  verification_status: z.enum(["draft", "verified"]),
}).partial();

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireRole(...MASTER_WRITE_ROLES);
    const id = uuidOr404((await params).jurusId);
    const parsed = schema.safeParse(await readJson(request, Object.keys(schema.shape)));
    if (!parsed.success) throw new ApiError(400, `${String(parsed.error.issues[0]?.path[0] ?? "data")} tidak valid`);
    if (!Object.keys(parsed.data).length) throw new ApiError(400, "Tidak ada perubahan");
    const { is_active, verification_status, level, ...fields } = parsed.data;

    const data = await getDb().transaction(async (tx) => {
      const [current] = await tx.select().from(masterJurus)
        .where(eq(masterJurus.id, id)).for("update");
      if (!current) throw notFound();
      // Ubah isi = kembali draft, kecuali sekaligus diverifikasi. Aktif/nonaktif tidak mereset.
      const edited = (["code", "name", "category"] as const).some((k) => fields[k] !== undefined && fields[k] !== current[k])
        || (level !== undefined && (level || null) !== current.level);
      const status = verification_status ?? (edited ? "draft" : current.verificationStatus);
      // Cap verifikator hanya ditulis saat status berubah atau isi diubah.
      const stamp = status === "draft" ? UNVERIFIED
        : current.verificationStatus === "draft" || edited ? verifiedBy(user.id) : {};
      const [row] = await tx.update(masterJurus).set({
        ...fields,
        ...(level !== undefined && { level: level || null }),
        ...(is_active !== undefined && { isActive: is_active }),
        ...stamp,
        // Selalu ikut di set() agar publish ulang tidak menghasilkan update kosong.
        verificationStatus: status,
      }).where(eq(masterJurus.id, id)).returning();
      return row;
    }).catch(rethrowDuplicate);
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  try {
    await requireRole(...MASTER_WRITE_ROLES);
    const id = uuidOr404((await params).jurusId);
    const used = await getDb().transaction(async (tx) => {
      // Progres ber-FK ON DELETE CASCADE: lock induk agar tidak ada progres baru di sela cek dan hapus.
      const [row] = await tx.select({ id: masterJurus.id }).from(masterJurus).where(eq(masterJurus.id, id)).for("update");
      if (!row) throw notFound();
      const [current] = await tx.select({ id: progress.id }).from(progress).where(eq(progress.jurusId, id)).limit(1);
      const [past] = await tx.select({ id: history.id }).from(history).where(eq(history.jurusId, id)).limit(1);
      if (current || past) return true;
      await tx.delete(masterJurus).where(eq(masterJurus.id, id));
      return false;
    });
    if (used) {
      return Response.json(
        { error: "Jurus sudah punya progres atlet, tidak bisa dihapus. Nonaktifkan saja.", canDeactivate: true },
        { status: 409 },
      );
    }
    return Response.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
