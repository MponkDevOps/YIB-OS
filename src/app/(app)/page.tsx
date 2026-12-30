import Link from "next/link";
import { redirect } from "next/navigation";
import { ATHLETE_READ_ROLES } from "@/lib/athletes";
import { getSessionUser } from "@/lib/auth/session";

export default async function Home() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return (
    <>
      <h1 className="text-2xl font-semibold">Beranda</h1>
      {ATHLETE_READ_ROLES.includes(user.role) && (
        <p className="mt-2"><Link href="/athletes" className="underline">Lihat daftar atlet</Link></p>
      )}
    </>
  );
}
