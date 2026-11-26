import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const SAFE_DATABASE_NAME = /^[a-z0-9_]+_test$/;

/** Creates the test database if missing and applies all migrations to it. */
export default async function setup() {
  const adminUrl = process.env.DATABASE_URL;
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl || !testUrl) throw new Error("DATABASE_URL and TEST_DATABASE_URL must be set");

  const testDatabaseName = new URL(testUrl).pathname.slice(1);
  if (!SAFE_DATABASE_NAME.test(testDatabaseName)) {
    throw new Error(`Refusing to use unexpected test database name: ${testDatabaseName}`);
  }

  const adminClient = postgres(adminUrl, { max: 1, onnotice: () => {} });
  try {
    const existing = await adminClient`SELECT 1 FROM pg_database WHERE datname = ${testDatabaseName}`;
    if (existing.length === 0) {
      await adminClient.unsafe(`CREATE DATABASE "${testDatabaseName}"`);
    }
  } finally {
    await adminClient.end();
  }

  const testClient = postgres(testUrl, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(testClient), { migrationsFolder: "./drizzle" });
  } finally {
    await testClient.end();
  }
}
