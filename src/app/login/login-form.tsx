"use client";

import { useState, type FormEvent } from "react";

const input = "mt-1 block w-full rounded border bg-transparent p-2";

export default function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      // Muat ulang penuh agar cache halaman user sebelumnya tidak terpakai.
      if (res.ok) return window.location.assign("/");
      setError((await res.json().catch(() => null))?.error ?? "Gagal masuk");
    } catch {
      setError("Koneksi gagal, coba lagi");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} method="post" className="mt-6 space-y-4">
      <label className="block">Email<input type="email" name="email" required autoComplete="username" className={input} /></label>
      <label className="block">Password<input type="password" name="password" required autoComplete="current-password" className={input} /></label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button disabled={busy} className="w-full rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50">
        {busy ? "Memeriksa..." : "Masuk"}
      </button>
    </form>
  );
}
