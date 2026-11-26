import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { entities } from "@/server/db/schema";

export async function resetEntities() {
  const databaseName = new URL(process.env.DATABASE_URL ?? "").pathname.slice(1);
  if (!databaseName.endsWith("_test")) {
    throw new Error(`Refusing to truncate non-test database: ${databaseName}`);
  }
  await db.execute(sql`TRUNCATE TABLE ${entities}`);
}
