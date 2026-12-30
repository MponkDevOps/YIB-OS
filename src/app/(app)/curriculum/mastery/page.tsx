import { asc, desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { athleteUserLinks, athleteVenueAssignments, athletes, masterJurus, masterJurusSessions, studentJurusSessionProgress, studentJurusSessionProgressHistory, trainingVenues, userVenueScopes } from "@/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { canWriteProgress, computeJurusMasteryOverview, hasGlobalVenueAccess, isCoachNoteMaskedRole, maskCoachNote, VALID_VENUE_CODES, type VenueCode } from "@/lib/jurus-sessions";
import { JurusMasteryClient } from "@/components/curriculum/jurus-mastery-client";

export const dynamic = "force-dynamic";

export default async function CurriculumMasteryPage(props: { searchParams: Promise<{ athleteId?: string; venueCode?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const sp = await props.searchParams;
  const db = getDb();

  const venues = await db.select({ id: trainingVenues.id, code: trainingVenues.code }).from(trainingVenues).where(inArray(trainingVenues.code, [...VALID_VENUE_CODES]));
  const codeById = new Map(venues.map((v) => [v.id, v.code as VenueCode]));
  const hideCoachNotes = isCoachNoteMaskedRole(user.role);

  const assigns = await db.select({ athleteId: athleteVenueAssignments.athleteId, venueId: athleteVenueAssignments.venueId }).from(athleteVenueAssignments);
  const venueByAthlete = new Map(assigns.map((a) => [a.athleteId, a.venueId]));

  let rawAthletes: Array<{ id: string; fullName: string }> = [];
  if (hideCoachNotes) {
    const links = await db.select({ athleteId: athleteUserLinks.athleteId }).from(athleteUserLinks).where(eq(athleteUserLinks.userId, user.id));
    const ids = links.map((l) => l.athleteId);
    if (ids.length) rawAthletes = await db.select({ id: athletes.id, fullName: athletes.fullName }).from(athletes).where(inArray(athletes.id, ids));
  } else if (hasGlobalVenueAccess(user.role)) {
    rawAthletes = await db.select({ id: athletes.id, fullName: athletes.fullName }).from(athletes).orderBy(asc(athletes.fullName));
  } else {
    const scopes = await db.select({ venueId: userVenueScopes.venueId }).from(userVenueScopes).where(eq(userVenueScopes.userId, user.id));
    const allowed = new Set(scopes.map((s) => s.venueId));
    const all = await db.select({ id: athletes.id, fullName: athletes.fullName }).from(athletes).orderBy(asc(athletes.fullName));
    rawAthletes = all.filter((a) => { const v = venueByAthlete.get(a.id); return v ? allowed.has(v) : false; });
  }

  const athleteOptions = rawAthletes.map((a) => {
    const vId = venueByAthlete.get(a.id) ?? "";
    return { id: a.id, fullName: a.fullName, venueId: vId, venueCode: codeById.get(vId) ?? null };
  });

  const selectedAthleteId = sp.athleteId && athleteOptions.some((a) => a.id === sp.athleteId) ? sp.athleteId : athleteOptions[0]?.id ?? "";
  const upperVenue = sp.venueCode?.toUpperCase();
  const initialVenueCode: VenueCode | "ALL" = upperVenue && VALID_VENUE_CODES.includes(upperVenue as VenueCode) ? (upperVenue as VenueCode) : "ALL";

  const jurusMeta = await db.select({ id: masterJurus.id, code: masterJurus.code, name: masterJurus.name }).from(masterJurus);
  const sessionDefs = await db.select({ jurusId: masterJurusSessions.jurusId, sessionNo: masterJurusSessions.sessionNo, title: masterJurusSessions.title }).from(masterJurusSessions).orderBy(asc(masterJurusSessions.sessionNo));
  const progressRows = selectedAthleteId ? await db.select().from(studentJurusSessionProgress).where(eq(studentJurusSessionProgress.athleteId, selectedAthleteId)) : [];
  const historyRows = selectedAthleteId ? await db.select().from(studentJurusSessionProgressHistory).where(eq(studentJurusSessionProgressHistory.athleteId, selectedAthleteId)).orderBy(desc(studentJurusSessionProgressHistory.createdAt)).limit(50) : [];

  const overview = computeJurusMasteryOverview({ definitions: sessionDefs, progressRows, jurusMeta });

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <JurusMasteryClient
        role={user.role}
        canWrite={canWriteProgress(user.role)}
        hideCoachNotes={hideCoachNotes}
        athletes={athleteOptions}
        initialAthleteId={selectedAthleteId}
        initialVenueCode={initialVenueCode}
        sessionDefs={sessionDefs}
        initialOverview={overview}
        initialProgress={progressRows.map((p) => ({ id: p.id, athleteId: p.athleteId, jurusId: p.jurusId, sessionNo: p.sessionNo, venueId: p.venueId, venueCode: codeById.get(p.venueId) ?? null, completedAt: p.completedAt ? p.completedAt.toISOString() : null, note: maskCoachNote(p.note, user.role) }))}
        initialHistory={historyRows.map((h) => ({ id: h.id, athleteId: h.athleteId, jurusId: h.jurusId, sessionNo: h.sessionNo, venueId: h.venueId, venueCode: codeById.get(h.venueId) ?? null, action: h.action, completedAt: h.completedAt ? h.completedAt.toISOString() : null, note: maskCoachNote(h.note, user.role), createdAt: h.createdAt.toISOString() }))}
      />
    </main>
  );
}
