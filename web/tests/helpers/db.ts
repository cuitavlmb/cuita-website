import Database from "better-sqlite3";
import { TEST_DB, REAL_DB } from "./env";

// Direct access to the TEMP test database, used to confirm that what the API/UI reports is really in the table.
// Refuses to open the real school database.
export function openTestDb(readonly = false) {
  if (TEST_DB.replace(/\\/g, "/").toLowerCase() === REAL_DB.replace(/\\/g, "/").toLowerCase()) {
    throw new Error("Refusing to run tests against the real database (data/school.db). Use `npm run test:all`.");
  }
  const db = new Database(TEST_DB, { readonly });
  db.pragma("busy_timeout = 5000");
  return db;
}

let shared: ReturnType<typeof openTestDb> | null = null;
export function db() {
  if (!shared) shared = openTestDb();
  return shared;
}

export const one = <T = any>(sql: string, ...params: unknown[]) => db().prepare(sql).get(...params) as T | undefined;
export const all = <T = any>(sql: string, ...params: unknown[]) => db().prepare(sql).all(...params) as T[];
export const count = (table: string, where = "1=1", ...params: unknown[]) =>
  (db().prepare(`SELECT COUNT(*) c FROM ${table} WHERE ${where}`).get(...params) as { c: number }).c;
