import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, count } from "drizzle-orm";
import { getDb } from "@/db";
import { masterJibengong, masterJurus, masterJurusJibengong } from "@/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { MASTER_READ_ROLES, MASTER_VERIFY_ROLES, MASTER_WRITE_ROLES } from "@/lib/master";
import { isOwnRole } from "@/lib/mastery";
import { MasterActions } from "@/components/curriculum/master-actions";
import { NewJurusForm, VerifyButton } from "./forms";

export const dynamic = "force-dynamic";

export default async function CurriculumPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!MASTER_READ_ROLES.includes(user.role)) notFound();
  if (isOwnRole(user.role)) redirect("/evaluasi");
  const db = getDb();
  const [jurus, jibengong, mappings] = await Promise.all([
    db.select().from(masterJurus).orderBy(asc(masterJurus.code)),
    db.select().from(masterJibengong).orderBy(asc(masterJibengong.sortOrder), asc(masterJibengong.code)),
    db.select({ id: masterJurusJibengong.jibengongId, total: count() }).from(masterJurusJibengong).groupBy(masterJurusJibengong.jibengongId),
  ]);
  const mapped = new Map(mappings.map((m) => [m.id, m.total]));
  const canManage = MASTER_WRITE_ROLES.includes(user.role);
  const canVerify = MASTER_VERIFY_ROLES.includes(user.role);
  const label = (r: { verificationStatus: string; isActive: boolean }) =>
    `${r.verificationStatus === "verified" ? "Terverifikasi" : "Draft"}${r.isActive ? "" : ", nonaktif"}`;

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Kurikulum</h1>
        <Link href="/evaluasi" className="rounded bg-red-800 px-4 py-2 text-white">Evaluasi atlet</Link>
      </div>

      <h2 className="mt-6 text-lg font-semibold">Jurus</h2>
      {!jurus.length && <p className="mt-2">Belum ada jurus.</p>}
      <ul>
        {jurus.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
            <span>
              <Link href={`/curriculum/jurus/${j.id}`} className="underline">{j.name}</Link>
              <span className="text-sm"> {j.code}, {j.category}, {label(j)}</span>
            </span>
            {canManage && <MasterActions kind="jurus" item={j} />}
          </li>
        ))}
      </ul>
      {canManage && <NewJurusForm />}

      <h2 className="mt-8 text-lg font-semibold">JibenGong</h2>
      <ul>
        {jibengong.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
            <span>{g.name}<span className="text-sm"> {g.code}, {g.category}, {label(g)}</span></span>
            <div className="flex flex-wrap items-start gap-2 has-[form]:w-full">
              {canVerify && <VerifyButton url={`/api/master/jibengong/${g.id}/verify`} method="POST" verified={g.verificationStatus === "verified"} />}
              {canManage && <MasterActions kind="jibengong" item={g} mappedCount={mapped.get(g.id)} />}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
