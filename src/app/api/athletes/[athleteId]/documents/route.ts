import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { athleteDocuments as docs, docTypes } from "@/db/schema";
import { ApiError, handleError, uuidOr404 } from "@/lib/api";
import { ATHLETE_ADMIN_ROLES, requireManagedAthlete } from "@/lib/athletes";
import { requireRole } from "@/lib/auth/guard";
import { parse } from "@/lib/body";
import { putObject, removeObject } from "@/lib/storage";

type Context = { params: Promise<{ athleteId: string }> };
const MAX = 10 * 1024 * 1024;
// MIME ditentukan dari isi file, bukan dari klaim browser.
const TYPES = [
  { mime: "image/jpeg", ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  { mime: "image/png", ext: "png", magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "application/pdf", ext: "pdf", magic: [0x25, 0x50, 0x44, 0x46, 0x2d] },
];
const meta = z.object({
  doc_type: z.enum(docTypes),
  provider_name: z.string().trim().max(120).nullish().transform((v) => v || null),
});

async function authorize({ params }: Context) {
  const user = await requireRole(...ATHLETE_ADMIN_ROLES);
  const athlete = await requireManagedAthlete(user, uuidOr404((await params).athleteId));
  return { user, athleteId: athlete.athlete_id };
}

export async function GET(_request: Request, context: Context) {
  try {
    const { athleteId } = await authorize(context);
    const data = await getDb().select({
      id: docs.id, doc_type: docs.docType, provider_name: docs.providerName, file_name: docs.fileName,
      mime_type: docs.mimeType, file_size: docs.fileSize, created_at: docs.createdAt,
    }).from(docs).where(eq(docs.athleteId, athleteId)).orderBy(desc(docs.createdAt));
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { user, athleteId } = await authorize(context);
    // multipart bisa dikirim lintas situs, jadi tolak asal selain origin sendiri.
    const site = request.headers.get("sec-fetch-site");
    if (site && site !== "same-origin") throw new ApiError(403, "Akses ditolak");
    const tooBig = () => new ApiError(413, "Ukuran file maksimal 10 MB");
    if (Number(request.headers.get("content-length")) > MAX + 64 * 1024) throw tooBig();

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!form || !(file instanceof File) || !file.size) throw new ApiError(400, "File wajib diisi");
    if (file.size > MAX) throw tooBig();
    const { doc_type, provider_name } = parse(meta, { doc_type: form.get("doc_type"), provider_name: form.get("provider_name") });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = TYPES.find((t) => t.magic.every((b, i) => bytes[i] === b));
    if (!type) throw new ApiError(415, "Hanya JPEG, PNG, atau PDF");

    const storageKey = `athletes/${athleteId}/${doc_type}/${randomUUID()}.${type.ext}`;
    await putObject(storageKey, bytes, type.mime);
    try {
      const [row] = await getDb().insert(docs).values({
        athleteId, docType: doc_type, providerName: provider_name, storageKey,
        fileName: file.name.slice(-200), mimeType: type.mime, fileSize: file.size, uploadedBy: user.id,
      }).returning({ id: docs.id });
      return Response.json({ data: row }, { status: 201 });
    } catch (error) {
      await removeObject(storageKey).catch(() => {});
      throw error;
    }
  } catch (error) {
    return handleError(error);
  }
}
