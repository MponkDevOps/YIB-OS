import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { athletes } from "@/db/schema";
import { UUID_RE } from "@/lib/api";
import { athleteHistory } from "@/lib/athlete-history";
import { ATHLETE_ADMIN_ROLES, ATHLETE_READ_ROLES, findAthletes } from "@/lib/athletes";
import { getSessionUser } from "@/lib/auth/session";
import { scopedVenues } from "@/lib/venues";
import AthleteActions from "./athlete-actions";
import { DocumentPanel, EditAthlete, GuardianPanel } from "./core-panels";

export const dynamic = "force-dynamic";

const ACTION: Record<string, string> = {
  primary_venue_changed: "Pindah cabang", activated: "Diaktifkan", deactivated: "Dinonaktifkan",
};
const when = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
});

export default async function AthleteDetailPage({ params }: { params: Promise<{ athleteId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { athleteId } = await params;
  if (!ATHLETE_READ_ROLES.includes(user.role) || !UUID_RE.test(athleteId)) notFound();
  // Scope + pemilihan kolom sensitif ditegakkan di findAthletes.
  const [athlete] = await findAthletes(user, eq(athletes.id, athleteId));
  if (!athlete) notFound();

  // primary_venue_id hanya terisi jika venue utama ada di scope (syarat tulis admin_cabang).
  const canWrite = ATHLETE_ADMIN_ROLES.includes(user.role)
    && (user.role !== "admin_cabang" || athlete.primary_venue_id !== null);
  const [history, venues] = await Promise.all([
    athleteHistory(user, athlete.athlete_id),
    canWrite ? scopedVenues(user) : [],
  ]);

  const fields: [string, string][] = [
    ["Kode", athlete.athlete_code],
    ["Status", athlete.is_active ? "Aktif" : "Nonaktif"],
    ["Profil", athlete.profile_status === "complete" ? "Lengkap" : "Belum lengkap"],
    ["Tanggal lahir", athlete.birth_date ?? "Belum diisi"],
    ["Jenis kelamin", athlete.gender === "L" ? "Laki-laki" : athlete.gender === "P" ? "Perempuan" : "Belum diisi"],
  ];
  fields.push(["Sabuk saat ini", athlete.current_belt ?? "Belum diisi"]);
  // Kolom tidak ada = role tidak berhak. NIK dimask di server, angka penuh tidak masuk HTML.
  if ("nik" in athlete) fields.push(["NIK", athlete.nik ? `************${athlete.nik.slice(-4)}` : "Belum diisi"]);
  if ("medical_notes" in athlete) fields.push(["Catatan medis", athlete.medical_notes ?? "Tidak ada catatan"]);

  return (
    <div className="max-w-3xl">
      <Link href="/athletes" className="underline">Kembali ke daftar atlet</Link>
      <h1 className="mt-4 text-2xl font-semibold">{athlete.full_name}</h1>

      <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
        {fields.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">{value}</dd>
          </div>
        ))}
      </dl>

      {canWrite && (
        <>
          <EditAthlete athlete={{ id: athlete.athlete_id, full_name: athlete.full_name, birth_date: athlete.birth_date,
            gender: athlete.gender, current_belt: athlete.current_belt,
            medical_notes: "medical_notes" in athlete ? athlete.medical_notes ?? null : null }} />
          <DocumentPanel athleteId={athlete.athlete_id} />
          <GuardianPanel athleteId={athlete.athlete_id} />
        </>
      )}

      {canWrite && (
        <AthleteActions athleteId={athlete.athlete_id} isActive={athlete.is_active}
          venues={venues.filter((v) => v.id !== athlete.primary_venue_id)} />
      )}

      <h2 className="mt-8 text-lg font-semibold">Penempatan cabang</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b">
              <th className="py-2 pr-4">Cabang</th><th className="py-2 pr-4">Jenis</th>
              <th className="py-2 pr-4">Mulai</th><th className="py-2">Selesai</th>
            </tr>
          </thead>
          <tbody>
            {history.assignments.map((a) => (
              <tr key={a.id} className="border-b">
                <td className="py-2 pr-4">{a.venue}</td>
                <td className="py-2 pr-4">{a.isPrimary ? "Utama" : "Tambahan"}</td>
                <td className="py-2 pr-4 whitespace-nowrap">{a.startDate}</td>
                <td className="py-2 whitespace-nowrap">{a.endDate ?? "Masih aktif"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-lg font-semibold">Riwayat perubahan</h2>
      {!history.logs.length && <p className="mt-2">Belum ada pindah cabang atau perubahan status.</p>}
      <ul className="mt-2">
        {history.logs.map((l) => (
          <li key={l.id} className="border-b py-2">
            <div>
              {ACTION[l.action] ?? l.action}
              {l.to && `: ${l.from ?? "tanpa cabang"} ke ${l.to}`}
            </div>
            <div className="text-sm">{when.format(l.at)} WIB{l.by && `, oleh ${l.by}`}</div>
            {l.note && <div className="text-sm whitespace-pre-wrap">Catatan: {l.note}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
