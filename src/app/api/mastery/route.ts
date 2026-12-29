import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  athletes, athleteVenueAssignments as ava, masterJibengong,
  studentJibengongMastery as sjm, studentJibengongMasteryHistory as hist,
} from "@/db/schema";
import { ApiError, handleError, notFound, readJson, uuidOr404 } from "@/lib/api";
import { athleteScope } from "@/lib/athletes";
import { requireRole } from "@/lib/auth/guard";
import type { SessionUser } from "@/lib/auth/session";
import { MASTERY_READ_ROLES, MASTERY_WRITE_ROLES, assertAthleteAtVenue, isOwnRole, readVenueId } from "@/lib/mastery";

const FIELDS = ["venue_id", "athlete_id", "jibengong_id", "mastery_level", "note"];

/**
 * ?venue_id (wajib) &athlete_id &jibengong_id &history=1 &limit &offset
 * venue_id = venue penempatan aktif atlet. venue_id di baris = tempat dinilai.
 */
export async function GET(request: Request) {
  try {
    const user = await requireRole(...MASTERY_READ_ROLES);
    const q = new URL(request.url).searchParams;
    if (!q.get("venue_id")) throw new ApiError(400, "venue_id wajib diisi");
    const venueId = readVenueId(user, q.get("venue_id"));
    const athleteId = q.has("athlete_id") ? uuidOr404(q.get("athlete_id")) : null;
    const jibengongId = q.has("jibengong_id") ? uuidOr404(q.get("jibengong_id")) : null;
    const history = q.get("history") === "1";
    if ((history || isOwnRole(user.role)) && !athleteId) throw new ApiError(400, "athlete_id wajib diisi");
    if (athleteId) await assertAthleteAtVenue(user, athleteId, venueId);
    const limit = Math.min(Math.max(Math.trunc(Number(q.get("limit"))) || 100, 1), 500);
    const offset = Math.max(Math.trunc(Number(q.get("offset"))) || 0, 0);

    const db = getDb();
    const table = history ? hist : sjm;
    const data = await db.select({
      athlete_id: table.athleteId, jibengong_id: table.jibengongId, venue_id: table.venueId,
      jibengong_code: masterJibengong.code, jibengong_name: masterJibengong.name,
      jibengong_status: masterJibengong.verificationStatus,
      mastery_level: table.masteryLevel, assessed_by: table.assessedBy, assessed_at: table.assessedAt,
      // catatan pelatih tidak dibuka untuk ortu/atlet
      ...(!isOwnRole(user.role) && { note: table.note }),
    }).from(table)
      .innerJoin(masterJibengong, eq(masterJibengong.id, table.jibengongId))
      .where(and(
        inArray(table.athleteId, db.select({ id: athletes.id }).from(athletes)
          .innerJoin(ava, and(eq(ava.athleteId, athletes.id), eq(ava.venueId, venueId), isNull(ava.endDate)))
          .where(athleteScope(user))),
        athleteId ? eq(table.athleteId, athleteId) : undefined,
        jibengongId ? eq(table.jibengongId, jibengongId) : undefined,
      ))
      .orderBy(...(history ? [desc(table.assessedAt)] : [asc(table.athleteId), asc(masterJibengong.sortOrder)]), asc(table.id))
      .limit(limit).offset(offset);
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

/** POST = penilaian pertama, PATCH = penilaian ulang. assessed_by selalu dari sesi. */
async function assess(request: Request, mode: "create" | "update") {
  const user: SessionUser = await requireRole(...MASTERY_WRITE_ROLES);
  const body = await readJson(request, FIELDS);
  const venueId = readVenueId(user, body.venue_id);
  const athleteId = uuidOr404(body.athlete_id);
  const jibengongId = uuidOr404(body.jibengong_id);
  const level = body.mastery_level;
  if (typeof level !== "number" || !Number.isInteger(level) || level < 0 || level > 5) {
    throw new ApiError(400, "mastery_level harus bilangan 0-5");
  }
  if (body.note !== undefined && body.note !== null && typeof body.note !== "string") {
    throw new ApiError(400, "note tidak valid");
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) || null : null;

  return getDb().transaction(async (tx) => {
    // Lock atlet (sama dengan pindah cabang) supaya penempatan tidak berubah di tengah penilaian.
    const [athlete] = await tx.select({ isActive: athletes.isActive }).from(athletes)
      .where(eq(athletes.id, athleteId)).for("update");
    const [placed] = await tx.select({ id: ava.id }).from(ava)
      .where(and(eq(ava.athleteId, athleteId), eq(ava.venueId, venueId), isNull(ava.endDate)));
    if (!athlete || !placed) throw notFound();
    if (!athlete.isActive) throw new ApiError(409, "Atlet nonaktif");

    const [jbg] = await tx.select({ isActive: masterJibengong.isActive }).from(masterJibengong)
      .where(eq(masterJibengong.id, jibengongId));
    if (!jbg) throw notFound();
    if (!jbg.isActive) throw new ApiError(409, "Jibengong nonaktif");

    const values = { venueId, masteryLevel: level, assessedBy: user.id, assessedAt: new Date(), note };
    const [row] = mode === "create"
      ? await tx.insert(sjm).values({ ...values, athleteId, jibengongId })
          .onConflictDoNothing({ target: [sjm.athleteId, sjm.jibengongId] }).returning()
      : await tx.update(sjm).set(values)
          .where(and(eq(sjm.athleteId, athleteId), eq(sjm.jibengongId, jibengongId))).returning();
    if (!row) {
      if (mode === "create") throw new ApiError(409, "Sudah pernah dinilai, gunakan PATCH");
      throw notFound();
    }
    return {
      athlete_id: row.athleteId, jibengong_id: row.jibengongId, venue_id: row.venueId,
      mastery_level: row.masteryLevel, assessed_by: row.assessedBy, assessed_at: row.assessedAt, note: row.note,
    };
  });
}

export async function POST(request: Request) {
  try {
    return Response.json({ data: await assess(request, "create") }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    return Response.json({ data: await assess(request, "update") });
  } catch (error) {
    return handleError(error);
  }
}
