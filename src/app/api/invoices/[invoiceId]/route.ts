import { handleError, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth/guard";
import { changeStatus, getInvoice, INVOICE_ROLES } from "@/lib/invoices";

type Context = { params: Promise<{ invoiceId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const user = await requireRole(...INVOICE_ROLES);
    return Response.json({ data: await getInvoice(user, (await params).invoiceId) });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await requireRole(...INVOICE_ROLES);
    const { action } = await readJson(request, ["action"]);
    return Response.json({ data: await changeStatus(user, (await params).invoiceId, action) });
  } catch (error) {
    return handleError(error);
  }
}
