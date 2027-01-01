import "server-only";
import type { z } from "zod";
import { ApiError } from "@/lib/api";

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new ApiError(400, `${result.error.issues[0].path.join(".") || "body"} tidak valid`);
}

/** Wajib JSON: form lintas situs tidak bisa mengirim content-type ini tanpa preflight. */
export async function readBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new ApiError(415, "Content-Type harus application/json");
  }
  return parse(schema, await request.json().catch(() => null));
}
