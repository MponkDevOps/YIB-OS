"use client";

import { useState } from "react";

export interface JurusSessionItem {
  id: number | string;
  jurusId: string;
  sessionNo: number;
  title: string | null;
}

interface Props {
  jurusId: string;
  jurusCode: string | null;
  jurusName: string | null;
  canEdit: boolean;
  initialSessions: JurusSessionItem[];
}

export function JurusSessionsManager({ jurusId, jurusCode, jurusName, canEdit, initialSessions }: Props) {
  const [sessions, setSessions] = useState<JurusSessionItem[]>(initialSessions);
  const [sessionNo, setSessionNo] = useState(String((initialSessions.at(-1)?.sessionNo ?? 0) + 1));
  const [title, setTitle] = useState("");
  const [bulkCount, setBulkCount] = useState("4");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch(`/api/master/jurus/${jurusId}/sessions`, { cache: "no-store" });
    if (res.ok) setSessions((await res.json()).sessions ?? []);
  }

  async function onSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setMsg(null);
    const n = Number(sessionNo);
    const res = await fetch(`/api/master/jurus/${jurusId}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionNo: n, title: title.trim() || null }),
    });
    setSaving(false);
    if (!res.ok) return setMsg((await res.json()).error ?? "Gagal simpan");
    await refresh();
    setSessionNo(String(n + 1));
    setTitle("");
    setMsg(`Sesi ${n} tersimpan.`);
  }

  async function onRange(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    const total = Number(bulkCount);
    if (!Number.isInteger(total) || total < 1 || total > 50) return setMsg("N harus 1..50");
    setSaving(true);
    setMsg(null);
    const map = new Map(sessions.map((s) => [s.sessionNo, s.title]));
    const payload = Array.from({ length: total }, (_, i) => ({ sessionNo: i + 1, title: map.get(i + 1) ?? `Sesi ${i + 1}` }));
    const res = await fetch(`/api/master/jurus/${jurusId}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessions: payload }),
    });
    setSaving(false);
    if (!res.ok) return setMsg((await res.json()).error ?? "Gagal sinkron 1..N");
    await refresh();
    setMsg(`Sesi 1..${total} tersinkron.`);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
        <h1 className="text-lg font-semibold text-slate-900">{jurusName ?? "Jurus"} {jurusCode ? `(${jurusCode})` : ""}</h1>
        <span className="rounded bg-slate-100 px-3 py-1 text-sm font-medium">Total Sesi: {sessions.length}</span>
      </div>
      {msg && <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm">{msg}</div>}
      {canEdit && (
        <div className="grid gap-4 md:grid-cols-2">
          <form onSubmit={onSingle} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="grid grid-cols-3 gap-2">
              <input type="number" min={1} max={200} value={sessionNo} onChange={(e) => setSessionNo(e.target.value)} className="rounded border px-3 py-2 text-sm" />
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul sesi (opsional)" className="col-span-2 rounded border px-3 py-2 text-sm" />
            </div>
            <button disabled={saving} className="rounded bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50">Simpan Sesi</button>
          </form>
          <form onSubmit={onRange} className="flex items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <input type="number" min={1} max={50} value={bulkCount} onChange={(e) => setBulkCount(e.target.value)} className="w-24 rounded border px-3 py-2 text-sm" />
            <button disabled={saving} className="rounded border px-4 py-2 text-sm font-medium disabled:opacity-50">Sinkronkan 1..N</button>
          </form>
        </div>
      )}
      <div className="rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-2">Sesi</th><th className="px-4 py-2">Judul</th>{canEdit && <th className="px-4 py-2 text-right">Aksi</th>}</tr></thead>
          <tbody className="divide-y">
            {sessions.map((s) => (
              <tr key={String(s.id)}>
                <td className="px-4 py-2 font-medium">Sesi {s.sessionNo}</td>
                <td className="px-4 py-2">{s.title || "-"}</td>
                {canEdit && <td className="px-4 py-2 text-right"><button type="button" onClick={() => { setSessionNo(String(s.sessionNo)); setTitle(s.title ?? ""); }} className="rounded border px-2 py-1 text-xs">Edit</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
