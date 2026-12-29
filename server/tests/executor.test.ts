import { existsSync } from "node:fs";
import type { PoolClient } from "pg";
import { chromium } from "playwright";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { executeCases } from "../src/modules/execution/run.js";
import { loginAs } from "./helpers/auth.js";
import { startFixtureServer } from "./helpers/fixtureServer.js";
import { field, seedForm } from "./helpers/seed.js";
import { hasDb, setupTestDb } from "./helpers/testDb.js";

const hasBrowser = Boolean(process.env.CHROMIUM_EXECUTABLE_PATH) || existsSync(chromium.executablePath());

describe.skipIf(!hasBrowser)("executeCases (Playwright)", () => {
  let fixtures: Awaited<ReturnType<typeof startFixtureServer>>;
  let browser: Awaited<ReturnType<typeof chromium.launch>>;

  beforeAll(async () => {
    fixtures = await startFixtureServer();
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  });

  afterAll(async () => {
    await browser?.close();
    await fixtures?.close();
  });

  it("distinguishes pass, fail (assertion mismatch), and error (missing locator) without aborting", async () => {
    const url = `${fixtures.base}/executor.html`;
    const results = await executeCases(
      browser,
      url,
      { domId: "valid-form", formIndex: 0 },
      [
        {
          id: "case-pass-validation",
          steps: [
            { locator: { by: "label", value: "Email", exact: true }, action: "fill", input: "" },
            { locator: { by: "role", role: "button", name: "Submit", exact: true }, action: "click" },
          ],
          expected: { type: "validation_error", locator: { by: "label", value: "Email", exact: true } },
        },
        {
          id: "case-error-missing-locator",
          steps: [
            { locator: { by: "label", value: "Does Not Exist", exact: true }, action: "fill", input: "x" },
            { locator: { by: "role", role: "button", name: "Submit", exact: true }, action: "click" },
          ],
          expected: { type: "validation_error" },
        },
        {
          id: "case-pass-redirect",
          steps: [
            { locator: { by: "label", value: "Email", exact: true }, action: "fill", input: "qa@example.com" },
            { locator: { by: "role", role: "button", name: "Submit", exact: true }, action: "click" },
          ],
          expected: { type: "redirect" },
        },
      ],
      1500,
    );

    expect(results.map((r) => [r.testCaseId, r.outcome])).toEqual([
      ["case-pass-validation", "pass"],
      ["case-error-missing-locator", "error"],
      ["case-pass-redirect", "pass"],
    ]);
  }, 30_000);

  it("reports 'fail' (not 'error') on a form with broken validation", async () => {
    const url = `${fixtures.base}/executor.html`;
    const [result] = await executeCases(
      browser,
      url,
      { domId: "broken-form", formIndex: 1 },
      [
        {
          id: "case-broken-validation",
          steps: [
            { locator: { by: "label", value: "Username", exact: true }, action: "fill", input: "" },
            { locator: { by: "role", role: "button", name: "Save", exact: true }, action: "click" },
          ],
          expected: { type: "validation_error" },
        },
      ],
      1500,
    );

    expect(result.outcome).toBe("fail");
  }, 20_000);
});

describe.skipIf(!hasDb)("execution API", () => {
  let db: PoolClient;
  let teardown: () => Promise<void>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    ({ db, teardown } = await setupTestDb());
    app = createApp(db, { allowPrivateCrawl: true, llmProvider: null });
  });
  afterAll(() => teardown());

  it("requires auth", async () => {
    expect((await request(app).post("/api/executions").send({ formId: "00000000-0000-4000-8000-000000000000" })).status).toBe(401);
    expect((await request(app).get("/api/executions/00000000-0000-4000-8000-000000000000")).status).toBe(401);
  });

  it("ignores pending and rejected cases and executes only approved ones", async () => {
    const { agent, userId } = await loginAs(app, db, "exec-only@example.com");
    const formId = await seedForm(db, userId, [
      field({ type: "email", label: "Email", name: "email", required: true }),
      field({ tag: "button", type: "submit", label: "Submit" }),
    ]);

    const gen = await agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" });
    expect(gen.status).toBe(201);

    // No approved cases yet -> run finishes immediately with 0 totalCases.
    const start = await agent.post("/api/executions").send({ formId });
    expect(start.status).toBe(202);
    expect(start.body).toMatchObject({ status: "done", totalCases: 0 });

    const fetched = await agent.get(`/api/executions/${start.body.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.results).toHaveLength(0);
  }, 15_000);
});
