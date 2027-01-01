import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { staffProfiles } from "@/db/schema";
import { handleError } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { ALL_SCOPE_ROLES } from "@/lib/auth/roles";
import { readBody } from "@/lib/body";
import { loadStaff } from "@/lib/staff";

type Context = { params: Promise<{ userId: string }> };
const text = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const schema = z.strictObject({
  nik_ktp: z.string().trim().regex(/^(\d{16})?$/).transform((v) => v || null),
  phone: text(30), address: text(500), bank_name: text(80),
  bank_account_no: z.string().trim().regex(/^[0-9 .-]{0,40}$/).transform((v) => v || null),
  bank_account_holder: text(120), notes: text(1000),
});
const noStore = { "Cache-Control": "private, no-store" };

// Data penggajian: hanya superadmin & admin_all, untuk ketiga method.
async function target({ params }: Context) {
  await requireRole(...ALL_SCOPE_ROLES);
  return (await loadStaff((await params).userId)).id;
}

export async function GET(_request: Request, context: Context) {
  try {
    const userId = await target(context);
    const [p] = await getDb().select().from(staffProfiles).where(eq(staffProfiles.userId, userId));
    const data = p ? {
      nik_ktp: p.nikKtp, phone: p.phone, address: p.address, bank_name: p.bankName,
      bank_account_no: p.bankAccountNo, bank_account_holder: p.bankAccountHolder, notes: p.notes,
    } : null;
    return Response.json({ data }, { headers: noStore });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: Request, context: Context) {
  try {
    const userId = await target(context);
    const b = await readBody(request, schema);
    const values = {
      nikKtp: b.nik_ktp, phone: b.phone, address: b.address, bankName: b.bank_name,
      bankAccountNo: b.bank_account_no, bankAccountHolder: b.bank_account_holder, notes: b.notes, updatedAt: new Date(),
    };
    await getDb().insert(staffProfiles).values({ userId, ...values })
      .onConflictDoUpdate({ target: staffProfiles.userId, set: values });
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const userId = await target(context);
    await getDb().delete(staffProfiles).where(eq(staffProfiles.userId, userId));
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}
