import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

// Tests run against a sibling database (<name>_test) so they never touch dev data.
const testDatabaseUrl = new URL(databaseUrl);
testDatabaseUrl.pathname = `${testDatabaseUrl.pathname}_test`;
process.env.TEST_DATABASE_URL = testDatabaseUrl.toString();

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      // `server-only` throws outside the react-server condition; tests run in plain Node.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    env: { DATABASE_URL: testDatabaseUrl.toString() },
    // Integration tests share one database.
    fileParallelism: false,
  },
});
