import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { masterJibengong, masterJurus, masterJurusJibengong as mjj } from "@/db/schema";
import { ApiError, notFound } from "@/lib/api";
import type { Role } from "@/lib/auth/roles";

// Sesuai docs/ROLES.md
export const MASTER_READ_ROLES: readonly Role[] = [
  "superadmin", "admin_all", "admin_cabang", "head_coach", "coach", "ortu_atlet", "atlet",
];
export const MASTER_WRITE_ROLES: readonly Role[] = ["superadmin", "admin_all", "head_coach"];
export const MASTER_VERIFY_ROLES: readonly Role[] = ["superadmin", "head_coach"];

export const UNVERIFIED = { verificationStatus: "draft" as const, verifiedBy: null, verifiedAt: null };
export const verifiedBy = (userId: string) =>
  ({ verificationStatus: "verified" as const, verifiedBy: userId, verifiedAt: new Date() });

export type MasterKind = "jurus" | "jibengong";

export function parseKind(kind: string): MasterKind {
  if (kind !== "jurus" && kind !== "jibengong") throw notFound();
  return kind;
}

export const masterTable = (kind: MasterKind) => (kind === "jurus" ? masterJurus : masterJibengong);

export const masterFields = (kind: MasterKind) =>
  ["code", "name", "category", "is_active", kind === "jurus" ? "level" : "sort_order"];

/** Validasi field yang dikirim; field yang tidak dikirim diabaikan. */
export function parseMaster(body: Record<string, unknown>) {
  const out: { code?: string; name?: string; category?: string; level?: string | null; sortOrder?: number; isActive?: boolean } = {};
  const bad = (field: string) => new ApiError(400, `${field} tidak valid`);
  for (const key of ["code", "name", "category"] as const) {
    if (!(key in body)) continue;
    const v = typeof body[key] === "string" ? (body[key] as string).trim() : "";
    if (!v) throw bad(key);
    out[key] = key === "code" ? v.toUpperCase() : v;
  }
  if ("level" in body) {
    if (body.level !== null && typeof body.level !== "string") throw bad("level");
    out.level = body.level?.trim() || null;
  }
  if ("sort_order" in body) {
    const v = body.sort_order;
    if (typeof v !== "number" || !Number.isInteger(v) || Math.abs(v) > 1_000_000) throw bad("sort_order");
    out.sortOrder = v;
  }
  if ("is_active" in body) {
    if (typeof body.is_active !== "boolean") throw bad("is_active");
    out.isActive = body.is_active;
  }
  return out;
}

export async function requireJurus(id: string) {
  const [row] = await getDb().select({ id: masterJurus.id }).from(masterJurus).where(eq(masterJurus.id, id));
  if (!row) throw notFound();
}

export function jurusJibengong(jurusId: string) {
  return getDb().select({
    jibengongId: masterJibengong.id, code: masterJibengong.code, name: masterJibengong.name,
    category: masterJibengong.category, verificationStatus: mjj.verificationStatus,
    verifiedBy: mjj.verifiedBy, verifiedAt: mjj.verifiedAt,
  }).from(mjj).innerJoin(masterJibengong, eq(masterJibengong.id, mjj.jibengongId))
    .where(eq(mjj.jurusId, jurusId)).orderBy(asc(masterJibengong.sortOrder), asc(masterJibengong.code));
}
