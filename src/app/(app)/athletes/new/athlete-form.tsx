"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Props = { full: boolean; venues: { id: string; name: string }[] };

const input = "mt-1 block w-full rounded border bg-transparent p-2";

/** `full` hanya mengatur tampilan; hak field tetap ditegakkan POST /api/athletes. */
export default function AthleteForm({ full, venues }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries([...new FormData(event.currentTarget)].filter(([, v]) => v !== ""));
    try {
      const res = await fetch("/api/athletes", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (res.ok) {
        router.push("/athletes");
        router.refresh();
        return;
      }
      setError((await res.json().catch(() => null))?.error ?? "Gagal menyimpan");
    } catch {
      setError("Koneksi gagal, coba lagi");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <label className="block">Nama lengkap<input name="full_name" required className={input} /></label>
      <label className="block">Cabang
        <select name="primary_venue_id" required className={input}>
          {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </label>
      <label className="block">Tanggal lahir<input type="date" name="birth_date" required={full} className={input} /></label>
      <label className="block">Jenis kelamin
        <select name="gender" required={full} defaultValue="" className={input}>
          <option value="">Pilih</option><option value="L">Laki-laki</option><option value="P">Perempuan</option>
        </select>
      </label>
      {full && (
        <>
          <label className="block">NIK
            <input name="nik" inputMode="numeric" pattern="[0-9]{16}" title="16 digit" autoComplete="off" className={input} />
          </label>
          <label className="block">Sabuk / tingkat saat ini<input name="current_belt" maxLength={60} className={input} /></label>
          <label className="block">Catatan medis<textarea name="medical_notes" rows={3} className={input} /></label>
        </>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50">
        {busy ? "Menyimpan..." : "Simpan atlet"}
      </button>
    </form>
  );
}
