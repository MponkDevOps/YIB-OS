import { asc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { masterJurus, masterJurusSessions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { canWriteMasterJurus } from "@/lib/jurus-sessions";
import { JurusSessionsManager } from "@/components/curriculum/jurus-sessions-manager";

export const dynamic = "force-dynamic";

export default async function JurusSessionsPage(props: { params: Promise<{ jurusId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "ortu_atlet" || user.role === "atlet") redirect("/curriculum/mastery");
  const { jurusId } = await props.params;
  const db = getDb();
  const rows = await db.select({ id: masterJurus.id, code: masterJurus.code, name: masterJurus.name }).from(masterJurus).where(eq(masterJurus.id, jurusId)).limit(1);
  if (!rows.length) notFound();
  const sessions = await db.select({ id: masterJurusSessions.id, jurusId: masterJurusSessions.jurusId, sessionNo: masterJurusSessions.sessionNo, title: masterJurusSessions.title })
    .from(masterJurusSessions).where(eq(masterJurusSessions.jurusId, jurusId)).orderBy(asc(masterJurusSessions.sessionNo));
  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <JurusSessionsManager jurusId={rows[0].id} jurusCode={rows[0].code} jurusName={rows[0].name} canEdit={canWriteMasterJurus(user.role)} initialSessions={sessions} />
    </main>
  );
}
