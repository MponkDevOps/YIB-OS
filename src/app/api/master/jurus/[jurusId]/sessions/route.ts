import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { masterJurus, masterJurusSessions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { canWriteMasterJurus } from "@/lib/jurus-sessions";

const schema = z.object({ sessionNo: z.coerce.number().int().min(1).max(200), title: z.string().trim().max(160).nullable().optional() });

export async function GET(_req: NextRequest, ctx: { params: Promise<{ jurusId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role === "ortu_atlet" || user.role === "atlet") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { jurusId } = await ctx.params;
  const db = getDb();
  const sessions = await db.select().from(masterJurusSessions).where(eq(masterJurusSessions.jurusId, jurusId)).orderBy(asc(masterJurusSessions.sessionNo));
  return NextResponse.json({ jurusId, totalSessions: sessions.length, sessions });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ jurusId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canWriteMasterJurus(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { jurusId } = await ctx.params;
  const db = getDb();
  const jurus = await db.select({ id: masterJurus.id }).from(masterJurus).where(eq(masterJurus.id, jurusId)).limit(1);
  if (!jurus.length) return NextResponse.json({ error: "Jurus tidak ditemukan" }, { status: 404 });
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
  const existing = await db.select({ id: masterJurusSessions.id }).from(masterJurusSessions)
    .where(and(eq(masterJurusSessions.jurusId, jurusId), eq(masterJurusSessions.sessionNo, parsed.data.sessionNo))).limit(1);
  const row = existing.length
    ? (await db.update(masterJurusSessions).set({ title: parsed.data.title ?? null, updatedAt: new Date() }).where(eq(masterJurusSessions.id, existing[0].id)).returning())[0]
    : (await db.insert(masterJurusSessions).values({ jurusId, sessionNo: parsed.data.sessionNo, title: parsed.data.title ?? null, createdBy: user.id }).returning())[0];
  return NextResponse.json({ session: row }, { status: 201 });
}
