/** Fetch dari client: JSON (atau FormData), balikan data atau lempar pesan error server. */
export async function send<T = any>(url: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(url, {
    method,
    headers: body !== undefined && !form ? { "Content-Type": "application/json" } : undefined,
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  }).catch(() => null);
  if (!res) throw new Error("Koneksi gagal, coba lagi");
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? "Gagal, coba lagi");
  return json as T;
}
