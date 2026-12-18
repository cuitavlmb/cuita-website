import pool from "./db";

// When the super admin gets a new username, every "created by / edited by / added by ..." text that holds the old name
// ("Super Admin" or the previous username) is rewritten to the new one, so the whole app shows one name.
const BY_COLUMN = /^(created_by|last_edited_by|edited_by|added_by|collected_by|marked_by|reviewed_by|replied_by|assigned_by|updated_by|uploaded_by)$/i;

export async function renameSuperAdminEverywhere(newName: string, oldNames: string[]): Promise<number> {
  const olds = [...new Set(oldNames.filter(n => n && n !== newName))];
  if (olds.length === 0) return 0;
  // find the columns first (before the transaction takes the database lock)
  const tables = (await pool.query(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`)).rows as { name: string }[];
  const targets: { table: string; column: string }[] = [];
  for (const t of tables) {
    const cols = (await pool.query(`PRAGMA table_info("${t.name.replace(/"/g, '""')}")`)).rows as { name: string }[];
    for (const c of cols) if (BY_COLUMN.test(c.name)) targets.push({ table: t.name, column: c.name });
  }
  let changed = 0;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const { table, column } of targets) {
      const q = `UPDATE "${table.replace(/"/g, '""')}" SET "${column.replace(/"/g, '""')}" = $1 WHERE "${column.replace(/"/g, '""')}" IN (${olds.map((_, i) => "$" + (i + 2)).join(",")})`;
      const r = await client.query(q, [newName, ...olds]);
      changed += r.rowCount ?? 0;
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  return changed;
}
