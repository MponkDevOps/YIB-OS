"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { input, primary, secondary, useAction } from "@/components/use-action";
import { send } from "@/lib/send";

type Venue = { id: string; name: string };
type Staff = { id: string; email: string; full_name: string; role: string; is_active: boolean; venue_ids: string[] };
const ROLES = { admin_all: "Admin pusat", admin_cabang: "Admin cabang", head_coach: "Head coach", coach: "Coach / asisten" };
const PROFILE = {
  nik_ktp: "NIK KTP", phone: "Telepon", address: "Alamat", bank_name: "Bank",
  bank_account_no: "No. rekening", bank_account_holder: "Nama pemilik rekening", notes: "Catatan",
};

function AccountForm({ staff, venues, onSaved }: { staff?: Staff; venues: Venue[]; onSaved: () => Promise<void> }) {
  const [role, setRole] = useState(staff?.role ?? "coach");
  const { busy, run, status } = useAction();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = data.get("password");
    const body = {
      email: data.get("email"), full_name: data.get("full_name"), role,
      venue_ids: data.getAll("venue_ids"), ...(password && { password }),
      ...(staff && { is_active: data.has("is_active") }),
    };
    void run(async () => {
      await send(staff ? `/api/staff/${staff.id}` : "/api/staff", staff ? "PATCH" : "POST", body);
      if (!staff) { form.reset(); setRole("coach"); }
      await onSaved();
    }, "Akun tersimpan");
  }

  return (
    <form onSubmit={save} className="mt-3 space-y-3">
      <label className="block">Nama<input name="full_name" required defaultValue={staff?.full_name} className={input} /></label>
      <label className="block">Email<input type="email" name="email" required defaultValue={staff?.email} className={input} /></label>
      <label className="block">Role
        <select value={role} onChange={(e) => setRole(e.target.value)} className={input}>
          {Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {role !== "admin_all" && (
        <fieldset>
          <legend>Penempatan cabang</legend>
          {venues.map((v) => (
            <label key={v.id} className="block">
              <input type="checkbox" name="venue_ids" value={v.id} defaultChecked={staff?.venue_ids.includes(v.id)} /> {v.name}
            </label>
          ))}
        </fieldset>
      )}
      <label className="block">{staff ? "Password baru (opsional)" : "Password awal"}
        <input type="password" name="password" required={!staff} minLength={10} autoComplete="new-password" className={input} />
      </label>
      {staff && <label className="block"><input type="checkbox" name="is_active" defaultChecked={staff.is_active} /> Akun aktif</label>}
      <button disabled={busy} className={primary}>{staff ? "Simpan akun" : "Tambah akun"}</button>
      {status}
    </form>
  );
}

function ProfileForm({ userId }: { userId: string }) {
  const url = `/api/staff/${userId}/profile`;
  const [profile, setProfile] = useState<Record<string, string | null> | null>(null);
  const { busy, run, status } = useAction();
  const open = () => run(async () => setProfile((await send(url)).data ?? {}));

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => { await send(url, "PUT", body); }, "Data penggajian tersimpan");
  }

  // Data KTP/rekening baru diambil saat diminta.
  if (!profile) return <div className="mt-3"><button className={secondary} disabled={busy} onClick={open}>Buka data KTP & rekening</button>{status}</div>;
  return (
    <form onSubmit={save} className="mt-4 space-y-3">
      {Object.entries(PROFILE).map(([name, label]) => (
        <label key={name} className="block">{label}
          <input name={name} autoComplete="off" defaultValue={profile[name] ?? ""} className={input} />
        </label>
      ))}
      <div className="flex gap-2">
        <button disabled={busy} className={primary}>Simpan data penggajian</button>
        <button type="button" disabled={busy} className={secondary} onClick={() => {
          if (window.confirm("Hapus data KTP & rekening staf ini?")) void run(async () => {
            await send(url, "DELETE");
            setProfile(null);
          });
        }}>Hapus data</button>
      </div>
      {status}
    </form>
  );
}

export default function StaffManager({ venues }: { venues: Venue[] }) {
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const { run, status } = useAction();
  const load = useCallback(async () => setStaff((await send("/api/staff")).data), []);
  useEffect(() => { void run(load); }, [load]);

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Staf & admin</h1>
      {status}
      {staff && !staff.length && <p className="mt-2">Belum ada akun staf.</p>}
      {staff?.map((s) => (
        <details key={s.id} className="border-b py-3">
          <summary className="cursor-pointer">{s.full_name}, {ROLES[s.role as keyof typeof ROLES]}{!s.is_active && " (nonaktif)"}</summary>
          <AccountForm staff={s} venues={venues} onSaved={load} />
          <ProfileForm userId={s.id} />
        </details>
      ))}
      <h2 className="mt-8 text-lg font-semibold">Tambah akun</h2>
      <AccountForm venues={venues} onSaved={load} />
    </div>
  );
}
