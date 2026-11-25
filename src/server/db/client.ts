import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { serverEnv } from "@/server/env";
import * as schema from "@/server/db/schema";

// Reuse one connection pool across hot reloads in development.
const globalForDb = globalThis as unknown as { postgresClient?: postgres.Sql };

const postgresClient = globalForDb.postgresClient ?? postgres(serverEnv.DATABASE_URL);

if (process.env.NODE_ENV !== "production") {
  globalForDb.postgresClient = postgresClient;
}

export const db = drizzle(postgresClient, { schema, casing: "snake_case" });
