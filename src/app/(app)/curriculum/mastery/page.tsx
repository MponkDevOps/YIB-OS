import { redirect } from "next/navigation";

// URL lama: tautan JibenGong (venue_id/athlete_id) dan Jurus (athleteId) tetap jalan.
export default async function LegacyMasteryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
  const target = sp.venue_id || sp.athlete_id ? "/evaluasi/jibengong" : sp.athleteId || sp.venueCode ? "/evaluasi/mastery" : "/evaluasi";
  redirect(qs ? `${target}?${qs}` : target);
}
