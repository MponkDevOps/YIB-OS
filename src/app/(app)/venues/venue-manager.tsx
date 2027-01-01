"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { input, primary, secondary, useAction } from "@/components/use-action";
import { send } from "@/lib/send";

type Venue = { id: string; code: string; name: string; address: string | null; isActive: boolean };

function VenueForm({ venue }: { venue?: Venue }) {
  const router = useRouter();
  const { busy, run, status } = useAction();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = { code: data.get("code"), name: data.get("name"), address: data.get("address") };
    void run(async () => {
      if (venue) await send(`/api/venues/${venue.id}`, "PATCH", { ...body, is_active: data.has("is_active") });
      else { await send("/api/venues", "POST", body); form.reset(); }
      router.refresh();
    }, "Tersimpan");
  }

  return (
    <form onSubmit={save} className="mt-3 space-y-3">
      <label className="block">Kode<input name="code" required maxLength={30} defaultValue={venue?.code} className={input} /></label>
      <label className="block">Nama<input name="name" required maxLength={120} defaultValue={venue?.name} className={input} /></label>
      <label className="block">Alamat<textarea name="address" rows={2} maxLength={500} defaultValue={venue?.address ?? ""} className={input} /></label>
      {venue && <label className="block"><input type="checkbox" name="is_active" defaultChecked={venue.isActive} /> Cabang aktif</label>}
      <div className="flex gap-2">
        <button disabled={busy} className={primary}>{venue ? "Simpan cabang" : "Tambah cabang"}</button>
        {venue && (
          <button type="button" disabled={busy} className={secondary} onClick={() => {
            if (window.confirm(`Hapus cabang ${venue.name}?`)) void run(async () => {
              await send(`/api/venues/${venue.id}`, "DELETE");
              router.refresh();
            });
          }}>Hapus</button>
        )}
      </div>
      {status}
    </form>
  );
}

export default function VenueManager({ venues }: { venues: Venue[] }) {
  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Cabang</h1>
      {venues.map((v) => (
        <details key={v.id} className="border-b py-3">
          <summary className="cursor-pointer">{v.code}, {v.name}{!v.isActive && " (nonaktif)"}</summary>
          <VenueForm venue={v} />
        </details>
      ))}
      <h2 className="mt-8 text-lg font-semibold">Tambah cabang</h2>
      <VenueForm />
    </div>
  );
}
