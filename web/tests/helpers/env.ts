import path from "node:path";

// Everything the tests need to know about the test environment. Tests run from the `web/` folder.
export const ROOT = process.cwd();
export const TMP = path.join(ROOT, "tests", ".tmp");
export const TEST_DB = process.env.SQLITE_DB_PATH || path.join(TMP, "test.db");
export const PORT = Number(process.env.TEST_PORT || 3100);
export const BASE = `http://127.0.0.1:${PORT}`;
export const REAL_DB = path.join(ROOT, "data", "school.db");

// Every record the tests create carries this prefix so it is easy to find and can never be mistaken for school data.
export const PREFIX = "ZZ_TEST";
