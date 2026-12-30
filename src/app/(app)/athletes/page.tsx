import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { athletes, athleteVenueAssignments as ava } from "@/db/schema";
import { ATHLETE_CREATE_ROLES, ATHLETE_READ_ROLES, findAthletes } from "@/lib/athletes";
import { getSessionUser } from "@/lib/auth/session";
import { UUID_RE } from "@/lib/api";
import { scopedVenues } from "@/lib/venues";

export const dynamic = "force-dynamic";
const PAGE = 50;

type Props = { searchParams: Promise<{ venue_id?: string; page?: string }> };

export default async function AthletesPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!ATHLETE_READ_ROLES.includes(user.role)) notFound();
  const { venue_id: venueId, page: rawPage } = await searchParams;
  const page = Math.max(Math.trunc(Number(rawPage)) || 1, 1);
  const venues = await scopedVenues(user);
  // Hanya venue dalam scope yang boleh dipakai sebagai filter.
  if (venueId && (!UUID_RE.test(venueId) || !venues.some((v) => v.id === venueId))) notFound();

  const where = venueId
    ? inArray(athletes.id, getDb().select({ id: ava.athleteId }).from(ava)
        .where(and(isNull(ava.endDate), eq(ava.venueId, venueId))))
    : undefined;
  // Tabel sengaja tidak menampilkan nik / medical_notes.
  const rows = await findAthletes(user, where, PAGE + 1, (page - 1) * PAGE);
  const href = (p: number) => ({ pathname: "/athletes", query: { ...(venueId && { venue_id: venueId }), page: p } });

  return (
    <div className="max-w-3xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Atlet</h1>
        {ATHLETE_CREATE_ROLES.includes(user.role) && (
          <Link href="/athletes/new" className="rounded bg-red-800 px-4 py-2 text-white">Tambah atlet</Link>
        )}
      </div>

      {venues.length > 1 && (
        <form className="mt-4 flex gap-2">
          <select name="venue_id" defaultValue={venueId ?? ""} aria-label="Cabang" className="rounded border bg-transparent p-2">
            <option value="">Semua cabang</option>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <button className="rounded border px-3">Tampilkan</button>
        </form>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="py-2 pr-4">Kode</th><th className="py-2 pr-4">Nama</th>
              <th className="py-2 pr-4">Tgl lahir</th><th className="py-2">Profil</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, PAGE).map((a) => (
              <tr key={a.athlete_id} className="border-b">
                <td className="py-2 pr-4 whitespace-nowrap">{a.athlete_code}</td>
                <td className="py-2 pr-4">
                  <Link href={`/athletes/${a.athlete_id}`} className="underline">{a.full_name}</Link>
                  {!a.is_active && " (nonaktif)"}
                </td>
                <td className="py-2 pr-4 whitespace-nowrap">{a.birth_date ?? "Belum diisi"}</td>
                <td className="py-2">{a.profile_status === "complete" ? "Lengkap" : "Belum lengkap"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="mt-4">Belum ada atlet untuk ditampilkan.</p>}
      <nav className="mt-4 flex gap-4 underline">
        {page > 1 && <Link href={href(page - 1)}>Sebelumnya</Link>}
        {rows.length > PAGE && <Link href={href(page + 1)}>Berikutnya</Link>}
      </nav>
    </div>
  );
}
