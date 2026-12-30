import { handleError, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { addPayment, INVOICE_ROLES } from "@/lib/invoices";

export async function POST(request: Request, { params }: { params: Promise<{ invoiceId: string }> }) {
  try {
    const user = await requireRole(...INVOICE_ROLES);
    const body = await readJson(request, ["amount", "method", "paid_on", "reference", "note", "request_id"]);
    const { created, data } = await addPayment(user, (await params).invoiceId, body);
    return Response.json({ data }, { status: created ? 201 : 200 });
  } catch (error) {
    return handleError(error);
  }
}
