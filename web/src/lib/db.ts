import Database from "better-sqlite3";
import path from "node:path";

// In Next.js dev mode, modules hot-reload and recreate the db on every change.
// This singleton survives across reloads (mirrors the old pg Pool singleton pattern).
const globalForDb = globalThis as typeof globalThis & { _sqliteDb?: Database.Database };

const DB_PATH = path.isAbsolute(process.env.SQLITE_DB_PATH || "")
  ? process.env.SQLITE_DB_PATH!
  : path.join(process.cwd(), process.env.SQLITE_DB_PATH || "./data/school.db");

if (!globalForDb._sqliteDb) {
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  // Several copies of the app may share this file: wait for another copy's write instead of failing at once.
  db.pragma("busy_timeout = 8000");
  db.pragma("synchronous = NORMAL");   // safe in WAL mode, faster commits
  db.pragma("foreign_keys = ON");
  // Postgres LPAD(str, len, pad) has no SQLite equivalent — registered once so call
  // sites that used it don't need rewriting beyond dropping the ::text cast.
  db.function("lpad", (str: unknown, len: unknown, pad: unknown) => {
    const s = String(str ?? "");
    const targetLen = Number(len ?? 0);
    const padChar = String(pad ?? " ") || " ";
    if (s.length >= targetLen) return s;
    const padding = padChar.repeat(Math.ceil((targetLen - s.length) / padChar.length)).slice(0, targetLen - s.length);
    return padding + s;
  });
  globalForDb._sqliteDb = db;
}

const db = globalForDb._sqliteDb!;

// Postgres positional params are $1,$2,... and may repeat the same index within a
// query (binding by index, not occurrence). better-sqlite3's numbered placeholders
// (?1,?2,...) look like a direct match but are actually NAMED parameters under the
// hood — they require an object keyed by index ({1: val}), not positional array/spread
// binding, and throw "Too many parameter values were provided" if you spread an array
// at them. So instead we expand every $N occurrence into a plain anonymous `?` and
// build a parallel values array in occurrence order — this naturally replicates
// Postgres's by-index reuse (the same $N appearing twice just pushes its value twice)
// while using the positional array binding that already works for anonymous `?`.
function translateQuery(text: string, params: unknown[]): { sql: string; values: unknown[] } {
  const values: unknown[] = [];
  const sql = text.replace(/\$(\d+)/g, (_match, numStr: string) => {
    const idx = parseInt(numStr, 10) - 1;
    values.push(params[idx]);
    return "?";
  });
  return { sql, values };
}

type QueryResult<T> = { rows: T[]; rowCount?: number };

const TX_CONTROL = /^(BEGIN|COMMIT|ROLLBACK)\b/i;

function runStatement<T = any>(text: string, params?: unknown[]): QueryResult<T> {
  const trimmed = text.trim();
  if (TX_CONTROL.test(trimmed)) {
    // BEGIN takes the write lock straight away (and waits for it), so a transaction that reads and then writes can never
    // fail halfway because another copy of the app wrote in between.
    const isPlainBegin = /^BEGIN\b/i.test(trimmed) && !/^BEGIN\s+(IMMEDIATE|EXCLUSIVE)\b/i.test(trimmed);
    db.exec(isPlainBegin ? "BEGIN IMMEDIATE" : trimmed);
    return { rows: [] };
  }

  const { sql, values } = translateQuery(text, params ?? []);
  const stmt = db.prepare(sql);
  // better-sqlite3 only accepts numbers/strings/bigints/buffers/null as bind values —
  // unlike pg, it rejects raw JS booleans outright. Postgres boolean columns are now
  // INTEGER (0/1) in SQLite anyway, so this coercion matches the storage type too.
  const safeValues = values.map((p) => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p;
  });

  if (stmt.reader) {
    const rows = stmt.all(...safeValues) as T[];
    return { rows };
  }
  const info = stmt.run(...safeValues);
  return { rows: [], rowCount: info.changes };
}

// better-sqlite3 is a single synchronous connection (unlike pg's connection pool), so
// concurrent requests that open an explicit transaction (pool.connect() -> BEGIN ...
// COMMIT/ROLLBACK -> release()) must be serialized — otherwise two transactions could
// interleave across `await` boundaries and corrupt each other's state. This mutex
// queues both connect()-held sessions and one-off pool.query() calls so nothing runs
// concurrently on the shared connection.
class Mutex {
  private tail: Promise<unknown> = Promise.resolve();
  acquire(): Promise<() => void> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const ready = this.tail.then(() => release);
    this.tail = next;
    return ready;
  }
}

const mutex = new Mutex();

async function query<T = any>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
  const release = await mutex.acquire();
  try {
    return runStatement<T>(text, params);
  } finally {
    release();
  }
}

interface PoolClient {
  query: <T = any>(text: string, params?: unknown[]) => Promise<QueryResult<T>>;
  release: (err?: unknown) => void;
}

async function connect(): Promise<PoolClient> {
  const release = await mutex.acquire();
  let released = false;
  return {
    query: async <T = any>(text: string, params?: unknown[]) => runStatement<T>(text, params),
    release: () => {
      if (released) return;
      released = true;
      release();
    },
  };
}

const pool = {
  query,
  connect,
};

export default pool;
export { query };
