"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

// Hanya tampilan; role & scope ditegakkan di /api/master/* dan /api/mastery.
const input = "mt-1 block w-full rounded border bg-transparent p-2";
const primary = "rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50";

function useSend() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function send(url: string, method: string, body: unknown) {
    setBusy(true);
    setMessage("");
    let ok = false;
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      ok = res.ok;
      setMessage(ok ? "Tersimpan" : ((await res.json().catch(() => null))?.error ?? "Gagal menyimpan"));
      if (ok) router.refresh();
    } catch {
      setMessage("Koneksi gagal, coba lagi");
    }
    setBusy(false);
    return ok;
  }
  return { send, busy, status: message && <p role="status">{message}</p> };
}

export function NewJurusForm() {
  const { send, busy, status } = useSend();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (await send("/api/master/jurus", "POST", Object.fromEntries(new FormData(form)))) form.reset();
  }
  return (
    <form onSubmit={submit} className="mt-6 max-w-md space-y-3">
      <h2 className="text-lg font-semibold">Tambah jurus</h2>
      {[["code", "Kode"], ["name", "Nama"], ["category", "Kategori"], ["level", "Level (opsional)"]].map(([name, label]) => (
        <label key={name} className="block">{label}
          <input name={name} required={name !== "level"} className={input} />
        </label>
      ))}
      <button disabled={busy} className={primary}>Simpan sebagai draft</button>
      {status}
    </form>
  );
}

export function VerifyButton({ url, method, verified }: { url: string; method: "POST" | "PATCH"; verified: boolean }) {
  const { send, busy, status } = useSend();
  return (
    <span>
      <button disabled={busy} onClick={() => send(url, method, { verified: !verified })} className="rounded border px-3 py-1 text-sm">
        {verified ? "Batalkan verifikasi" : "Verifikasi"}
      </button>
      {status}
    </span>
  );
}

type Item = { id: string; code: string; name: string };

export function MappingForm({ jurusId, items, selected }: { jurusId: string; items: Item[]; selected: string[] }) {
  const { send, busy, status } = useSend();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ids = new FormData(e.currentTarget).getAll("jbg");
    void send(`/api/master/jurus/${jurusId}/jibengong`, "PUT", { jibengong_ids: ids });
  }
  return (
    <form onSubmit={submit} className="mt-2 space-y-3">
      <fieldset className="grid gap-1 sm:grid-cols-2">
        <legend className="sr-only">Pilih jibengong</legend>
        {items.map((i) => (
          <label key={i.id} className="flex gap-2">
            <input type="checkbox" name="jbg" value={i.id} defaultChecked={selected.includes(i.id)} />
            {i.name} ({i.code})
          </label>
        ))}
      </fieldset>
      <button disabled={busy} className={primary}>Simpan mapping</button>
      {status}
    </form>
  );
}

export function AssessForm({ venueId, athleteId, items }: {
  venueId: string; athleteId: string; items: (Item & { level: number | null })[];
}) {
  const { send, busy, status } = useSend();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const item = items.find((i) => i.id === data.get("jibengong_id"));
    if (!item) return;
    void send("/api/mastery", item.level === null ? "POST" : "PATCH", {
      venue_id: venueId, athlete_id: athleteId, jibengong_id: item.id,
      mastery_level: Number(data.get("mastery_level")), note: data.get("note"),
    });
  }
  return (
    <form onSubmit={submit} className="mt-6 max-w-md space-y-3">
      <h2 className="text-lg font-semibold">Catat evaluasi</h2>
      <label className="block">JibenGong
        <select name="jibengong_id" required defaultValue="" className={input}>
          <option value="" disabled>Pilih jibengong</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.name}{i.level !== null && ` (sekarang ${i.level})`}</option>)}
        </select>
      </label>
      <label className="block">Level penguasaan
        <select name="mastery_level" required defaultValue="" className={input}>
          <option value="" disabled>Pilih 0-5</option>
          {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="block">Catatan pelatih
        <textarea name="note" rows={2} maxLength={1000} className={input} />
      </label>
      <button disabled={busy} className={primary}>Simpan evaluasi</button>
      {status}
    </form>
  );
}
