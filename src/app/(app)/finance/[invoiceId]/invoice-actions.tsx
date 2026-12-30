"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Props = { invoiceId: string; status: string; remaining: number };
const input = "mt-1 block w-full rounded border bg-transparent p-2";

export default function InvoiceActions({ invoiceId, status, remaining }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Tetap sama saat kirim ulang agar pembayaran tidak dobel; ganti setelah sukses (remount via key).
  const [requestId] = useState(() => (typeof window === "undefined" ? "" : crypto.randomUUID()));

  async function send(url: string, method: string, body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) router.refresh();
      else setError((await res.json().catch(() => null))?.error ?? "Gagal menyimpan");
    } catch {
      setError("Koneksi gagal, coba lagi");
    }
    setBusy(false);
  }

  function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (!window.confirm("Catat pembayaran ini? Pembayaran tidak bisa diubah atau dihapus.")) return;
    void send(`/api/invoices/${invoiceId}/payments`, "POST", { ...data, amount: Number(data.amount), request_id: requestId });
  }

  const change = (action: "issue" | "void", question: string) => {
    if (window.confirm(question)) void send(`/api/invoices/${invoiceId}`, "PATCH", { action });
  };

  return (
    <section className="mt-6 space-y-3">
      {(status === "unpaid" || status === "partial") && (
        <form onSubmit={pay} className="space-y-3">
          <h2 className="text-lg font-semibold">Catat pembayaran</h2>
          <label className="block">Nominal (Rp)
            <input name="amount" type="number" required min={1} max={remaining} defaultValue={remaining} className={input} />
          </label>
          <label className="block">Metode
            <select name="method" className={input}>
              <option value="transfer">Transfer</option><option value="cash">Tunai</option>
              <option value="qris">QRIS</option><option value="other">Lainnya</option>
            </select>
          </label>
          <label className="block">Tanggal bayar<input name="paid_on" type="date" required className={input} /></label>
          <label className="block">Referensi<input name="reference" maxLength={100} className={input} /></label>
          <label className="block">Catatan<input name="note" maxLength={500} className={input} /></label>
          <button disabled={busy} className="rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50">Catat pembayaran</button>
        </form>
      )}
      {status === "draft" && (
        <button disabled={busy} onClick={() => change("issue", "Terbitkan tagihan ini?")} className="mr-2 rounded border px-4 py-2">
          Terbitkan
        </button>
      )}
      {(status === "draft" || status === "unpaid") && (
        <button disabled={busy} onClick={() => change("void", "Batalkan tagihan ini?")} className="rounded border px-4 py-2">
          Batalkan tagihan
        </button>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
  );
}
