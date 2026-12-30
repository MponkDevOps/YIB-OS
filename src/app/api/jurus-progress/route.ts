import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
const db = getDb();
import { athleteVenueAssignments, athletes, masterJurus, masterJurusSessions, studentJurusSessionProgress, studentJurusSessionProgressHistory, trainingVenues, userVenueScopes } from "@/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { canWriteProgress, computeJurusMasteryOverview, hasGlobalVenueAccess, maskCoachNote, VALID_VENUE_CODES, type VenueCode } from "@/lib/jurus-sessions";

const postSchema = z.object({
  athleteId: z.string().uuid(), jurusId: z.string().uuid(), sessionNo: z.coerce.number().int().min(1).max(200),
  venueCode: z.enum(["HSOLEH", "TAMINI"]).optional(), completed: z.boolean(), note: z.string().trim().max(1000).nullable().optional(),
});

async function getVenueScope(user: { id: string; role: string }) {
  const venues = await db.select({ id: trainingVenues.id, code: trainingVenues.code }).from(trainingVenues).where(inArray(trainingVenues.code, [...VALID_VENUE_CODES]));
  const codeById = new Map(venues.map((v) => [v.id, v.code as VenueCode]));
  const idByCode = new Map(venues.map((v) => [v.code as VenueCode, v.id]));
  if (hasGlobalVenueAccess(user.role)) return { global: true, ids: venues.map((v) => v.id), codeById, idByCode };
  const scopes = await db.select({ venueId: userVenueScopes.venueId }).from(userVenueScopes).where(eq(userVenueScopes.userId, user.id));
  return { global: false, ids: scopes.map((s) => s.venueId), codeById, idByCode };
}

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const athleteId = new URL(req.url).searchParams.get("athleteId");
  if (!athleteId) return NextResponse.json({ error: "athleteId wajib" }, { status: 400 });
  const scope = await getVenueScope(user);
  const rows = await db.select().from(studentJurusSessionProgress).where(eq(studentJurusSessionProgress.athleteId, athleteId));
  const defs = await db.select({ jurusId: masterJurusSessions.jurusId, sessionNo: masterJurusSessions.sessionNo }).from(masterJurusSessions);
  const meta = await db.select({ id: masterJurus.id, code: masterJurus.code, name: masterJurus.name }).from(masterJurus);
  const history = await db.select().from(studentJurusSessionProgressHistory).where(eq(studentJurusSessionProgressHistory.athleteId, athleteId)).orderBy(desc(studentJurusSessionProgressHistory.createdAt)).limit(50);
  return NextResponse.json({
    overview: computeJurusMasteryOverview({ definitions: defs, progressRows: rows, jurusMeta: meta }),
    progress: rows.map((r) => ({ ...r, venueCode: scope.codeById.get(r.venueId) ?? null, note: maskCoachNote(r.note, user.role) })),
    history: history.map((h) => ({ ...h, venueCode: scope.codeById.get(h.venueId) ?? null, note: maskCoachNote(h.note, user.role) })),
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canWriteProgress(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = postSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
  const { athleteId, jurusId, sessionNo, venueCode, completed, note } = parsed.data;
  const scope = await getVenueScope(user);
  const ath = await db.select({ id: athletes.id }).from(athletes).where(eq(athletes.id, athleteId)).limit(1);
  if (!ath.length) return NextResponse.json({ error: "Atlet tidak ditemukan" }, { status: 404 });
  const assign = await db.select({ venueId: athleteVenueAssignments.venueId }).from(athleteVenueAssignments).where(eq(athleteVenueAssignments.athleteId, athleteId)).limit(1);
  const venueId = (venueCode ? scope.idByCode.get(venueCode) : undefined) ?? assign[0]?.venueId;
  if (!venueId) return NextResponse.json({ error: "Venue atlet tidak ditemukan" }, { status: 400 });
  if (!scope.global && !scope.ids.includes(venueId)) return NextResponse.json({ error: "Forbidden venue" }, { status: 403 });
  const def = await db.select({ id: masterJurusSessions.id }).from(masterJurusSessions).where(and(eq(masterJurusSessions.jurusId, jurusId), eq(masterJurusSessions.sessionNo, sessionNo))).limit(1);
  if (!def.length) return NextResponse.json({ error: "Sesi belum terdaftar di master" }, { status: 400 });
  const existing = await db.select().from(studentJurusSessionProgress).where(and(eq(studentJurusSessionProgress.athleteId, athleteId), eq(studentJurusSessionProgress.jurusId, jurusId), eq(studentJurusSessionProgress.sessionNo, sessionNo))).limit(1);
  const now = new Date();
  const saved = existing.length
    ? (await db.update(studentJurusSessionProgress).set({ venueId, completedAt: completed ? existing[0].completedAt ?? now : null, recordedBy: user.id, note: note ?? existing[0].note ?? null, updatedAt: now }).where(eq(studentJurusSessionProgress.id, existing[0].id)).returning())[0]
    : (await db.insert(studentJurusSessionProgress).values({ athleteId, jurusId, sessionNo, venueId, completedAt: completed ? now : null, recordedBy: user.id, note: note ?? null }).returning())[0];
  await db.insert(studentJurusSessionProgressHistory).values({
    progressId: saved.id, athleteId, jurusId, sessionNo, venueId,
    action: completed ? "COMPLETED" : "UNCOMPLETED", completedAt: saved.completedAt, recordedBy: user.id, note: saved.note,
  });
  return NextResponse.json({ progress: { ...saved, note: maskCoachNote(saved.note, user.role) } });
}
