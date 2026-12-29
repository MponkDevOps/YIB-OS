import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { masterJibengong, masterJurus } from "@/db/schema";
import { ApiError, handleError, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { rethrowDuplicate } from "@/lib/athletes";
import { MASTER_READ_ROLES, MASTER_WRITE_ROLES, masterFields, masterTable, parseKind, parseMaster } from "@/lib/master";

type Context = { params: Promise<{ kind: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    await requireRole(...MASTER_READ_ROLES);
    const kind = parseKind((await params).kind);
    const status = new URL(request.url).searchParams.get("status");
    if (status !== null && status !== "draft" && status !== "verified") throw new ApiError(400, "status tidak valid");
    const table = masterTable(kind);
    const data = await getDb().select().from(table)
      .where(status ? eq(table.verificationStatus, status) : undefined)
      .orderBy(...(kind === "jibengong" ? [asc(masterJibengong.sortOrder)] : []), asc(table.code));
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

/** Data baru selalu draft. */
export async function POST(request: Request, { params }: Context) {
  try {
    await requireRole(...MASTER_WRITE_ROLES);
    const kind = parseKind((await params).kind);
    const { code, name, category, level, sortOrder, isActive } = parseMaster(await readJson(request, masterFields(kind)));
    if (!code || !name || !category) throw new ApiError(400, "code, name, category wajib diisi");
    const base = { code, name, category, isActive };
    const db = getDb();
    const [data] = await (kind === "jurus"
      ? db.insert(masterJurus).values({ ...base, level }).returning()
      : db.insert(masterJibengong).values({ ...base, sortOrder }).returning()
    ).catch(rethrowDuplicate);
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
