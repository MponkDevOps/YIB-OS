"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";

// Hanya tampilan; role ditegakkan di /api/master/*.
type Flash = { text: string; ok: boolean } | null;
const FlashContext = createContext<(flash: Flash) => void>(() => {});

/** Di layout curriculum agar pesan bertahan setelah baris terhapus / pindah halaman. */
export function FlashProvider({ children }: { children: ReactNode }) {
  const [flash, setFlash] = useState<Flash>(null);
  return (
    <FlashContext.Provider value={setFlash}>
      {flash && (
        <div role="status" className={`fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-start justify-between gap-3 rounded border p-3 text-sm shadow-lg ${flash.ok ? "border-green-700 bg-green-50 text-green-900" : "border-red-700 bg-red-50 text-red-900"}`}>
          <span>{flash.text}</span>
          <button type="button" onClick={() => setFlash(null)} className="underline">Tutup</button>
        </div>
      )}
      {children}
    </FlashContext.Provider>
  );
}

export type MasterItem = {
  id: string; code: string; name: string; category: string; isActive: boolean;
  level?: string | null; sortOrder?: number; verificationStatus: string;
};

const button = "rounded border px-3 py-1 text-sm disabled:opacity-50";
const input = "mt-1 block w-full rounded border bg-transparent p-2";

export function MasterActions({ kind, item, mappedCount = 0, redirectTo }: {
  kind: "jurus" | "jibengong"; item: MasterItem; mappedCount?: number; redirectTo?: string;
}) {
  const router = useRouter();
  const flash = useContext(FlashContext);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offerDeactivate, setOfferDeactivate] = useState(false);
  const url = `/api/master/${kind}/${item.id}`;
  const label = kind === "jurus" ? "Jurus" : "JibenGong";

  async function send(method: "PATCH" | "DELETE", success: string, body?: object) {
    setBusy(true);
    flash(null);
    let ok = false;
    try {
      const res = await fetch(url, {
        method,
        ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      const data = await res.json().catch(() => null);
      ok = res.ok;
      flash({ ok, text: ok ? success : (data?.error ?? "Gagal menyimpan") });
      setOfferDeactivate(Boolean(data?.canDeactivate) && item.isActive);
      if (ok) {
        if (method === "DELETE" && redirectTo) router.push(redirectTo);
        router.refresh();
      }
    } catch {
      flash({ ok: false, text: "Koneksi gagal, coba lagi" });
    }
    setBusy(false);
    return ok;
  }

  function remove() {
    const extra = kind === "jurus"
      ? " Daftar sesi dan mapping JibenGong-nya ikut terhapus."
      : mappedCount ? ` Mapping ke ${mappedCount} jurus ikut terhapus.` : "";
    if (window.confirm(`Hapus ${label} "${item.name}"?${extra}`)) void send("DELETE", `${label} "${item.name}" dihapus`);
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      code: f.get("code"), name: f.get("name"), category: f.get("category"),
      is_active: f.get("is_active") === "on",
      ...(kind === "jurus" ? { level: f.get("level") } : { sort_order: Number(f.get("sort_order")) }),
    };
    if (await send("PATCH", "Perubahan tersimpan", body)) setEditing(false);
  }

  return (
    <div className={editing ? "w-full" : ""}>
      <div className="flex flex-wrap gap-2">
        {kind === "jurus" && item.verificationStatus === "draft" && (
          <button type="button" disabled={busy} className={button} onClick={() => send("PATCH", `"${item.name}" terverifikasi`, { verification_status: "verified" })}>
            Publish / Verifikasi
          </button>
        )}
        <button type="button" disabled={busy} className={button} onClick={() => setEditing(!editing)}>{editing ? "Batal" : "Edit"}</button>
        <button type="button" disabled={busy} className={`${button} text-red-700`} onClick={remove}>Hapus</button>
        {offerDeactivate && (
          <button type="button" disabled={busy} className={button} onClick={async () => { if (await send("PATCH", `"${item.name}" dinonaktifkan`, { is_active: false })) setOfferDeactivate(false); }}>
            Nonaktifkan saja
          </button>
        )}
      </div>
      {editing && (
        <form onSubmit={save} className="mt-3 grid max-w-md gap-3">
          <label>Kode<input name="code" required maxLength={40} defaultValue={item.code} className={input} /></label>
          <label>Nama<input name="name" required maxLength={160} defaultValue={item.name} className={input} /></label>
          <label>Kategori<input name="category" required maxLength={80} defaultValue={item.category} className={input} /></label>
          {kind === "jurus"
            ? <label>Level (opsional)<input name="level" maxLength={80} defaultValue={item.level ?? ""} className={input} /></label>
            : <label>Urutan<input name="sort_order" type="number" step={1} required defaultValue={item.sortOrder} className={input} /></label>}
          <label className="flex gap-2"><input name="is_active" type="checkbox" defaultChecked={item.isActive} />Aktif</label>
          <button disabled={busy} className="rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50">Simpan perubahan</button>
        </form>
      )}
    </div>
  );
}
