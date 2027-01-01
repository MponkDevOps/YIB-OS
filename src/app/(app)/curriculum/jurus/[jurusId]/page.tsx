import { asc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { masterJurus, masterJurusSessions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { canWriteMasterJurus } from "@/lib/jurus-sessions";
import { MasterActions } from "@/components/curriculum/master-actions";
import { JurusSessionsManager } from "@/components/curriculum/jurus-sessions-manager";

export const dynamic = "force-dynamic";

export default async function JurusSessionsPage(props: { params: Promise<{ jurusId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "ortu_atlet" || user.role === "atlet") redirect("/evaluasi/mastery");
  const { jurusId } = await props.params;
  const db = getDb();
  const rows = await db.select().from(masterJurus).where(eq(masterJurus.id, jurusId)).limit(1);
  if (!rows.length) notFound();
  const sessions = await db.select({ id: masterJurusSessions.id, jurusId: masterJurusSessions.jurusId, sessionNo: masterJurusSessions.sessionNo, title: masterJurusSessions.title })
    .from(masterJurusSessions).where(eq(masterJurusSessions.jurusId, jurusId)).orderBy(asc(masterJurusSessions.sessionNo));
  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm">
          {rows[0].category}{rows[0].level ? `, ${rows[0].level}` : ""}, {rows[0].verificationStatus === "verified" ? "Terverifikasi" : "Draft"}{rows[0].isActive ? "" : ", nonaktif"}
        </span>
        {canWriteMasterJurus(user.role) && <MasterActions kind="jurus" item={rows[0]} redirectTo="/curriculum" />}
      </div>
      <JurusSessionsManager jurusId={rows[0].id} jurusCode={rows[0].code} jurusName={rows[0].name} canEdit={canWriteMasterJurus(user.role)} initialSessions={sessions} />
    </main>
  );
}
