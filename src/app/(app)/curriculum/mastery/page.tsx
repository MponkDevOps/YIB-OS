import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, asc, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { getDb } from "@/db";
import {
  athletes, athleteVenueAssignments as ava, masterJibengong as jbg,
  studentJibengongMastery as sjm, studentJibengongMasteryHistory as hist,
} from "@/db/schema";
import { UUID_RE } from "@/lib/api";
import { findAthletes } from "@/lib/athletes";
import { getSessionUser } from "@/lib/auth/session";
import { isOwnRole, MASTERY_READ_ROLES, MASTERY_WRITE_ROLES } from "@/lib/mastery";
import { scopedVenues } from "@/lib/venues";
import { AssessForm } from "../forms";

export const dynamic = "force-dynamic";
const when = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });

type Props = { searchParams: Promise<{ venue_id?: string; athlete_id?: string }> };

export default async function MasteryPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!MASTERY_READ_ROLES.includes(user.role)) notFound();
  const { venue_id: venueId, athlete_id: athleteId } = await searchParams;
  const own = isOwnRole(user.role);
  const venues = await scopedVenues(user);
  if (venueId && !venues.some((v) => v.id === venueId)) notFound();
  if (athleteId && !UUID_RE.test(athleteId)) notFound();

  const db = getDb();
  // Staf pilih cabang dulu. Ortu/atlet hanya atlet tertaut (athleteScope di findAthletes).
  const list = own || venueId
    ? await findAthletes(user, venueId ? inArray(athletes.id, db.select({ id: ava.athleteId }).from(ava)
        .where(and(eq(ava.venueId, venueId), isNull(ava.endDate)))) : undefined, 500)
    : [];
  const athlete = list.find((a) => a.athlete_id === athleteId);
  if (athleteId && !athlete) notFound();

  const [items, history] = athlete ? await Promise.all([
    db.select({
      id: jbg.id, code: jbg.code, name: jbg.name, isActive: jbg.isActive,
      level: sjm.masteryLevel, at: sjm.assessedAt,
    }).from(jbg)
      .leftJoin(sjm, and(eq(sjm.jibengongId, jbg.id), eq(sjm.athleteId, athlete.athlete_id)))
      .where(or(eq(jbg.isActive, true), isNotNull(sjm.id)))
      .orderBy(asc(jbg.sortOrder), asc(jbg.code)),
    db.select({ id: hist.id, name: jbg.name, level: hist.masteryLevel, at: hist.assessedAt, note: hist.note })
      .from(hist).innerJoin(jbg, eq(jbg.id, hist.jibengongId))
      .where(eq(hist.athleteId, athlete.athlete_id))
      .orderBy(desc(hist.assessedAt)).limit(30),
  ]) : [[], []];
  const canAssess = MASTERY_WRITE_ROLES.includes(user.role) && venueId && athlete?.is_active;
  const select = "rounded border bg-transparent p-2";

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold">{own ? "Progres latihan" : "Evaluasi atlet"}</h1>
      {!own && <Link href="/curriculum" className="underline">Kembali ke kurikulum</Link>}

      {!own && (
        <form className="mt-4 flex flex-wrap gap-2">
          <select name="venue_id" required defaultValue={venueId ?? ""} aria-label="Cabang" className={select}>
            <option value="" disabled>Pilih cabang</option>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <button className="rounded border px-3">Tampilkan atlet</button>
        </form>
      )}
      <ul className="mt-4 flex flex-wrap gap-2">
        {list.map((a) => (
          <li key={a.athlete_id}>
            <Link href={{ pathname: "/curriculum/mastery", query: { ...(venueId && { venue_id: venueId }), athlete_id: a.athlete_id } }}
              aria-current={a === athlete ? "true" : undefined}
              className="block rounded border px-3 py-1 aria-[current=true]:border-red-700 aria-[current=true]:font-semibold">
              {a.full_name}
            </Link>
          </li>
        ))}
      </ul>
      {(own || venueId) && !list.length && <p>Belum ada data atlet.</p>}

      {athlete && (
        <>
          {canAssess && (
            <AssessForm key={athlete.athlete_id} venueId={venueId} athleteId={athlete.athlete_id}
              items={items.filter((i) => i.isActive).map(({ id, code, name, level }) => ({ id, code, name, level }))} />
          )}
          <h2 className="mt-8 text-lg font-semibold">Penguasaan saat ini: {athlete.full_name}</h2>
          <ul>
            {items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 border-b py-2">
                <span>{i.name}</span>
                <span>{i.level === null ? "Belum dinilai" : `${i.level}/5, ${when.format(i.at!)}`}</span>
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-lg font-semibold">Riwayat (30 terakhir)</h2>
          {!history.length && <p className="mt-2">Belum ada penilaian.</p>}
          <ul>
            {history.map((h) => (
              <li key={h.id} className="border-b py-2">
                {when.format(h.at)}: {h.name}, level {h.level}
                {!own && h.note && <div className="whitespace-pre-wrap text-sm">Catatan: {h.note}</div>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
