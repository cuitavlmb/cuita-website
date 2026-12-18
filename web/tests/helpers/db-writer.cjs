// Child process for the two-copies test: opens the shared database like the app does and runs read-then-write transactions.
// argv: dbPath, mode ("immediate" = what the app now sends, "deferred" = a plain BEGIN), rounds
const Database = require("better-sqlite3");
const [dbPath, mode, roundsArg] = process.argv.slice(2);
const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 8000");
db.pragma("synchronous = NORMAL");
let failures = 0, done = 0;
for (let i = 0; i < Number(roundsArg); i++) {
  try {
    db.exec(mode === "immediate" ? "BEGIN IMMEDIATE" : "BEGIN");
    const row = db.prepare("SELECT n FROM counter WHERE id = 1").get();   // read ...
    db.prepare("UPDATE counter SET n = ? WHERE id = 1").run(row.n + 1);    // ... then write
    db.exec("COMMIT");
    done++;
  } catch (e) {
    failures++;
    try { db.exec("ROLLBACK"); } catch { /* no transaction open */ }
  }
}
process.stdout.write(JSON.stringify({ done, failures }));
