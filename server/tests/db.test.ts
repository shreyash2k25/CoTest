import { randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hasDb = Boolean(process.env.DATABASE_URL);

// Each run works in its own throwaway schema, so it never touches real tables.
describe.skipIf(!hasDb)("migrations", () => {
  let db: PoolClient;
  let schema: string;
  let getPool: typeof import("../src/db/client.js").getPool;
  let migrate: typeof import("../src/db/migrate.js").migrate;

  beforeAll(async () => {
    ({ getPool } = await import("../src/db/client.js"));
    ({ migrate } = await import("../src/db/migrate.js"));
    db = await getPool().connect();
    schema = `cotest_test_${randomBytes(4).toString("hex")}`;
    await db.query(`create schema ${schema}`);
    await db.query(`set search_path to ${schema}`);
  });

  afterAll(async () => {
    await db.query(`drop schema ${schema} cascade`);
    db.release();
    await getPool().end();
  });

  it("applies once, then is a no-op", async () => {
    expect(await migrate(db)).toEqual(["001_users.sql"]);
    expect(await migrate(db)).toEqual([]);
  });

  it("users table enforces role, lowercase email and unique email", async () => {
    const insert = (email: string, role = "user") =>
      db.query("insert into users (email, password_hash, role) values ($1, 'x', $2)", [email, role]);
    await insert("a@b.com");
    await expect(insert("a@b.com")).rejects.toThrow(/unique/);
    await expect(insert("C@b.com")).rejects.toThrow(/check/);
    await expect(insert("d@b.com", "root")).rejects.toThrow(/check/);
  });
});
