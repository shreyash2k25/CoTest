import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";

export const hasDb = Boolean(process.env.DATABASE_URL);

// One connection pinned to a throwaway schema with all migrations applied, so tests never touch real tables.
export async function setupTestDb(): Promise<{ db: PoolClient; teardown: () => Promise<void> }> {
  const { getPool } = await import("../../src/db/client.js");
  const db = await getPool().connect();
  const schema = `cotest_test_${randomBytes(4).toString("hex")}`;
  await db.query(`create schema ${schema}`);
  await db.query(`set search_path to ${schema}`);
  const { migrate } = await import("../../src/db/migrate.js");
  await migrate(db);
  return {
    db,
    teardown: async () => {
      await db.query(`drop schema ${schema} cascade`);
      db.release();
      await getPool().end();
    },
  };
}
