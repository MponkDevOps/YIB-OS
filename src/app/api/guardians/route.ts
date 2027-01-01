import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { athleteUserLinks as links, userCredentials, users } from "@/db/schema";
import { ApiError, handleError, uuidOr404 } from "@/lib/api";
import { ATHLETE_ADMIN_ROLES, requireManagedAthlete, rethrowDuplicate } from "@/lib/athletes";
import { hashPassword } from "@/lib/auth/password";
import { requireRole } from "@/lib/auth/guard";
import { readBody } from "@/lib/body";
import { staffFields } from "@/lib/staff";

export async function GET(request: Request) {
  try {
    const user = await requireRole(...ATHLETE_ADMIN_ROLES);
    const athleteId = uuidOr404(new URL(request.url).searchParams.get("athlete_id"));
    await requireManagedAthlete(user, athleteId);
    const data = await getDb().select({ user_id: users.id, full_name: users.fullName, email: users.email })
      .from(links).innerJoin(users, eq(users.id, links.userId))
      .where(and(eq(links.athleteId, athleteId), eq(links.relation, "guardian")));
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

const schema = z.strictObject({
  email: staffFields.email,
  full_name: staffFields.full_name.optional(),
  password: staffFields.password.optional(),
  athlete_ids: z.array(z.uuid()).min(1).max(20),
});

/** Email ortu sudah ada: cukup ditautkan (password tidak pernah diubah). Belum ada: dibuat. */
export async function POST(request: Request) {
  try {
    const user = await requireRole(...ATHLETE_ADMIN_ROLES);
    const body = await readBody(request, schema);
    const ids = [...new Set(body.athlete_ids.map((i) => i.toLowerCase()))];
    for (const athleteId of ids) await requireManagedAthlete(user, athleteId);

    const [existing] = await getDb().select({ id: users.id, role: users.role }).from(users)
      .where(sql`lower(${users.email}) = ${body.email}`);
    if (existing && existing.role !== "ortu_atlet") throw new ApiError(409, "Email sudah dipakai akun lain");
    if (!existing && !(body.full_name && body.password)) {
      throw new ApiError(400, "Akun baru: nama dan password (min. 10 karakter) wajib diisi");
    }
    const passwordHash = existing ? null : await hashPassword(body.password!);

    const userId = await getDb().transaction(async (tx) => {
      let id = existing?.id;
      if (!id) {
        const [row] = await tx.insert(users).values({ email: body.email, fullName: body.full_name!, role: "ortu_atlet" })
          .returning({ id: users.id });
        id = row.id;
        await tx.insert(userCredentials).values({ userId: id, passwordHash: passwordHash! });
      }
      await tx.insert(links).values(ids.map((athleteId) => ({ athleteId, userId: id, relation: "guardian" as const })))
        .onConflictDoNothing();
      return id;
    }).catch(rethrowDuplicate);
    return Response.json({ data: { user_id: userId, created: !existing } }, { status: existing ? 200 : 201 });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireRole(...ATHLETE_ADMIN_ROLES);
    const body = await readBody(request, z.strictObject({ user_id: z.uuid(), athlete_id: z.uuid() }));
    await requireManagedAthlete(user, body.athlete_id);
    await getDb().delete(links).where(and(eq(links.userId, body.user_id), eq(links.athleteId, body.athlete_id), eq(links.relation, "guardian")));
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}
