import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { masterJurus, masterJurusSessions, studentJurusSessionProgress, studentJurusSessionProgressHistory, trainingVenues } from "@/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { canWriteProgress, computeJurusMasteryOverview, isCoachNoteMaskedRole, maskCoachNote, VALID_VENUE_CODES, type VenueCode } from "@/lib/jurus-sessions";
import { findAthletes } from "@/lib/athletes";
import { MASTERY_READ_ROLES } from "@/lib/mastery";
import { scopedVenues } from "@/lib/venues";
import { JurusMasteryClient } from "@/components/curriculum/jurus-mastery-client";

export const dynamic = "force-dynamic";

export default async function JurusMasteryPage(props: { searchParams: Promise<{ athleteId?: string; venueCode?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!MASTERY_READ_ROLES.includes(user.role)) notFound();
  const sp = await props.searchParams;
  const db = getDb();

  const venues = await db.select({ id: trainingVenues.id, code: trainingVenues.code }).from(trainingVenues);
  const codeById = new Map(venues.map((v) => [v.id, v.code as VenueCode]));
  const hideCoachNotes = isCoachNoteMaskedRole(user.role);

  // Scope + penempatan aktif (athleteVenueAssignments) ditegakkan findAthletes.
  const [list, scoped] = await Promise.all([findAthletes(user, undefined, 500), scopedVenues(user)]);
  const athleteOptions = list.map((a) => ({
    id: a.athlete_id, fullName: a.full_name,
    venueCodes: a.venue_ids.flatMap((id) => codeById.get(id) ?? []),
  }));
  const venueOptions = VALID_VENUE_CODES.filter((c) => scoped.some((v) => v.code === c));

  const selectedAthleteId = sp.athleteId && athleteOptions.some((a) => a.id === sp.athleteId) ? sp.athleteId : athleteOptions[0]?.id ?? "";
  const upperVenue = sp.venueCode?.toUpperCase();
  const initialVenueCode: VenueCode | "ALL" = upperVenue && venueOptions.includes(upperVenue as VenueCode) ? (upperVenue as VenueCode) : "ALL";

  const jurusMeta = await db.select({ id: masterJurus.id, code: masterJurus.code, name: masterJurus.name }).from(masterJurus);
  const sessionDefs = await db.select({ jurusId: masterJurusSessions.jurusId, sessionNo: masterJurusSessions.sessionNo, title: masterJurusSessions.title }).from(masterJurusSessions).orderBy(asc(masterJurusSessions.sessionNo));
  const progressRows = selectedAthleteId ? await db.select().from(studentJurusSessionProgress).where(eq(studentJurusSessionProgress.athleteId, selectedAthleteId)) : [];
  const historyRows = selectedAthleteId ? await db.select().from(studentJurusSessionProgressHistory).where(eq(studentJurusSessionProgressHistory.athleteId, selectedAthleteId)).orderBy(desc(studentJurusSessionProgressHistory.createdAt)).limit(50) : [];

  const overview = computeJurusMasteryOverview({ definitions: sessionDefs, progressRows, jurusMeta });

  return (
    <div className="max-w-6xl space-y-4">
      <Link href="/evaluasi" className="underline">Kembali ke Evaluasi</Link>
      <JurusMasteryClient
        canWrite={canWriteProgress(user.role)}
        hideCoachNotes={hideCoachNotes}
        athletes={athleteOptions}
        venueOptions={venueOptions}
        initialAthleteId={selectedAthleteId}
        initialVenueCode={initialVenueCode}
        sessionDefs={sessionDefs}
        initialOverview={overview}
        initialProgress={progressRows.map((p) => ({ id: p.id, athleteId: p.athleteId, jurusId: p.jurusId, sessionNo: p.sessionNo, venueId: p.venueId, venueCode: codeById.get(p.venueId) ?? null, completedAt: p.completedAt ? p.completedAt.toISOString() : null, note: maskCoachNote(p.note, user.role) }))}
        initialHistory={historyRows.map((h) => ({ id: h.id, athleteId: h.athleteId, jurusId: h.jurusId, sessionNo: h.sessionNo, venueId: h.venueId, venueCode: codeById.get(h.venueId) ?? null, action: h.action, completedAt: h.completedAt ? h.completedAt.toISOString() : null, note: maskCoachNote(h.note, user.role), createdAt: h.createdAt.toISOString() }))}
      />
    </div>
  );
}
