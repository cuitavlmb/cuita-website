import { defineConfig } from "vitest/config";
import path from "node:path";

// Unit, API, and static "coverage gate" tests. The API tests talk to the test server started by
// `npm run test:all` (scripts/test-all.mjs) on TEST_PORT (default 3100) with a temp copy of the database.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(process.cwd(), "src") } },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/api/**/*.test.ts", "tests/fields/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,       // API tests share one database
    sequence: { concurrent: false },
  },
});
