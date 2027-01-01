"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { input, primary, secondary, useAction } from "@/components/use-action";
import { send } from "@/lib/send";

// Hanya tampilan; RBAC dan scope cabang ditegakkan di API.
type Athlete = { id: string; full_name: string; birth_date: string | null; gender: string | null; current_belt: string | null; medical_notes: string | null };

export function EditAthlete({ athlete }: { athlete: Athlete }) {
  const router = useRouter();
  const { busy, run, status } = useAction();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { nik, ...body } = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      await send(`/api/athletes/${athlete.id}`, "PATCH", { ...body, ...(nik && { nik }) });
      router.refresh();
    }, "Data atlet tersimpan");
  }

  return (
    <details className="mt-8 max-w-md">
      <summary className="cursor-pointer text-lg font-semibold">Ubah data atlet</summary>
      <form onSubmit={save} className="mt-3 space-y-3">
        <label className="block">Nama lengkap<input name="full_name" required defaultValue={athlete.full_name} className={input} /></label>
        <label className="block">Tanggal lahir<input type="date" name="birth_date" defaultValue={athlete.birth_date ?? ""} className={input} /></label>
        <label className="block">Jenis kelamin
          <select name="gender" defaultValue={athlete.gender ?? ""} className={input}>
            <option value="">Pilih</option><option value="L">Laki-laki</option><option value="P">Perempuan</option>
          </select>
        </label>
        <label className="block">Sabuk / tingkat saat ini<input name="current_belt" maxLength={60} defaultValue={athlete.current_belt ?? ""} className={input} /></label>
        <label className="block">NIK baru (kosongkan jika tidak diubah)
          <input name="nik" inputMode="numeric" pattern="[0-9]{16}" title="16 digit" autoComplete="off" className={input} />
        </label>
        <label className="block">Catatan medis<textarea name="medical_notes" rows={3} defaultValue={athlete.medical_notes ?? ""} className={input} /></label>
        <button disabled={busy} className={primary}>Simpan perubahan</button>
        {status}
      </form>
    </details>
  );
}

const DOC_LABEL: Record<string, string> = {
  kk: "Kartu keluarga", birth_cert: "Akte lahir", ktp: "KTP", bpjs_tk: "BPJS TK", insurance: "Asuransi", photo: "Foto",
};
type Doc = { id: string; doc_type: string; provider_name: string | null; file_name: string; mime_type: string; file_size: number };

export function DocumentPanel({ athleteId }: { athleteId: string }) {
  const base = `/api/athletes/${athleteId}/documents`;
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [type, setType] = useState("kk");
  const [preview, setPreview] = useState<{ url: string; doc: Doc } | null>(null);
  const { busy, run, status } = useAction();
  const load = useCallback(async () => setDocs((await send(base)).data), [base]);
  useEffect(() => { void run(load); }, [load]);

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file") as File;
    void run(async () => {
      if (file.size > 10 * 1024 * 1024) throw new Error("Ukuran file maksimal 10 MB");
      await send(base, "POST", data);
      form.reset(); setType("kk");
      await load();
    }, "Dokumen terunggah");
  }

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">Dokumen</h2>
      {docs && !docs.length && <p className="mt-2">Belum ada dokumen. Unggah lewat form di bawah.</p>}
      <ul className="mt-2">
        {docs?.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
            <div className="min-w-0 break-words">
              <div className="font-semibold">{DOC_LABEL[d.doc_type]}{d.provider_name && `, ${d.provider_name}`}</div>
              <div className="text-sm">{d.file_name} ({Math.ceil(d.file_size / 1024)} KB)</div>
            </div>
            <div className="flex gap-2">
              <button disabled={busy} className={secondary}
                onClick={() => run(async () => setPreview({ url: (await send(`${base}/${d.id}`)).url, doc: d }))}>Lihat</button>
              <button disabled={busy} className={secondary} onClick={() => {
                if (window.confirm(`Hapus ${d.file_name}?`)) void run(async () => {
                  await send(`${base}/${d.id}`, "DELETE");
                  setPreview(null);
                  await load();
                }, "Dokumen dihapus");
              }}>Hapus</button>
            </div>
          </li>
        ))}
      </ul>
      {preview && (
        <div className="mt-3">
          <a href={preview.url} target="_blank" rel="noreferrer" className="underline">Buka {preview.doc.file_name}</a>
          <span className="text-sm"> (tautan berlaku 60 detik)</span>
          {preview.doc.mime_type.startsWith("image/") && <img src={preview.url} alt={preview.doc.file_name} className="mt-2 max-h-96 max-w-full" />}
        </div>
      )}
      <form onSubmit={upload} className="mt-4 max-w-md space-y-3">
        <label className="block">Jenis dokumen
          <select name="doc_type" value={type} onChange={(e) => setType(e.target.value)} className={input}>
            {Object.entries(DOC_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {(type === "bpjs_tk" || type === "insurance") && (
          <label className="block">Nama penyedia<input name="provider_name" maxLength={120} className={input} /></label>
        )}
        <label className="block">File (JPEG, PNG, atau PDF, maksimal 10 MB)
          <input type="file" name="file" required accept="image/jpeg,image/png,application/pdf" className={input} />
        </label>
        <button disabled={busy} className={primary}>Unggah dokumen</button>
      </form>
      {status}
    </section>
  );
}

type Guardian = { user_id: string; full_name: string; email: string };

export function GuardianPanel({ athleteId }: { athleteId: string }) {
  const [rows, setRows] = useState<Guardian[] | null>(null);
  const [athletes, setAthletes] = useState<{ athlete_id: string; full_name: string; athlete_code: string; primary_venue_id: string | null }[]>([]);
  const { busy, run, status } = useAction();
  const load = useCallback(async () => setRows((await send(`/api/guardians?athlete_id=${athleteId}`)).data), [athleteId]);
  useEffect(() => {
    void run(async () => {
      await load();
      setAthletes((await send("/api/athletes?limit=200")).data);
    });
  }, [load]);

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const body = Object.fromEntries([...data].filter(([k, v]) => k !== "sibling" && v !== ""));
    void run(async () => {
      await send("/api/guardians", "POST", { ...body, athlete_ids: [athleteId, ...data.getAll("sibling")] });
      form.reset();
      await load();
    }, "Orang tua ditautkan");
  }

  return (
    <section className="mt-8 max-w-md">
      <h2 className="text-lg font-semibold">Akun orang tua</h2>
      {rows && !rows.length && <p className="mt-2">Belum ada orang tua yang ditautkan.</p>}
      <ul className="mt-2">
        {rows?.map((g) => (
          <li key={g.user_id} className="flex items-center justify-between gap-2 border-b py-2">
            <div className="min-w-0 break-words">{g.full_name}<div className="text-sm">{g.email}</div></div>
            <button disabled={busy} className={secondary} onClick={() => {
              if (window.confirm(`Lepas tautan ${g.full_name} dari atlet ini?`)) void run(async () => {
                await send("/api/guardians", "DELETE", { user_id: g.user_id, athlete_id: athleteId });
                await load();
              }, "Tautan dilepas");
            }}>Lepas</button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="mt-4 space-y-3">
        <p className="text-sm">Jika email sudah terdaftar, cukup isi email. Untuk akun baru, isi nama dan password.</p>
        <label className="block">Email orang tua<input type="email" name="email" required className={input} /></label>
        <label className="block">Nama<input name="full_name" maxLength={120} className={input} /></label>
        <label className="block">Password awal<input type="password" name="password" minLength={10} autoComplete="new-password" className={input} /></label>
        <label className="block">Tautkan juga ke saudaranya (opsional)
          <select name="sibling" multiple size={5} className={input}>
            {athletes.filter((a) => a.athlete_id !== athleteId && a.primary_venue_id).map((a) =>
              <option key={a.athlete_id} value={a.athlete_id}>{a.full_name} ({a.athlete_code})</option>)}
          </select>
        </label>
        <button disabled={busy} className={primary}>Tautkan orang tua</button>
        {status}
      </form>
    </section>
  );
}
