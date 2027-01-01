import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { ATHLETE_CREATE_ROLES, ATHLETE_READ_ROLES } from "@/lib/athletes";
import { INVOICE_ROLES } from "@/lib/invoices";
import { MASTER_READ_ROLES } from "@/lib/master";
import { isOwnRole, MASTERY_READ_ROLES } from "@/lib/mastery";
import { ALL_SCOPE_ROLES, VENUE_READ_ROLES, VENUE_SCOPE_ROLES, type Role } from "@/lib/auth/roles";
import { getSessionUser } from "@/lib/auth/session";
import { scopedVenues } from "@/lib/venues";
import { LogoutButton, Nav } from "./shell-client";

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<Role, string> = {
  superadmin: "Superadmin", admin_all: "Admin pusat", admin_cabang: "Admin cabang",
  head_coach: "Head coach", coach: "Coach", ortu_atlet: "Orang tua atlet", atlet: "Atlet",
};

/** Guard tampilan. Tiap halaman dan API tetap wajib cek sendiri. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const [[me], venues] = await Promise.all([
    getDb().select({ name: users.fullName }).from(users).where(eq(users.id, user.id)),
    scopedVenues(user),
  ]);
  const scope = ALL_SCOPE_ROLES.includes(user.role) ? "Semua cabang"
    : VENUE_SCOPE_ROLES.includes(user.role) ? venues.map((v) => v.name).join(", ") || "Belum ada cabang"
    : "Data atlet terkait";
  const links = [
    { href: "/", label: "Beranda" },
    ...(ALL_SCOPE_ROLES.includes(user.role) ? [{ href: "/venues", label: "Cabang" }, { href: "/staff", label: "Staf & admin" }] : []),
    ...(ATHLETE_READ_ROLES.includes(user.role) ? [{ href: "/athletes", label: VENUE_READ_ROLES.includes(user.role) ? "Atlet" : "Data atlet" }] : []),
    ...(ATHLETE_CREATE_ROLES.includes(user.role) ? [{ href: "/athletes/new", label: "Tambah atlet" }] : []),
    ...(MASTER_READ_ROLES.includes(user.role) && !isOwnRole(user.role) ? [{ href: "/curriculum", label: "Kurikulum" }] : []),
    ...(MASTERY_READ_ROLES.includes(user.role) ? [{ href: "/evaluasi", label: "Evaluasi" }] : []),
    ...(INVOICE_ROLES.includes(user.role) ? [{ href: "/finance", label: "Keuangan" }] : []),
  ];

  return (
    <div className="min-h-screen md:grid md:grid-cols-[14rem_1fr] md:grid-rows-[auto_1fr]">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-red-900 px-4 py-3 text-white md:col-span-2">
        <span className="text-lg font-bold">YIB Wushu OS</span>
        <div className="flex items-center gap-4 text-sm">
          <div className="text-right">
            <div className="font-semibold">{me?.name}</div>
            <div>{ROLE_LABEL[user.role]}, {scope}</div>
          </div>
          <LogoutButton />
        </div>
      </header>
      <Nav links={links} />
      <main className="min-w-0 p-6">{children}</main>
    </div>
  );
}
