import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasDb, setupTestDb } from "./helpers/testDb.js";

describe.skipIf(!hasDb)("migrations", () => {
  let db: PoolClient;
  let teardown: () => Promise<void>;

  beforeAll(async () => {
    ({ db, teardown } = await setupTestDb());
  });
  afterAll(() => teardown());

  it("is a no-op when run again", async () => {
    const { migrate } = await import("../src/db/migrate.js");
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
