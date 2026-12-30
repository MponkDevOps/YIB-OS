"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Props = { venueId: string; athletes: { id: string; code: string; name: string }[] };
const input = "mt-1 block w-full rounded border bg-transparent p-2";

export default function InvoiceForm({ venueId, athletes }: Props) {
  const router = useRouter();
  const [rows, setRows] = useState([0]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const items = rows.map((k) => ({
      description: data.get(`description-${k}`), qty: Number(data.get(`qty-${k}`)), unit_price: Number(data.get(`price-${k}`)),
    }));
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/invoices", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venue_id: venueId, athlete_id: data.get("athlete_id"), due_date: data.get("due_date") || null, items,
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok) return router.push(`/finance/${body.data.id}`);
      setError(body?.error ?? "Gagal menyimpan");
    } catch {
      setError("Koneksi gagal. Cek daftar tagihan sebelum mengirim ulang.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label className="block">Atlet
        <select name="athlete_id" required defaultValue="" className={input}>
          <option value="" disabled>Pilih atlet</option>
          {athletes.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.code})</option>)}
        </select>
      </label>
      <label className="block">Jatuh tempo
        <input type="date" name="due_date" className={input} />
      </label>
      {rows.map((k) => (
        <fieldset key={k} className="grid grid-cols-[1fr_4rem_8rem_auto] items-end gap-2">
          <label>Item<input name={`description-${k}`} required maxLength={200} className={input} /></label>
          <label>Qty<input name={`qty-${k}`} type="number" required min={1} max={1000} defaultValue={1} className={input} /></label>
          <label>Harga (Rp)<input name={`price-${k}`} type="number" required min={0} step={1} className={input} /></label>
          <button type="button" disabled={rows.length === 1} onClick={() => setRows(rows.filter((r) => r !== k))}
            className="rounded border p-2 disabled:opacity-40">Hapus</button>
        </fieldset>
      ))}
      <button type="button" onClick={() => setRows([...rows, Math.max(...rows) + 1])} className="rounded border px-3 py-1">
        Tambah item
      </button>
      <div>
        <button disabled={busy} className="rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50">Simpan tagihan</button>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </form>
  );
}
