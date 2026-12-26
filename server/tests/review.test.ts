import type { PoolClient } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loginAs } from "./helpers/auth.js";
import { field, seedForm } from "./helpers/seed.js";
import { hasDb, setupTestDb } from "./helpers/testDb.js";

describe.skipIf(!hasDb)("review queue API", () => {
  let db: PoolClient;
  let teardown: () => Promise<void>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    ({ db, teardown } = await setupTestDb());
    app = createApp(db, { llmProvider: null });
  });
  afterAll(() => teardown());

  const loginFields = () => [
    field({ type: "email", label: "Email", name: "email", required: true }),
    field({ type: "password", label: "Password", name: "pw", required: true, minlength: 8 }),
    field({ tag: "button", type: "submit", label: "Sign in" }),
  ];

  async function seedPendingCases(agent: ReturnType<typeof request.agent>, userId: string) {
    const formId = await seedForm(db, userId, loginFields());
    const gen = await agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" });
    expect(gen.status).toBe(201);
    const list = await agent.get("/api/review?status=pending");
    expect(list.status).toBe(200);
    return list.body.cases as Array<{
      id: string;
      formId: string;
      category: string;
      description: string;
      steps: unknown[];
      expected: Record<string, unknown>;
      status: string;
      valid: boolean;
    }>;
  }

  it("requires authentication", async () => {
    expect((await request(app).get("/api/review")).status).toBe(401);
    expect(
      (await request(app).post("/api/review/00000000-0000-4000-8000-000000000000/decision").send({ decision: "accept", reviewMs: 1000 }))
        .status,
    ).toBe(401);
  });

  it("accepts a pending case, records review_ms and reviewed_at, and refuses re-review with 409", async () => {
    const { agent, userId } = await loginAs(app, db, "rev-accept@example.com");
    const cases = await seedPendingCases(agent, userId);
    const target = cases[0];

    const accept = await agent.post(`/api/review/${target.id}/decision`).send({ decision: "accept", reviewMs: 3420 });
    expect(accept.status).toBe(200);
    expect(accept.body).toMatchObject({ id: target.id, status: "accepted_unchanged", reviewMs: 3420 });
    expect(accept.body.reviewedAt).toBeTruthy();

    // Cannot re-review an already reviewed case.
    const retry = await agent.post(`/api/review/${target.id}/decision`).send({ decision: "reject", reviewMs: 500 });
    expect(retry.status).toBe(409);
  });

  it("rejects a pending case and excludes it from pending queue", async () => {
    const { agent, userId } = await loginAs(app, db, "rev-reject@example.com");
    const cases = await seedPendingCases(agent, userId);
    const target = cases[0];

    const reject = await agent.post(`/api/review/${target.id}/decision`).send({ decision: "reject", reviewMs: 1200 });
    expect(reject.status).toBe(200);
    expect(reject.body).toMatchObject({ id: target.id, status: "rejected", reviewMs: 1200 });

    const pending = await agent.get("/api/review?status=pending");
    expect(pending.body.cases.some((c: { id: string }) => c.id === target.id)).toBe(false);
  });

  it("validates edited cases with Zod and recomputes locator validity", async () => {
    const { agent, userId } = await loginAs(app, db, "rev-edit@example.com");
    const cases = await seedPendingCases(agent, userId);
    const target = cases[0];

    // Invalid schema edit -> 400 with field errors, case remains pending.
    const bad = await agent.post(`/api/review/${target.id}/decision`).send({
      decision: "edit",
      reviewMs: 2000,
      category: "invalid_cat",
      description: "",
      steps: [],
      expected: {},
    });
    expect(bad.status).toBe(400);
    expect(bad.body.fields).toBeTruthy();

    // Valid edit referencing a nonexistent locator -> accepted_edited with valid=false.
    const edited = await agent.post(`/api/review/${target.id}/decision`).send({
      decision: "edit",
      reviewMs: 4500,
      category: "other",
      description: "Edited description with bad locator",
      steps: [{ locator: { by: "label", value: "Nonexistent", exact: true }, action: "fill", input: "x" }],
      expected: { type: "validation_error" },
    });
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({
      id: target.id,
      status: "accepted_edited",
      description: "Edited description with bad locator",
      valid: false,
      reviewMs: 4500,
    });
  });

  it("hides other users' test cases and allows admin to view", async () => {
    const owner = await loginAs(app, db, "rev-owner@example.com");
    const other = await loginAs(app, db, "rev-other@example.com");
    const admin = await loginAs(app, db, "rev-admin@example.com", "admin");
    const cases = await seedPendingCases(owner.agent, owner.userId);
    const target = cases[0];

    expect((await other.agent.post(`/api/review/${target.id}/decision`).send({ decision: "accept", reviewMs: 100 })).status).toBe(404);
    const otherList = await other.agent.get("/api/review");
    expect(otherList.body.cases.some((c: { id: string }) => c.id === target.id)).toBe(false);

    const adminList = await admin.agent.get("/api/review");
    expect(adminList.body.cases.some((c: { id: string }) => c.id === target.id)).toBe(true);
  }, 15_000);

  it("requires non-negative integer reviewMs", async () => {
    const { agent, userId } = await loginAs(app, db, "rev-ms@example.com");
    const cases = await seedPendingCases(agent, userId);
    expect((await agent.post(`/api/review/${cases[0].id}/decision`).send({ decision: "accept", reviewMs: -5 })).status).toBe(400);
    expect((await agent.post(`/api/review/${cases[0].id}/decision`).send({ decision: "accept" })).status).toBe(400);
  });
});
