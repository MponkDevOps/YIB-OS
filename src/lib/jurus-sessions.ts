export type VenueCode = "HSOLEH" | "TAMINI";
export const VALID_VENUE_CODES: readonly VenueCode[] = ["HSOLEH", "TAMINI"];
export type JurusMasteryStatus = "dikuasai" | "proses" | "belum_mulai";

export interface JurusSessionDef { jurusId: string; sessionNo: number; title?: string | null; }
export interface AthleteSessionProgressItem { jurusId: string; sessionNo: number; completedAt?: Date | string | null; }

export function isCoachNoteMaskedRole(role: string): boolean {
  return role === "ortu_atlet" || role === "atlet";
}

export function maskCoachNote(note: string | null | undefined, role: string): string | null {
  if (!note || role === "ortu_atlet" || role === "atlet") return null;
  return note;
}

export function computeJurusMasteryOverview(params: {
  definitions: JurusSessionDef[];
  progressRows: AthleteSessionProgressItem[];
  jurusMeta?: Array<{ id: string; code?: string | null; name?: string | null }>;
}) {
  const metaMap = new Map((params.jurusMeta ?? []).map((m) => [m.id, m]));
  const defsMap = new Map<string, Set<number>>();
  for (const d of params.definitions) {
    if (d.sessionNo <= 0) continue;
    if (!defsMap.has(d.jurusId)) defsMap.set(d.jurusId, new Set());
    defsMap.get(d.jurusId)!.add(d.sessionNo);
  }
  const doneMap = new Map<string, Set<number>>();
  for (const p of params.progressRows) {
    if (!p.completedAt || p.sessionNo <= 0) continue;
    if (!doneMap.has(p.jurusId)) doneMap.set(p.jurusId, new Set());
    doneMap.get(p.jurusId)!.add(p.sessionNo);
  }
  const ids = new Set([...defsMap.keys(), ...metaMap.keys()]);
  let masteredCount = 0;
  const items = Array.from(ids).map((jurusId) => {
    const reqNos = Array.from(defsMap.get(jurusId) ?? []).sort((a, b) => a - b);
    const doneNos = doneMap.get(jurusId) ?? new Set<number>();
    const completedSessions = reqNos.filter((n) => doneNos.has(n)).length;
    const isMastered = reqNos.length > 0 && completedSessions === reqNos.length;
    if (isMastered) masteredCount += 1;
    const meta = metaMap.get(jurusId);
    return {
      jurusId,
      jurusCode: meta?.code ?? null,
      jurusName: meta?.name ?? null,
      totalSessions: reqNos.length,
      completedSessions,
      isMastered,
      masteryCount: isMastered ? 1 : 0,
      status: (isMastered ? "dikuasai" : completedSessions > 0 ? "proses" : "belum_mulai") as JurusMasteryStatus,
      missingSessionNos: reqNos.filter((n) => !doneNos.has(n)),
    };
  });
  return {
    masteredCount,
    totalJurusCount: items.length,
    label: `Jurus dikuasai: ${masteredCount} / ${items.length}`,
    items,
  };
}

export const canWriteMasterJurus = (role: string) =>
  role === "superadmin" || role === "admin_all" || role === "head_coach";
export const canWriteProgress = (role: string) =>
  role === "superadmin" || role === "head_coach" || role === "coach";
export const hasGlobalVenueAccess = (role: string) =>
  role === "superadmin" || role === "admin_all";
