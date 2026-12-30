import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { masterJibengong, masterJurus } from "@/db/schema";
import { UUID_RE } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { jurusJibengong, MASTER_VERIFY_ROLES, MASTER_WRITE_ROLES } from "@/lib/master";
import { isOwnRole } from "@/lib/mastery";
import { MappingForm, VerifyButton } from "../../forms";

export const dynamic = "force-dynamic";

export default async function JurusPage({ params }: { params: Promise<{ jurusId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { jurusId } = await params;
  if (isOwnRole(user.role) || !UUID_RE.test(jurusId)) notFound();
  const db = getDb();
  const [jurus] = await db.select().from(masterJurus).where(eq(masterJurus.id, jurusId));
  if (!jurus) notFound();
  const canWrite = MASTER_WRITE_ROLES.includes(user.role);
  const canVerify = MASTER_VERIFY_ROLES.includes(user.role);
  const [mapped, all] = await Promise.all([
    jurusJibengong(jurus.id),
    canWrite ? db.select().from(masterJibengong).orderBy(asc(masterJibengong.sortOrder), asc(masterJibengong.code)) : [],
  ]);
  const mappingVerified = mapped.length > 0 && mapped.every((m) => m.verificationStatus === "verified");

  return (
    <div className="max-w-3xl">
      <Link href="/curriculum" className="underline">Kembali ke kurikulum</Link>
      <h1 className="mt-4 text-2xl font-semibold">{jurus.name}</h1>
      <p>{jurus.code}, {jurus.category}{jurus.level && `, level ${jurus.level}`}</p>
      <p className="mt-2">Jurus: {jurus.verificationStatus === "verified" ? "terverifikasi" : "draft"}</p>
      {canVerify && <VerifyButton url={`/api/master/jurus/${jurus.id}/verify`} method="POST" verified={jurus.verificationStatus === "verified"} />}

      <h2 className="mt-6 text-lg font-semibold">JibenGong terkait</h2>
      {!mapped.length && <p className="mt-2">Belum ada mapping.</p>}
      <ul>
        {mapped.map((m) => (
          <li key={m.jibengongId} className="border-b py-2">
            {m.name} <span className="text-sm">{m.code}, {m.verificationStatus === "verified" ? "terverifikasi" : "draft"}</span>
          </li>
        ))}
      </ul>
      {canVerify && mapped.length > 0 && (
        <p className="mt-2">Mapping: <VerifyButton url={`/api/master/jurus/${jurus.id}/jibengong`} method="PATCH" verified={mappingVerified} /></p>
      )}
      {canWrite && (
        <>
          <h2 className="mt-6 text-lg font-semibold">Ubah mapping</h2>
          <MappingForm key={mapped.map((m) => m.jibengongId).join()} jurusId={jurus.id}
            items={all.map(({ id, code, name }) => ({ id, code, name }))} selected={mapped.map((m) => m.jibengongId)} />
        </>
      )}
    </div>
  );
}
