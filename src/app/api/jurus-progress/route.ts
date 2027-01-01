import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { athleteVenueAssignments as ava, athletes, masterJurus, masterJurusSessions, studentJurusSessionProgress, studentJurusSessionProgressHistory, trainingVenues } from "@/db/schema";
import { UUID_RE } from "@/lib/api";
import { athleteScope } from "@/lib/athletes";
import { VENUE_SCOPE_ROLES } from "@/lib/auth/roles";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { canWriteProgress, computeJurusMasteryOverview, maskCoachNote, VALID_VENUE_CODES } from "@/lib/jurus-sessions";

const postSchema = z.object({
  athleteId: z.string().uuid(), jurusId: z.string().uuid(), sessionNo: z.coerce.number().int().min(1).max(200),
  venueCode: z.enum(["HSOLEH", "TAMINI"]).optional(), completed: z.boolean(), note: z.string().trim().max(1000).nullable().optional(),
});

/** Penempatan aktif atlet yang boleh diakses user. Kosong = di luar scope. */
async function placements(user: SessionUser, athleteId: string) {
  return getDb().select({ venueId: ava.venueId, code: trainingVenues.code, isActive: athletes.isActive })
    .from(athletes)
    .innerJoin(ava, and(eq(ava.athleteId, athletes.id), isNull(ava.endDate)))
    .innerJoin(trainingVenues, eq(trainingVenues.id, ava.venueId))
    .where(and(eq(athletes.id, athleteId), athleteScope(user),
      inArray(trainingVenues.code, [...VALID_VENUE_CODES]),
      VENUE_SCOPE_ROLES.includes(user.role) ? inArray(ava.venueId, user.venueIds) : undefined))
    .orderBy(desc(ava.isPrimary));
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const athleteId = new URL(req.url).searchParams.get("athleteId");
  if (!athleteId || !UUID_RE.test(athleteId)) return NextResponse.json({ error: "athleteId wajib" }, { status: 400 });
  if (!(await placements(user, athleteId)).length) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });
  const db = getDb();
  const venues = await db.select({ id: trainingVenues.id, code: trainingVenues.code }).from(trainingVenues);
  const codeById = new Map(venues.map((v) => [v.id, v.code]));
  const rows = await db.select().from(studentJurusSessionProgress).where(eq(studentJurusSessionProgress.athleteId, athleteId));
  const defs = await db.select({ jurusId: masterJurusSessions.jurusId, sessionNo: masterJurusSessions.sessionNo }).from(masterJurusSessions);
  const meta = await db.select({ id: masterJurus.id, code: masterJurus.code, name: masterJurus.name }).from(masterJurus);
  const history = await db.select().from(studentJurusSessionProgressHistory).where(eq(studentJurusSessionProgressHistory.athleteId, athleteId)).orderBy(desc(studentJurusSessionProgressHistory.createdAt)).limit(50);
  return NextResponse.json({
    overview: computeJurusMasteryOverview({ definitions: defs, progressRows: rows, jurusMeta: meta }),
    progress: rows.map((r) => ({ ...r, venueCode: codeById.get(r.venueId) ?? null, note: maskCoachNote(r.note, user.role) })),
    history: history.map((h) => ({ ...h, venueCode: codeById.get(h.venueId) ?? null, note: maskCoachNote(h.note, user.role) })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canWriteProgress(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
  const { athleteId, jurusId, sessionNo, venueCode, completed, note } = parsed.data;
  const allowed = await placements(user, athleteId);
  if (!allowed.length) return NextResponse.json({ error: "Tidak ditemukan" }, { status: 404 });
  const place = venueCode ? allowed.find((p) => p.code === venueCode) : allowed[0];
  if (!place) return NextResponse.json({ error: "Atlet tidak ditempatkan di cabang ini" }, { status: 403 });
  if (!place.isActive) return NextResponse.json({ error: "Atlet nonaktif" }, { status: 409 });
  const venueId = place.venueId;
  const db = getDb();
  const def = await db.select({ id: masterJurusSessions.id }).from(masterJurusSessions).where(and(eq(masterJurusSessions.jurusId, jurusId), eq(masterJurusSessions.sessionNo, sessionNo))).limit(1);
  if (!def.length) return NextResponse.json({ error: "Sesi belum terdaftar di master" }, { status: 400 });
  const saved = await db.transaction(async (tx) => {
    // Lock atlet: penempatan & baris progres tidak berubah di tengah penyimpanan.
    await tx.select({ id: athletes.id }).from(athletes).where(eq(athletes.id, athleteId)).for("update");
    const existing = await tx.select().from(studentJurusSessionProgress).where(and(eq(studentJurusSessionProgress.athleteId, athleteId), eq(studentJurusSessionProgress.jurusId, jurusId), eq(studentJurusSessionProgress.sessionNo, sessionNo))).limit(1);
    const now = new Date();
    const saved = existing.length
      ? (await tx.update(studentJurusSessionProgress).set({ venueId, completedAt: completed ? existing[0].completedAt ?? now : null, recordedBy: user.id, note: note ?? existing[0].note ?? null, updatedAt: now }).where(eq(studentJurusSessionProgress.id, existing[0].id)).returning())[0]
      : (await tx.insert(studentJurusSessionProgress).values({ athleteId, jurusId, sessionNo, venueId, completedAt: completed ? now : null, recordedBy: user.id, note: note ?? null }).returning())[0];
    await tx.insert(studentJurusSessionProgressHistory).values({
      progressId: saved.id, athleteId, jurusId, sessionNo, venueId,
      action: completed ? "COMPLETED" : "UNCOMPLETED", completedAt: saved.completedAt, recordedBy: user.id, note: saved.note,
    });
    return saved;
  });
  return NextResponse.json({ progress: { ...saved, note: maskCoachNote(saved.note, user.role) } });
}
