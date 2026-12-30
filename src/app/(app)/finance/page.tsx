import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { invoiceStatus } from "@/db/schema";
import { UUID_RE } from "@/lib/api";
import { getSessionUser } from "@/lib/auth/session";
import { INVOICE_ROLES, listInvoices, STATUS_LABEL } from "@/lib/invoices";
import { rupiah } from "@/lib/money";
import { scopedVenues } from "@/lib/venues";

export const dynamic = "force-dynamic";
const PAGE = 50;

type Props = { searchParams: Promise<{ venue_id?: string; status?: string; page?: string }> };

export default async function FinancePage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!INVOICE_ROLES.includes(user.role)) notFound();
  const { venue_id: venueId, status, page: rawPage } = await searchParams;
  const page = Math.max(Math.trunc(Number(rawPage)) || 1, 1);
  const venues = await scopedVenues(user);
  if (venueId && (!UUID_RE.test(venueId) || !venues.some((v) => v.id === venueId))) notFound();
  if (status && !(invoiceStatus.enumValues as string[]).includes(status)) notFound();
  const rows = await listInvoices(user, { venueId, status }, PAGE + 1, (page - 1) * PAGE);
  const href = (p: number) => ({
    pathname: "/finance", query: { ...(venueId && { venue_id: venueId }), ...(status && { status }), page: p },
  });

  return (
    <div className="max-w-5xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Keuangan</h1>
        <Link href="/finance/new" className="rounded bg-red-800 px-4 py-2 text-white">Buat tagihan</Link>
      </div>
      <form className="mt-4 flex flex-wrap gap-2">
        <select name="venue_id" defaultValue={venueId ?? ""} aria-label="Cabang" className="rounded border bg-transparent p-2">
          <option value="">Semua cabang</option>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className="rounded border bg-transparent p-2">
          <option value="">Semua status</option>
          {invoiceStatus.enumValues.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <button className="rounded border px-3">Tampilkan</button>
      </form>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-left">
          <thead>
            <tr className="border-b">
              {["Nomor", "Atlet", "Cabang", "Total", "Sisa", "Status"].map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, PAGE).map((r) => (
              <tr key={r.id} className="border-b">
                <td className="py-2 pr-4"><Link href={`/finance/${r.id}`} className="underline">{r.invoice_number}</Link></td>
                <td className="py-2 pr-4">{r.athlete_name}</td>
                <td className="py-2 pr-4">{r.venue_name}</td>
                <td className="py-2 pr-4">{rupiah(r.total_amount)}</td>
                <td className="py-2 pr-4">{r.status === "void" ? "-" : rupiah(r.total_amount - r.paid_amount)}</td>
                <td className="py-2 pr-4">{r.locked_at && <span aria-hidden>🔒 </span>}{STATUS_LABEL[r.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="mt-4">Belum ada tagihan untuk filter ini.</p>}
      <nav className="mt-4 flex gap-4 underline">
        {page > 1 && <Link href={href(page - 1)}>Sebelumnya</Link>}
        {rows.length > PAGE && <Link href={href(page + 1)}>Berikutnya</Link>}
      </nav>
    </div>
  );
}
