import { describe, it, expect, beforeAll } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { friendlyDbError } from "@/lib/dbErrors";
import { getClassDisplay, parseAreas, childSummary } from "@/lib/mobileData";

describe("UT-ERR friendly database errors", () => {
  it("UT-ERR-1 unique violation -> 409 with a readable field name", () => {
    const e = Object.assign(new Error("UNIQUE constraint failed: students.admission_number"), { code: "SQLITE_CONSTRAINT_UNIQUE" });
    expect(friendlyDbError(e)).toEqual({ status: 409, message: "Admission Number already exists — it must be unique per student." });
  });
  it("UT-ERR-2 unknown column is humanised", () => {
    expect(friendlyDbError(new Error("UNIQUE constraint failed: routes.route_no")).message).toBe("route no already exists — it must be unique per student.");
  });
  it("UT-ERR-3 other errors become a generic 500 (the real text is never shown to users)", () => {
    expect(friendlyDbError(new Error("disk full"))).toEqual({ status: 500, message: "Something went wrong. Please try again." });
    expect(friendlyDbError(new Error("NOT NULL constraint failed: students.name"))).toEqual({ status: 400, message: "name is required." });
    expect(friendlyDbError(new Error("FOREIGN KEY constraint failed")).status).toBe(409);
    expect(friendlyDbError(null).status).toBe(500);
  });
});

describe("UT-MOB mobile data helpers", () => {
  it("UT-MOB-1 getClassDisplay", () => {
    expect(getClassDisplay("BBS")).toBe("BBS");
    expect(getClassDisplay("UKG")).toBe("UKG");
    expect(getClassDisplay("3")).toBe("Class 3");
  });
  it("UT-MOB-2 parseAreas accepts JSON text, arrays, snake_case, and garbage", () => {
    expect(parseAreas('[{"name":"A","distanceKm":3}]')).toEqual([{ name: "A", distanceKm: 3 }]);
    expect(parseAreas([{ name: "B", distance_km: "2.5" }])).toEqual([{ name: "B", distanceKm: 2.5 }]);
    expect(parseAreas("not json")).toEqual([]);
    expect(parseAreas(null)).toEqual([]);
    expect(parseAreas("{}")).toEqual([]);
  });
  it("UT-MOB-3 childSummary maps and defaults a row", () => {
    const c = childSummary({ id: "7", class: "LKG", has_hostel: 1, has_transport: 0 });
    expect(c).toMatchObject({ id: 7, class: "LKG", classDisplay: "LKG", hasHostel: true, hasTransport: false, name: "", classTeacherName: null });
  });
});

// db.ts opens the file named by SQLITE_DB_PATH at import time, so point it at a throw-away file first.
describe("UT-DB database wrapper (src/lib/db.ts) on a throw-away database", () => {
  let pool: typeof import("@/lib/db").default;
  const tmp = path.join(os.tmpdir(), `zz_test_unit_${process.pid}_${Date.now()}.db`);

  beforeAll(async () => {
    process.env.SQLITE_DB_PATH = tmp;
    delete (globalThis as any)._sqliteDb;
    pool = (await import("@/lib/db")).default;
    await pool.query("CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT UNIQUE, flag INTEGER, note TEXT)");
    return () => { try { fs.rmSync(tmp, { force: true }); fs.rmSync(tmp + "-wal", { force: true }); fs.rmSync(tmp + "-shm", { force: true }); } catch { /* ignore */ } };
  });

  it("UT-DB-1 $1 placeholders work and a repeated $1 binds the same value twice", async () => {
    await pool.query("INSERT INTO t (name, flag, note) VALUES ($1,$2,$1)", ["a", 1]);
    const r = await pool.query("SELECT name, note FROM t WHERE name = $1 AND note = $1", ["a"]);
    expect(r.rows).toEqual([{ name: "a", note: "a" }]);
  });
  it("UT-DB-2 booleans become 0/1 and undefined becomes NULL", async () => {
    await pool.query("INSERT INTO t (name, flag, note) VALUES ($1,$2,$3)", ["b", true, undefined]);
    const r = await pool.query("SELECT flag, note FROM t WHERE name='b'");
    expect(r.rows[0]).toEqual({ flag: 1, note: null });
  });
  it("UT-DB-3 INSERT returns rowCount; RETURNING returns rows", async () => {
    const ins = await pool.query("INSERT INTO t (name) VALUES ($1)", ["c"]);
    expect(ins.rowCount).toBe(1);
    const ret = await pool.query("INSERT INTO t (name) VALUES ($1) RETURNING id", ["d"]);
    expect(typeof ret.rows[0].id).toBe("number");
  });
  it("UT-DB-4 a UNIQUE violation throws SQLITE_CONSTRAINT_UNIQUE", async () => {
    await expect(pool.query("INSERT INTO t (name) VALUES ($1)", ["a"])).rejects.toMatchObject({ code: "SQLITE_CONSTRAINT_UNIQUE" });
  });
  it("UT-DB-5 transactions: ROLLBACK undoes, COMMIT keeps", async () => {
    const c1 = await pool.connect();
    await c1.query("BEGIN"); await c1.query("INSERT INTO t (name) VALUES ($1)", ["rolled"]); await c1.query("ROLLBACK"); c1.release();
    const c2 = await pool.connect();
    await c2.query("BEGIN"); await c2.query("INSERT INTO t (name) VALUES ($1)", ["kept"]); await c2.query("COMMIT"); c2.release();
    const r = await pool.query("SELECT name FROM t WHERE name IN ('rolled','kept')");
    expect(r.rows.map((x: any) => x.name)).toEqual(["kept"]);
  });
  it("UT-DB-6 two transactions started together do not interleave (mutex)", async () => {
    const order: string[] = [];
    const tx = async (tag: string) => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN"); order.push(tag + ":start");
        await new Promise(r => setTimeout(r, 30));
        await c.query("INSERT INTO t (name) VALUES ($1)", [tag]); order.push(tag + ":insert");
        await c.query("COMMIT"); order.push(tag + ":commit");
      } finally { c.release(); }
    };
    await Promise.all([tx("x"), tx("y")]);
    expect(order).toEqual(["x:start", "x:insert", "x:commit", "y:start", "y:insert", "y:commit"]);
  });
  it("UT-DB-7 the lpad SQL function exists (used for ids like STU-00001)", async () => {
    const r = await pool.query("SELECT lpad($1, 5, '0') AS v, lpad('abcdefg', 5, '0') AS long", [42]);
    expect(r.rows[0]).toEqual({ v: "00042", long: "abcdefg" });
  });
});
