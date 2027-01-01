import { asc } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { trainingVenues } from "@/db/schema";
import { ALL_SCOPE_ROLES } from "@/lib/auth/roles";
import { getSessionUser } from "@/lib/auth/session";
import VenueManager from "./venue-manager";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!ALL_SCOPE_ROLES.includes(user.role)) notFound();
  const venues = await getDb().select({
    id: trainingVenues.id, code: trainingVenues.code, name: trainingVenues.name,
    address: trainingVenues.address, isActive: trainingVenues.isActive,
  }).from(trainingVenues).orderBy(asc(trainingVenues.code));
  return <VenueManager venues={venues} />;
}
