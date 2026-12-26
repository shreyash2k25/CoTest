import { existsSync } from "node:fs";
import type { PoolClient } from "pg";
import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { resolveLocator } from "../src/modules/crawler/locator.js";
import type { Locator } from "../src/schemas/testCase.js";
import { loginAs } from "./helpers/auth.js";
import { startFixtureServer } from "./helpers/fixtureServer.js";
import { field, seedForm } from "./helpers/seed.js";
import { hasDb, setupTestDb } from "./helpers/testDb.js";

const hasBrowser = Boolean(process.env.CHROMIUM_EXECUTABLE_PATH) || existsSync(chromium.executablePath());

type Case = { category: string; description: string; steps: { locator: Locator; action: string; input?: string }[]; expected: { locator?: Locator }; valid: boolean; status: string; source: string; runId: string };

describe.skipIf(!hasDb)("generation API", () => {
  let db: PoolClient;
  let teardown: () => Promise<void>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    ({ db, teardown } = await setupTestDb());
    app = createApp(db, { allowPrivateCrawl: true });
  });
  afterAll(() => teardown());

  const loginForm = () => [
    field({ type: "email", label: "Email", name: "email", required: true }),
    field({ type: "password", label: "Password", name: "pw", required: true, minlength: 8, maxlength: 64 }),
    field({ type: "number", label: "Age", name: "age", min: "18", max: "120" }),
    field({ type: "checkbox", label: "Subscribe", name: "sub", value: "y" }),
    field({ tag: "button", type: "submit", label: "Sign in" }),
  ];

  it("requires login", async () => {
    const { default: request } = await import("supertest");
    expect((await request(app).post("/api/forms/00000000-0000-4000-8000-000000000000/generate").send({ method: "rule" })).status).toBe(401);
  });

  it("generates rule-based cases for a form, stores them as pending, and lists them - with no LLM configured", async () => {
    const { agent, userId } = await loginAs(app, db, "gen@example.com");
    const formId = await seedForm(db, userId, loginForm());

    const res = await agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ method: "rule", created: 10, invalid: 0, skipped: [] });

    const list = await agent.get(`/api/forms/${formId}/tests`);
    expect(list.status).toBe(200);
    expect(list.body.runs).toHaveLength(1);
    const cases: Case[] = list.body.cases;
    expect(cases).toHaveLength(10);
    expect(cases.every((c) => c.source === "rule" && c.status === "pending" && c.valid)).toBe(true);
    expect(cases.map((c) => c.category)).toEqual(["valid", "required", "format", "required", "min_length", "max_length", "valid", "range", "range", "valid"]);
    expect(cases[0].steps.at(-1)).toMatchObject({ action: "click", locator: { by: "role", name: "Sign in" } });
  });

  it("keeps earlier runs when generating again", async () => {
    const { agent, userId } = await loginAs(app, db, "again@example.com");
    const formId = await seedForm(db, userId, loginForm());
    await agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" });
    await agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" });
    const list = await agent.get(`/api/forms/${formId}/tests`);
    expect(list.body.runs).toHaveLength(2);
    expect(list.body.cases).toHaveLength(20);
    expect(new Set(list.body.cases.map((c: Case) => c.runId)).size).toBe(2);
  });

  it("reports why a form produced nothing, instead of failing", async () => {
    const { agent, userId } = await loginAs(app, db, "nosubmit@example.com");
    const formId = await seedForm(db, userId, [field({ type: "email", label: "Email", name: "e" })]);
    const res = await agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" });
    expect(res.status).toBe(201);
    expect(res.body.created).toBe(0);
    expect(res.body.skipped[0]).toMatch(/submit/i);
  });

  it("rejects an unknown method, and hides other users' forms", async () => {
    const owner = await loginAs(app, db, "owner2@example.com");
    const other = await loginAs(app, db, "other2@example.com");
    const admin = await loginAs(app, db, "root2@example.com", "admin");
    const formId = await seedForm(db, owner.userId, loginForm());

    expect((await owner.agent.post(`/api/forms/${formId}/generate`).send({ method: "magic" })).status).toBe(400);
    expect((await owner.agent.post(`/api/forms/${formId}/generate`).send({})).status).toBe(400);
    expect((await other.agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" })).status).toBe(404);
    expect((await other.agent.get(`/api/forms/${formId}/tests`)).status).toBe(404);
    expect((await owner.agent.post("/api/forms/not-a-uuid/generate").send({ method: "rule" })).status).toBe(404);
    expect((await admin.agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" })).status).toBe(201);
  });

  describe.skipIf(!hasBrowser)("after a real crawl, in a real browser", () => {
    let fixtures: Awaited<ReturnType<typeof startFixtureServer>>;
    beforeAll(async () => {
      fixtures = await startFixtureServer();
    });
    afterAll(() => fixtures.close());

    it("every locator in every generated case finds exactly one element in its form", async () => {
      const { agent } = await loginAs(app, db, "chain@example.com");
      const start = await agent.post("/api/crawls").send({ url: `${fixtures.base}/forms.html` });
      let crawl;
      for (let i = 0; i < 100; i++) {
        crawl = (await agent.get(`/api/crawls/${start.body.id}`)).body;
        if (crawl.status !== "running") break;
        await new Promise((r) => setTimeout(r, 300));
      }
      expect(crawl.status).toBe("done");
      const forms: { id: string; domId: string }[] = crawl.pages[0].forms;

      const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
      try {
        const page = await browser.newPage();
        await page.goto(`${fixtures.base}/forms.html`);
        const created: number[] = [];
        for (const form of forms) {
          const gen = await agent.post(`/api/forms/${form.id}/generate`).send({ method: "rule" });
          expect(gen.status).toBe(201);
          expect(gen.body.invalid).toBe(0);
          created.push(gen.body.created);
          const { cases }: { cases: Case[] } = (await agent.get(`/api/forms/${form.id}/tests`)).body;
          const scope = page.locator(`form#${form.domId}`);
          for (const c of cases) {
            for (const loc of [...c.steps.map((s) => s.locator), ...(c.expected.locator ? [c.expected.locator] : [])]) {
              expect(await resolveLocator(scope, loc).count(), `${c.description} -> ${JSON.stringify(loc)}`).toBe(1);
            }
          }
        }
        expect(created).toEqual([7, 9]); // login form, profile form
      } finally {
        await browser.close();
      }
    }, 90_000);
  });
});
