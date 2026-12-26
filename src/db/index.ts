import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function createDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL belum diset");
  return drizzle(new Pool({ connectionString, max: 5 }), { schema });
}

// Lazy + disimpan di globalThis: build tidak butuh env, hot reload tidak menumpuk pool.
const globalForDb = globalThis as unknown as { db?: ReturnType<typeof createDb> };

export function getDb() {
  return (globalForDb.db ??= createDb());
}
