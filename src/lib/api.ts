import "server-only";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const notFound = () => new ApiError(404, "Tidak ditemukan");

export function handleError(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  // Error query memuat parameter/baris (bisa berisi nik, medical_notes): log kode & pesan DB saja.
  const cause = (error as { cause?: { code?: string; message?: string } })?.cause;
  console.error(cause?.code ? `DB ${cause.code}: ${cause.message}` : error);
  return Response.json({ error: "Kesalahan server" }, { status: 500 });
}

export async function readJson(request: Request, allowed: readonly string[]): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new ApiError(415, "Content-Type harus application/json");
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "Body JSON tidak valid");
  const extra = Object.keys(body).filter((k) => !allowed.includes(k));
  if (extra.length) throw new ApiError(400, `Field tidak diizinkan: ${extra.join(", ")}`);
  return body;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** UUID dari path/query/body; selain itu 404. */
export function uuidOr404(value: unknown): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw notFound();
  return value.toLowerCase();
}
