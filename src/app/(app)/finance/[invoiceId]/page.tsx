import { notFound, redirect } from "next/navigation";
import type { LineItem } from "@/db/schema";
import { ApiError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { getInvoice, INVOICE_ROLES, STATUS_LABEL } from "@/lib/invoices";
import { rupiah } from "@/lib/money";
import InvoiceActions from "./invoice-actions";

export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!INVOICE_ROLES.includes(user.role)) notFound();
  const inv = await getInvoice(user, (await params).invoiceId).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  // Invoice terkunci ditampilkan dari snapshot, bukan data atlet/cabang saat ini.
  const snap = inv.snapshot as {
    athlete: { name: string; code: string }; venue: { name: string }; line_items: LineItem[];
  } | null;
  const athlete = snap?.athlete ?? { name: inv.athlete_name, code: inv.athlete_code };

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">{inv.invoice_number}</h1>
      <p className="mt-1">{athlete.name} ({athlete.code}), {snap?.venue.name ?? inv.venue_name}</p>
      <p>Terbit {inv.issue_date}, jatuh tempo {inv.due_date ?? "belum diisi"}</p>
      <p className="mt-2 font-semibold">{inv.locked_at && <span aria-hidden>🔒 </span>}{STATUS_LABEL[inv.status]}</p>

      <ul className="mt-4 border-t">
        {(snap?.line_items ?? inv.line_items).map((i, n) => (
          <li key={n} className="flex justify-between gap-4 border-b py-2">
            <span>{i.description} ({i.qty} × {rupiah(i.unit_price)})</span><span>{rupiah(i.qty * i.unit_price)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-right">Total {rupiah(inv.total_amount)}, dibayar {rupiah(inv.paid_amount)}</p>

      {inv.payments.length > 0 && (
        <>
          <h2 className="mt-6 text-lg font-semibold">Riwayat pembayaran</h2>
          <ul>
            {inv.payments.map((p) => (
              <li key={p.id} className="border-b py-2">
                {p.paid_on}: {rupiah(p.amount)} via {p.method}{p.reference && `, ref ${p.reference}`} (dicatat {p.recorded_by})
                {p.note && <div>{p.note}</div>}
              </li>
            ))}
          </ul>
        </>
      )}
      <InvoiceActions key={`${inv.status}-${inv.paid_amount}`} invoiceId={inv.id} status={inv.status}
        remaining={inv.total_amount - inv.paid_amount} />
    </div>
  );
}
