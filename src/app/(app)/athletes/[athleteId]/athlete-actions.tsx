"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Props = { athleteId: string; isActive: boolean; venues: { id: string; name: string }[] };

const input = "mt-1 block w-full rounded border bg-transparent p-2";

/** Hanya tampilan; hak akses & scope ditegakkan PATCH /api/athletes/[athleteId]. */
export default function AthleteActions({ athleteId, isActive, venues }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/athletes/${athleteId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (res.ok) router.refresh();
      else setError((await res.json().catch(() => null))?.error ?? "Gagal menyimpan");
    } catch {
      setError("Koneksi gagal, coba lagi");
    }
    setBusy(false);
  }

  function transfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!window.confirm("Pindahkan cabang utama atlet ini?")) return;
    void patch({ primary_venue_id: data.get("primary_venue_id"), transfer_note: data.get("transfer_note") });
  }

  function toggle() {
    const verb = isActive ? "Nonaktifkan" : "Aktifkan";
    if (window.confirm(`${verb} atlet ini?`)) void patch({ is_active: !isActive });
  }

  return (
    <section className="mt-8 max-w-md space-y-4">
      {venues.length ? (
        <form onSubmit={transfer} className="space-y-3">
          <h2 className="text-lg font-semibold">Pindah cabang</h2>
          <label className="block">Cabang tujuan
            <select name="primary_venue_id" required defaultValue="" className={input}>
              <option value="" disabled>Pilih cabang</option>
              {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
          <label className="block">Catatan pindah
            <textarea name="transfer_note" rows={2} maxLength={500} className={input} />
          </label>
          <button disabled={busy} className="rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50">
            Pindahkan atlet
          </button>
        </form>
      ) : <p>Tidak ada cabang tujuan dalam akses akun ini. Pindah cabang dilakukan admin pusat.</p>}
      <button onClick={toggle} disabled={busy} className="rounded border px-4 py-2 disabled:opacity-50">
        {isActive ? "Nonaktifkan atlet" : "Aktifkan atlet"}
      </button>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </section>
  );
}
