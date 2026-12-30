import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { billableAthletes, INVOICE_ROLES } from "@/lib/invoices";
import { scopedVenues } from "@/lib/venues";
import InvoiceForm from "./invoice-form";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ venue_id?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!INVOICE_ROLES.includes(user.role)) notFound();
  const { venue_id: requested } = await searchParams;
  const venues = await scopedVenues(user);
  if (requested && !venues.some((v) => v.id === requested)) notFound();
  const venueId = requested ?? (venues.length === 1 ? venues[0].id : undefined);
  const athletes = venueId ? await billableAthletes(venueId) : [];

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Buat tagihan</h1>
      <form className="mt-4 flex gap-2">
        <select name="venue_id" required defaultValue={venueId ?? ""} aria-label="Cabang" className="rounded border bg-transparent p-2">
          <option value="" disabled>Pilih cabang</option>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <button className="rounded border px-3">Pilih cabang</button>
      </form>
      {venueId && (athletes.length
        ? <InvoiceForm key={venueId} venueId={venueId} athletes={athletes} />
        : <p className="mt-4">Belum ada atlet aktif di cabang ini.</p>)}
    </div>
  );
}
