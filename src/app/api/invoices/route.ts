import { handleError, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { createInvoice, INVOICE_ROLES, listInvoices } from "@/lib/invoices";

export async function GET(request: Request) {
  try {
    const user = await requireRole(...INVOICE_ROLES);
    const q = new URL(request.url).searchParams;
    const limit = Math.min(Math.max(Math.trunc(Number(q.get("limit"))) || 50, 1), 200);
    const offset = Math.max(Math.trunc(Number(q.get("offset"))) || 0, 0);
    const data = await listInvoices(user, { venueId: q.get("venue_id"), status: q.get("status") }, limit, offset);
    return Response.json({ data });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRole(...INVOICE_ROLES);
    const body = await readJson(request, ["venue_id", "athlete_id", "due_date", "items", "status"]);
    return Response.json({ data: await createInvoice(user, body) }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
