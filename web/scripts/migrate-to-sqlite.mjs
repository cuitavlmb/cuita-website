// One-time (re-runnable) migration: introspects the live cloud Postgres schema
// and copies all tables + data into a local SQLite file at apps/web/data/school.db.
//
// Usage:
//   DB_HOST=... DB_PORT=... DB_NAME=... DB_USER=... DB_PASSWORD=... node scripts/migrate-to-sqlite.mjs [--fresh]
//
// --fresh drops the existing local DB file first instead of overwriting tables in place.

import pg from "pg";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { Client, types } = pg;
// Match apps/web/src/lib/db.ts: DATE (OID 1082) as raw "YYYY-MM-DD" string, not a JS Date,
// to avoid timezone-shift bugs when the value is later serialized.
types.setTypeParser(1082, (val) => val);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "..", "data", "school.db");
const FRESH = process.argv.includes("--fresh");

const CLOUD = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
};

for (const k of ["host", "database", "user", "password"]) {
  if (!CLOUD[k]) {
    console.error(`Missing required env var DB_${k.toUpperCase()} for cloud connection.`);
    process.exit(1);
  }
}

function mapType(col) {
  if (col.udt_name && col.udt_name.startsWith("_")) return "TEXT"; // postgres array -> JSON text
  switch (col.data_type) {
    case "integer":
    case "smallint":
    case "bigint":
      return "INTEGER";
    case "boolean":
      return "INTEGER";
    case "numeric":
    case "real":
    case "double precision":
      return "REAL";
    case "json":
    case "jsonb":
      return "TEXT";
    case "timestamp without time zone":
    case "timestamp with time zone":
    case "date":
    case "time without time zone":
      return "TEXT";
    default:
      return "TEXT";
  }
}

function cleanDefault(def) {
  if (def == null) return null;
  let d = def.trim();
  if (/^nextval\(/i.test(d)) return null; // handled via AUTOINCREMENT instead
  d = d.replace(/::[a-zA-Z0-9_ ]+(\[\])?/g, "").trim(); // strip postgres ::type casts
  if (/^now\(\)$/i.test(d)) return "CURRENT_TIMESTAMP";
  if (/^true$/i.test(d)) return "1";
  if (/^false$/i.test(d)) return "0";
  return d;
}

function transformValue(val) {
  if (val === null || val === undefined) return null;
  if (Buffer.isBuffer(val)) return val;
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) return JSON.stringify(val);
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "object") return JSON.stringify(val);
  return val;
}

function groupBy(rows, key) {
  return rows.reduce((acc, r) => {
    (acc[r[key]] ??= []).push(r);
    return acc;
  }, {});
}

async function main() {
  const pgClient = new Client(CLOUD);
  await pgClient.connect();
  console.log("Connected to cloud Postgres.");

  if (FRESH) {
    for (const ext of ["", "-wal", "-shm", "-journal"]) {
      const p = DB_PATH + ext;
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    console.log("Removed existing local DB (--fresh).");
  }
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = OFF");

  const tablesRes = await pgClient.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema='public' AND table_type='BASE TABLE'
    ORDER BY table_name`);
  const tableNames = tablesRes.rows.map((r) => r.table_name);
  console.log(`Found ${tableNames.length} tables in cloud DB.`);

  const colsRes = await pgClient.query(`
    SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, ordinal_position
    FROM information_schema.columns
    WHERE table_schema='public'
    ORDER BY table_name, ordinal_position`);

  const pkRes = await pgClient.query(`
    SELECT tc.table_name, kcu.column_name, kcu.ordinal_position
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type='PRIMARY KEY' AND tc.table_schema='public'
    ORDER BY tc.table_name, kcu.ordinal_position`);

  const fkRes = await pgClient.query(`
    SELECT
      tc.table_name, kcu.column_name,
      ccu.table_name AS ref_table, ccu.column_name AS ref_column,
      rc.delete_rule
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.referential_constraints rc
      ON tc.constraint_name = rc.constraint_name AND tc.table_schema = rc.constraint_schema
    JOIN information_schema.constraint_column_usage ccu
      ON rc.unique_constraint_name = ccu.constraint_name AND rc.unique_constraint_schema = ccu.constraint_schema
    WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public'
    ORDER BY tc.table_name, kcu.ordinal_position`);

  const uniqRes = await pgClient.query(`
    SELECT tc.table_name, tc.constraint_name, kcu.column_name, kcu.ordinal_position
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type='UNIQUE' AND tc.table_schema='public'
    ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position`);

  const columnsByTable = groupBy(colsRes.rows, "table_name");
  const pkByTable = groupBy(pkRes.rows, "table_name");
  const fkByTable = groupBy(fkRes.rows, "table_name");
  const uniqRowsByTable = groupBy(uniqRes.rows, "table_name");

  function buildCreateTable(table) {
    const cols = columnsByTable[table] || [];
    const pkCols = (pkByTable[table] || []).map((r) => r.column_name);
    const fks = fkByTable[table] || [];
    const uniqGroups = {};
    for (const r of uniqRowsByTable[table] || []) {
      (uniqGroups[r.constraint_name] ??= []).push(r.column_name);
    }

    const pkColDef = pkCols.length === 1 ? cols.find((c) => c.column_name === pkCols[0]) : null;
    const isSingleSerialIntPk =
      !!pkColDef && pkColDef.data_type === "integer" && !!pkColDef.column_default && /^nextval\(/i.test(pkColDef.column_default);

    const colDefs = cols.map((c) => {
      const parts = [`"${c.column_name}"`];
      if (isSingleSerialIntPk && c.column_name === pkCols[0]) {
        parts.push("INTEGER PRIMARY KEY AUTOINCREMENT");
      } else {
        parts.push(mapType(c));
        if (c.is_nullable === "NO") parts.push("NOT NULL");
        const def = cleanDefault(c.column_default);
        if (def !== null) parts.push(`DEFAULT ${def}`);
      }
      return parts.join(" ");
    });

    const tableConstraints = [];
    if (!isSingleSerialIntPk && pkCols.length > 0) {
      tableConstraints.push(`PRIMARY KEY (${pkCols.map((c) => `"${c}"`).join(", ")})`);
    }
    for (const colsInGroup of Object.values(uniqGroups)) {
      tableConstraints.push(`UNIQUE (${colsInGroup.map((c) => `"${c}"`).join(", ")})`);
    }
    for (const fk of fks) {
      let clause = `FOREIGN KEY ("${fk.column_name}") REFERENCES "${fk.ref_table}"("${fk.ref_column}")`;
      if (fk.delete_rule === "CASCADE") clause += " ON DELETE CASCADE";
      tableConstraints.push(clause);
    }

    return `CREATE TABLE "${table}" (\n  ${[...colDefs, ...tableConstraints].join(",\n  ")}\n)`;
  }

  sqlite.exec("BEGIN");
  for (const table of tableNames) {
    sqlite.exec(`DROP TABLE IF EXISTS "${table}"`);
    sqlite.exec(buildCreateTable(table));
  }
  sqlite.exec("COMMIT");
  console.log("Local SQLite schema created.");

  const counts = [];
  for (const table of tableNames) {
    const cols = (columnsByTable[table] || []).map((c) => c.column_name);
    const dataRes = await pgClient.query(`SELECT * FROM "${table}"`);
    const insertSql = `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(",")}) VALUES (${cols.map(() => "?").join(",")})`;
    const stmt = sqlite.prepare(insertSql);
    const insertMany = sqlite.transaction((rows) => {
      for (const row of rows) stmt.run(cols.map((c) => transformValue(row[c])));
    });
    insertMany(dataRes.rows);
    const sqliteCount = sqlite.prepare(`SELECT COUNT(*) AS c FROM "${table}"`).get().c;
    counts.push({ table, pg: dataRes.rowCount, sqlite: sqliteCount, ok: dataRes.rowCount === sqliteCount });
  }

  sqlite.pragma("foreign_keys = ON");
  const violations = sqlite.pragma("foreign_key_check");

  console.log("\n--- Row count verification ---");
  let anyMismatch = false;
  for (const c of counts) {
    if (!c.ok) anyMismatch = true;
    console.log(`${c.ok ? "OK      " : "MISMATCH"}  ${c.table}: postgres=${c.pg} sqlite=${c.sqlite}`);
  }
  if (violations.length > 0) {
    console.warn("\nFOREIGN KEY VIOLATIONS DETECTED:", violations);
  } else {
    console.log("\nNo foreign key violations.");
  }

  await pgClient.end();
  sqlite.close();
  console.log(`\nDone. Local DB at: ${DB_PATH}`);
  if (anyMismatch) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
