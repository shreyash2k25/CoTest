import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { ClientBase } from "pg";

export const MIGRATIONS_DIR = fileURLToPath(new URL("./migrations/", import.meta.url));

// Applies each unapplied *.sql file in name order, one transaction per file. Returns the names applied.
export async function migrate(db: ClientBase, dir = MIGRATIONS_DIR): Promise<string[]> {
  await db.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await db.query("select name from schema_migrations")).rows.map((r) => r.name));
  const applied: string[] = [];
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    await db.query("begin");
    try {
      await db.query(await readFile(`${dir}/${file}`, "utf8"));
      await db.query("insert into schema_migrations (name) values ($1)", [file]);
      await db.query("commit");
      applied.push(file);
    } catch (err) {
      await db.query("rollback");
      throw err;
    }
  }
  return applied;
}
