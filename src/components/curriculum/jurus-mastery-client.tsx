"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { VenueCode } from "@/lib/jurus-sessions";

export interface AthleteOption { id: string; fullName: string; venueCodes: VenueCode[]; }
export interface SessionDefRow { jurusId: string; sessionNo: number; title: string | null; }
export interface ProgressItem { id: number | string; athleteId: string; jurusId: string; sessionNo: number; venueId: string; venueCode: VenueCode | null; completedAt: string | null; note: string | null; }
export interface HistoryItem { id: number | string; athleteId: string; jurusId: string; sessionNo: number; venueId: string; venueCode: VenueCode | null; action: string; completedAt: string | null; note: string | null; createdAt: string; }
export interface MasteryOverview { masteredCount: number; totalJurusCount: number; label: string; items: Array<{ jurusId: string; jurusCode: string | null; jurusName: string | null; totalSessions: number; completedSessions: number; status: "dikuasai" | "proses" | "belum_mulai"; missingSessionNos: number[]; }>; }

interface Props {
  canWrite: boolean; hideCoachNotes: boolean; athletes: AthleteOption[]; venueOptions: VenueCode[];
  initialAthleteId: string; initialVenueCode: VenueCode | "ALL"; sessionDefs: SessionDefRow[];
  initialOverview: MasteryOverview; initialProgress: ProgressItem[]; initialHistory: HistoryItem[];
}

export function JurusMasteryClient({ canWrite, hideCoachNotes, athletes, venueOptions, initialAthleteId, initialVenueCode, sessionDefs, initialOverview, initialProgress, initialHistory }: Props) {
  const [athleteId, setAthleteId] = useState(initialAthleteId);
  const [venue, setVenue] = useState<VenueCode | "ALL">(initialVenueCode);
  const [overview, setOverview] = useState(initialOverview);
  const [progress, setProgress] = useState(initialProgress);
  const [history, setHistory] = useState(initialHistory);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const defsByJurus = useMemo(() => {
    const m = new Map<string, SessionDefRow[]>();
    for (const d of sessionDefs) { if (!m.has(d.jurusId)) m.set(d.jurusId, []); m.get(d.jurusId)!.push(d); }
    for (const arr of m.values()) arr.sort((a, b) => a.sessionNo - b.sessionNo);
    return m;
  }, [sessionDefs]);

  const progMap = useMemo(() => new Map(progress.map((p) => [`${p.jurusId}:${p.sessionNo}`, p])), [progress]);
  const jurusNames = useMemo(() => new Map(overview.items.map((i) => [i.jurusId, i.jurusName ?? i.jurusCode ?? i.jurusId])), [overview.items]);

  const latestId = useRef(initialAthleteId);
  const shown = venue === "ALL" ? athletes : athletes.filter((a) => a.venueCodes.includes(venue));

  async function reload(id: string) {
    if (!id) return;
    const res = await fetch(`/api/jurus-progress?athleteId=${id}`, { cache: "no-store" });
    const data = await res.json();
    if (latestId.current !== id) return;
    if (!res.ok) return setMsg(data.error ?? "Gagal memuat progres");
    setOverview(data.overview);
    setProgress(data.progress);
    setHistory(data.history);
  }

  function selectAthlete(id: string) {
    if (id === athleteId) return;
    latestId.current = id;
    setAthleteId(id); setNotes({}); setMsg(null); setProgress([]); setHistory([]);
    void reload(id);
  }

  function selectVenue(next: VenueCode | "ALL") {
    setVenue(next);
    const list = next === "ALL" ? athletes : athletes.filter((a) => a.venueCodes.includes(next));
    if (!list.some((a) => a.id === athleteId)) selectAthlete(list[0]?.id ?? "");
  }

  async function toggle(jurusId: string, sessionNo: number, completed: boolean) {
    if (!canWrite || !athleteId) return;
    const key = `${jurusId}:${sessionNo}`;
    setBusy(key); setMsg(null);
    const venueCode = venue === "ALL" ? undefined : venue;
    const res = await fetch("/api/jurus-progress", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ athleteId, jurusId, sessionNo, venueCode, completed, note: hideCoachNotes ? undefined : notes[key] }),
    });
    setBusy(null);
    const data = await res.json();
    if (!res.ok) return setMsg(data.error ?? "Gagal update sesi");
    await reload(athleteId);
    setMsg(`Sesi ${sessionNo} ditandai ${completed ? "selesai" : "belum selesai"}.`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <p className="text-xs text-slate-500">Mastery Jurus</p>
          <h1 className="text-xl font-semibold text-slate-900">{athleteId ? overview.label : "Belum ada data atlet"}</h1>
        </div>
        <div className="flex gap-2">
          <select value={athleteId} aria-label="Atlet" onChange={(e) => selectAthlete(e.target.value)} className="rounded border px-3 py-2 text-sm">
            {shown.map((a) => <option key={a.id} value={a.id}>{a.fullName} {a.venueCodes.length ? `[${a.venueCodes.join(", ")}]` : ""}</option>)}
          </select>
          {venueOptions.length > 0 && (
            <select value={venue} aria-label="Cabang" onChange={(e) => selectVenue(e.target.value as VenueCode | "ALL")} className="rounded border px-3 py-2 text-sm">
              <option value="ALL">Semua Cabang</option>
              {venueOptions.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          )}
        </div>
      </div>
      {msg && <div className="rounded-lg border bg-slate-50 px-4 py-2 text-sm">{msg}</div>}
      <div className="space-y-3">
        {athleteId && overview.items.map((item) => {
          const defs = defsByJurus.get(item.jurusId) ?? [];
          const badge = item.status === "dikuasai" ? "bg-emerald-100 text-emerald-800" : item.status === "proses" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700";
          return (
            <section key={item.jurusId} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-slate-900">{item.jurusName ?? "Jurus"} {item.jurusCode ? `(${item.jurusCode})` : ""}</h2>
                  <p className="text-xs text-slate-500">{item.completedSessions}/{item.totalSessions} sesi selesai</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge}`}>{item.status === "dikuasai" ? "Dikuasai" : item.status === "proses" ? "Proses" : "Belum mulai"}</span>
                  {!hideCoachNotes && <Link href={`/curriculum/jurus/${item.jurusId}`} className="rounded border px-2.5 py-1 text-xs">Kelola Sesi</Link>}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {defs.map((d) => {
                  const key = `${item.jurusId}:${d.sessionNo}`;
                  const p = progMap.get(key);
                  const done = Boolean(p?.completedAt);
                  return (
                    <div key={key} className={`rounded-lg border p-3 text-sm ${done ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-medium">Sesi {d.sessionNo}</span>
                        {canWrite ? (
                          <button type="button" disabled={busy === key} onClick={() => void toggle(item.jurusId, d.sessionNo, !done)} className={`rounded px-2 py-1 text-xs ${done ? "bg-emerald-700 text-white" : "border bg-white"}`}>
                            {busy === key ? "..." : done ? "Selesai" : "Tandai Selesai"}
                          </button>
                        ) : <span className="text-xs">{done ? "Selesai" : "Belum"}</span>}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{d.title || "Sesi latihan"}</p>
                      {!hideCoachNotes && canWrite && (
                        <input type="text" value={notes[key] ?? p?.note ?? ""} onChange={(e) => setNotes((prev) => ({ ...prev, [key]: e.target.value }))} placeholder="Catatan pelatih" className="mt-2 w-full rounded border px-2 py-1 text-xs" />
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold">Riwayat Perubahan (Append-Only)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b text-slate-500"><tr><th className="py-1.5 pr-3">Waktu</th><th className="py-1.5 pr-3">Jurus</th><th className="py-1.5 pr-3">Sesi</th><th className="py-1.5 pr-3">Aksi</th>{!hideCoachNotes && <th>Catatan</th>}</tr></thead>
            <tbody className="divide-y">
              {history.map((h) => (
                <tr key={String(h.id)}>
                  <td className="py-1.5 pr-3">{new Date(h.createdAt).toLocaleString("id-ID")}</td>
                  <td className="py-1.5 pr-3">{jurusNames.get(h.jurusId) ?? h.jurusId}</td>
                  <td className="py-1.5 pr-3">Sesi {h.sessionNo}</td>
                  <td className="py-1.5 pr-3 font-semibold">{h.action}</td>
                  {!hideCoachNotes && <td>{h.note || "-"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
