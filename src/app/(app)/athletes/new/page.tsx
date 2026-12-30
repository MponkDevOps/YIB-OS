import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ATHLETE_ADMIN_ROLES, ATHLETE_CREATE_ROLES } from "@/lib/athletes";
import { getSessionUser } from "@/lib/auth/session";
import { scopedVenues } from "@/lib/venues";
import AthleteForm from "./athlete-form";

export const dynamic = "force-dynamic";

export default async function NewAthletePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!ATHLETE_CREATE_ROLES.includes(user.role)) notFound();
  const full = ATHLETE_ADMIN_ROLES.includes(user.role);
  const venues = await scopedVenues(user);

  return (
    <div className="max-w-md">
      <Link href="/athletes" className="underline">Kembali ke daftar atlet</Link>
      <h1 className="mt-4 text-2xl font-semibold">{full ? "Tambah atlet" : "Daftar cepat atlet"}</h1>
      {!full && <p className="mt-1">Data dasar dulu. Admin cabang akan melengkapi profilnya.</p>}
      {venues.length
        ? <AthleteForm full={full} venues={venues} />
        : <p className="mt-4">Akun ini belum punya cabang aktif. Hubungi admin.</p>}
    </div>
  );
}
