import "server-only";
import { and, eq, inArray, isNull, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { athletes, athleteUserLinks, athleteVenueAssignments as ava, trainingVenues } from "@/db/schema";
import { ApiError, notFound } from "@/lib/api";
import { assertVenueScope } from "@/lib/auth/guard";
import { ALL_SCOPE_ROLES, VENUE_SCOPE_ROLES, type Role } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/session";

export const ATHLETE_ADMIN_ROLES: readonly Role[] = ["superadmin", "admin_all", "admin_cabang"];
export const ATHLETE_CREATE_ROLES: readonly Role[] = [...ATHLETE_ADMIN_ROLES, "head_coach", "coach"];
export const ATHLETE_READ_ROLES: readonly Role[] = [...ATHLETE_CREATE_ROLES, "ortu_atlet", "atlet"];
export const ADMIN_FIELDS = ["full_name", "birth_date", "gender", "nik", "medical_notes", "current_belt", "primary_venue_id"] as const;
export const QUICK_FIELDS = ["full_name", "birth_date", "gender", "primary_venue_id"] as const;

/** Filter baris sesuai scope. undefined = semua. */
export function athleteScope(user: SessionUser): SQL | undefined {
  if (ALL_SCOPE_ROLES.includes(user.role)) return undefined;
  const db = getDb();
  if (VENUE_SCOPE_ROLES.includes(user.role)) {
    return inArray(athletes.id, db.select({ id: ava.athleteId }).from(ava)
      .where(and(isNull(ava.endDate), inArray(ava.venueId, user.venueIds))));
  }
  return inArray(athletes.id, db.select({ id: athleteUserLinks.athleteId }).from(athleteUserLinks)
    .where(and(eq(athleteUserLinks.userId, user.id),
      eq(athleteUserLinks.relation, user.role === "atlet" ? "self" : "guardian"))));
}

/** SELECT hanya kolom yang boleh dilihat role (docs/ROLES.md), plus venue yang masuk scope. */
export async function findAthletes(user: SessionUser, where?: SQL, limit = 1, offset = 0) {
  const db = getDb();
  const nik = [...ATHLETE_ADMIN_ROLES, "ortu_atlet"].includes(user.role);
  const medical = user.role !== "atlet";
  const rows = await db.select({
    athlete_id: athletes.id, athlete_code: athletes.athleteCode, full_name: athletes.fullName,
    birth_date: athletes.birthDate, gender: athletes.gender, profile_status: athletes.profileStatus,
    is_active: athletes.isActive, current_belt: athletes.currentBelt,
    ...(nik && { nik: athletes.nik }),
    ...(medical && { medical_notes: athletes.medicalNotes }),
  }).from(athletes).where(and(athleteScope(user), where))
    .orderBy(athletes.fullName, athletes.id).limit(limit).offset(offset);
  if (!rows.length) return [];

  const venues = await db.select({ athleteId: ava.athleteId, venueId: ava.venueId, isPrimary: ava.isPrimary })
    .from(ava).where(and(isNull(ava.endDate), inArray(ava.athleteId, rows.map((r) => r.athlete_id)),
      VENUE_SCOPE_ROLES.includes(user.role) ? inArray(ava.venueId, user.venueIds) : undefined));

  return rows.map((r) => {
    const own = venues.filter((v) => v.athleteId === r.athlete_id);
    return { ...r, venue_ids: own.map((v) => v.venueId), primary_venue_id: own.find((v) => v.isPrimary)?.venueId ?? null };
  });
}

/** venue_id dari client: harus dalam scope, ada, dan aktif. */
export async function checkVenue(user: SessionUser, value: unknown): Promise<string> {
  if (typeof value !== "string") throw new ApiError(400, "primary_venue_id wajib diisi");
  assertVenueScope(user, value);
  const [venue] = await getDb().select({ id: trainingVenues.id }).from(trainingVenues)
    .where(and(eq(trainingVenues.id, value), eq(trainingVenues.isActive, true)));
  if (!venue) throw notFound();
  return venue.id;
}

/** Validasi field profil yang dikirim; field yang tidak dikirim diabaikan. */
export function parseProfile(body: Record<string, unknown>) {
  const out: Partial<typeof athletes.$inferInsert> = {};
  const bad = (field: string) => new ApiError(400, `${field} tidak valid`);
  const optional = (v: unknown, field: string) => {
    if (v === null) return null;
    if (typeof v !== "string") throw bad(field);
    return v.trim() || null;
  };
  if ("full_name" in body) {
    const name = optional(body.full_name, "full_name");
    if (!name) throw bad("full_name");
    out.fullName = name;
  }
  if ("birth_date" in body) {
    const d = optional(body.birth_date, "birth_date");
    if (d) {
      const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00Z`) : null;
      if (!t || Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d || t > new Date()) throw bad("birth_date");
    }
    out.birthDate = d;
  }
  if ("gender" in body) {
    const g = optional(body.gender, "gender");
    if (g !== null && g !== "L" && g !== "P") throw bad("gender");
    out.gender = g;
  }
  if ("nik" in body) {
    const nik = optional(body.nik, "nik");
    if (nik && !/^\d{16}$/.test(nik)) throw bad("nik");
    out.nik = nik;
  }
  if ("current_belt" in body) {
    const belt = optional(body.current_belt, "current_belt");
    if (belt && belt.length > 60) throw bad("current_belt");
    out.currentBelt = belt;
  }
  if ("medical_notes" in body) out.medicalNotes = optional(body.medical_notes, "medical_notes");
  return out;
}

export function rethrowDuplicate(error: unknown): never {
  if ((error as { cause?: { code?: string } })?.cause?.code === "23505") {
    throw new ApiError(409, "Data duplikat atau bentrok");
  }
  throw error;
}

/** Tulis dokumen/link ortu: hanya role admin; admin_cabang wajib primary venue dalam scope. */
export async function requireManagedAthlete(user: SessionUser, athleteId: string) {
  if (!ATHLETE_ADMIN_ROLES.includes(user.role)) throw new ApiError(403, "Akses ditolak");
  const [athlete] = await findAthletes(user, eq(athletes.id, athleteId));
  if (!athlete || (user.role === "admin_cabang" && !athlete.primary_venue_id)) throw notFound();
  return athlete;
}
