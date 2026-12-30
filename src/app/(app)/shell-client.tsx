"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export function Nav({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname();
  // Menu terdalam yang cocok jadi aktif: /athletes/[id] menyorot "Atlet", /athletes/new tetap sendiri.
  const active = links.map((l) => l.href)
    .filter((h) => path === h || (h !== "/" && path.startsWith(`${h}/`)))
    .sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label="Menu utama" className="flex gap-1 overflow-x-auto border-b p-2 md:flex-col md:border-b-0 md:border-r">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.href === active ? "page" : undefined}
          className="whitespace-nowrap border-l-4 border-transparent px-3 py-2 aria-[current=page]:border-red-700 aria-[current=page]:font-semibold">
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function LogoutButton() {
  const [label, setLabel] = useState("Keluar");
  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (res?.ok) window.location.assign("/login");
    else setLabel("Gagal, coba lagi");
  }
  return <button onClick={logout} className="rounded border px-3 py-1">{label}</button>;
}
