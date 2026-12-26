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
  console.error(error);
  return Response.json({ error: "Kesalahan server" }, { status: 500 });
}
