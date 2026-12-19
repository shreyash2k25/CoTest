import bcrypt from "bcryptjs";
import type { PoolClient } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { hasDb, setupTestDb } from "./helpers/testDb.js";

describe.skipIf(!hasDb)("auth", () => {
  let db: PoolClient;
  let teardown: () => Promise<void>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    ({ db, teardown } = await setupTestDb());
    app = createApp(db, { allowRegistration: true });
  });
  afterAll(() => teardown());

  it("register is refused with 403 when registration is disabled, before validation", async () => {
    const closed = createApp(db, { allowRegistration: false });
    const valid = await request(closed).post("/api/auth/register").send({ email: "new@example.com", password: "password123" });
    const invalid = await request(closed).post("/api/auth/register").send({});
    expect(valid.status).toBe(403);
    expect(invalid.status).toBe(403);
    const { rows } = await db.query("select 1 from users where email = 'new@example.com'");
    expect(rows).toHaveLength(0);
  });

  const creds = { email: "tester@example.com", password: "correct-horse" };

  it("register creates a 'user', hashes the password, ignores a role in the body, and logs in", async () => {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/register").send({ ...creds, role: "admin" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: creds.email, role: "user" });
    expect(res.body.password_hash).toBeUndefined();

    const { rows } = await db.query("select password_hash from users where email = $1", [creds.email]);
    expect(rows[0].password_hash).not.toContain(creds.password);
    expect(rows[0].password_hash.startsWith("$2")).toBe(true);

    expect((await agent.get("/api/auth/me")).body.email).toBe(creds.email);
  });

  it("rejects a duplicate email, case-insensitively", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "TESTER@Example.com", password: "another-pass" });
    expect(res.status).toBe(409);
  });

  it("returns 400 with field errors for invalid register and login bodies", async () => {
    const reg = await request(app).post("/api/auth/register").send({ email: "nope", password: "short" });
    expect(reg.status).toBe(400);
    expect(Object.keys(reg.body.fields)).toEqual(expect.arrayContaining(["email", "password"]));

    const log = await request(app).post("/api/auth/login").send({});
    expect(log.status).toBe(400);
    expect(log.body.fields.email).toBeDefined();

    const malformed = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad");
    expect(malformed.status).toBe(400);
  });

  it("login: wrong password and unknown email get the identical 401", async () => {
    const wrong = await request(app).post("/api/auth/login").send({ ...creds, password: "wrong-password" });
    const unknown = await request(app).post("/api/auth/login").send({ email: "ghost@example.com", password: "whatever1" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);

    const ok = await request(app).post("/api/auth/login").send(creds);
    expect(ok.status).toBe(200);
    expect(ok.headers["set-cookie"]?.[0]).toMatch(/HttpOnly/i);
  });

  it("me: 401 without a cookie or with a tampered one; logout ends the session", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    expect((await request(app).get("/api/auth/me").set("Cookie", "cotest_token=garbage")).status).toBe(401);

    const agent = request.agent(app);
    await agent.post("/api/auth/login").send(creds);
    expect((await agent.get("/api/auth/me")).status).toBe(200);
    expect((await agent.post("/api/auth/logout")).status).toBe(204);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("a deleted user's existing cookie stops working", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({ email: "temp@example.com", password: "temporary1" });
    await db.query("delete from users where email = 'temp@example.com'");
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("admin route: 401 anonymous, 403 for a user, 200 for an admin", async () => {
    expect((await request(app).get("/api/admin/ping")).status).toBe(401);

    const user = request.agent(app);
    await user.post("/api/auth/login").send(creds);
    expect((await user.get("/api/admin/ping")).status).toBe(403);

    await db.query("insert into users (email, password_hash, role) values ('boss@example.com', $1, 'admin')", [
      await bcrypt.hash("admin-password", 4),
    ]);
    const admin = request.agent(app);
    await admin.post("/api/auth/login").send({ email: "boss@example.com", password: "admin-password" });
    expect((await admin.get("/api/admin/ping")).status).toBe(200);
  });
});
