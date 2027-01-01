import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { MASTERY_READ_ROLES } from "@/lib/mastery";

export const dynamic = "force-dynamic";

const OPTIONS = [
  { href: "/evaluasi/jibengong", title: "Evaluasi JibenGong", text: "Penilaian level 0-5 per gerak dasar, beserta riwayatnya." },
  { href: "/evaluasi/mastery", title: "Mastery Jurus", text: "Progres sesi per jurus dan jumlah jurus yang dikuasai." },
];

export default async function EvaluasiPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!MASTERY_READ_ROLES.includes(user.role)) notFound();
  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold">Evaluasi</h1>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <li key={o.href}>
            <Link href={o.href} className="block h-full rounded border p-4 hover:border-red-700">
              <span className="block text-lg font-semibold">{o.title}</span>
              <span className="mt-1 block text-sm">{o.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
