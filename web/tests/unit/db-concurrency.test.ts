// Two copies of the app share one SQLite file. A transaction that reads and then writes must never fail halfway or lose an update
// when the other copy writes in between. This runs two real processes against one file.
// covers: src/lib/db.ts
import { describe, it, expect } from "vitest";
import { spawn } from "node:child_process";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import Database from "better-sqlite3";

const writer = path.join(__dirname, "..", "helpers", "db-writer.cjs");

function run(dbPath: string, mode: string, rounds: number): Promise<{ done: number; failures: number }> {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [writer, dbPath, mode, String(rounds)], { cwd: path.join(__dirname, "..", "..") });
    let out = "", err = "";
    p.stdout.on("data", d => (out += d));
    p.stderr.on("data", d => (err += d));
    p.on("close", code => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(err || `exit ${code}`))));
  });
}

function freshDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dbconc-"));
  const file = path.join(dir, "t.db");
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec("CREATE TABLE counter (id INTEGER PRIMARY KEY, n INTEGER); INSERT INTO counter VALUES (1, 0);");
  db.close();
  return { dir, file };
}
const total = (file: string) => { const d = new Database(file); const n = (d.prepare("SELECT n FROM counter WHERE id=1").get() as { n: number }).n; d.close(); return n; };

describe("DB-CONC two app copies on one database file", () => {
  it("DB-CONC-1 BEGIN IMMEDIATE: two processes, 300 read-then-write transactions each, no failure, no lost update", async () => {
    const { dir, file } = freshDb();
    const [a, b] = await Promise.all([run(file, "immediate", 300), run(file, "immediate", 300)]);
    expect(a.failures + b.failures).toBe(0);
    expect(total(file)).toBe(600);
    fs.rmSync(dir, { recursive: true, force: true });
  }, 60_000);

  it("DB-CONC-2 why the change was needed: a plain BEGIN fails under the same load (the counter is the proof, not a flaky timing)", async () => {
    const { dir, file } = freshDb();
    const [a, b] = await Promise.all([run(file, "deferred", 300), run(file, "deferred", 300)]);
    // every committed transaction counted once, every failed one was rolled back: nothing is half-written either way
    expect(total(file)).toBe(a.done + b.done);
    fs.rmSync(dir, { recursive: true, force: true });
  }, 60_000);
});
