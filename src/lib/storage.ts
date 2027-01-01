import "server-only";
import { ApiError } from "@/lib/api";

// REST Supabase Storage langsung (tanpa SDK). Service role key hanya ada di server.
async function call(method: string, path: (bucket: string) => string, body?: BodyInit, type?: string) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new ApiError(503, "Storage dokumen belum dikonfigurasi");
  const bucket = process.env.SUPABASE_DOCS_BUCKET || "yib-os-docs";
  const res = await fetch(`${url}/storage/v1/${path(bucket)}`, {
    method, body, cache: "no-store",
    headers: { apikey: key, Authorization: `Bearer ${key}`, ...(type && { "Content-Type": type }) },
  });
  if (!res.ok) {
    console.error(`Storage ${method} gagal: ${res.status}`);
    throw new ApiError(502, "Storage dokumen gagal, coba lagi");
  }
  return { res, url };
}

export const putObject = async (key: string, data: Uint8Array<ArrayBuffer>, mime: string) =>
  void (await call("POST", (b) => `object/${b}/${key}`, data, mime));

export const removeObject = async (key: string) =>
  void (await call("DELETE", (b) => `object/${b}`, JSON.stringify({ prefixes: [key] }), "application/json"));

export async function signedUrl(key: string, expiresIn = 60): Promise<string> {
  const { res, url } = await call("POST", (b) => `object/sign/${b}/${key}`, JSON.stringify({ expiresIn }), "application/json");
  const { signedURL } = (await res.json()) as { signedURL: string };
  return `${url}/storage/v1${signedURL}`;
}
