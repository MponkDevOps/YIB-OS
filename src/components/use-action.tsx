"use client";

import { useState } from "react";

export const input = "mt-1 block w-full rounded border bg-transparent p-2";
export const primary = "rounded bg-red-800 px-4 py-2 text-white disabled:opacity-50";
export const secondary = "rounded border px-3 py-1 disabled:opacity-50";

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  async function run(action: () => Promise<unknown>, success = "") {
    setBusy(true); setError(""); setDone("");
    try { await action(); setDone(success); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  const status = (
    <>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {done && <p role="status">{done}</p>}
    </>
  );
  return { busy, run, status };
}
