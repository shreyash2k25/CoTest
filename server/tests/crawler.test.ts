import { existsSync } from "node:fs";
import { chromium } from "playwright";
import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { loginAs } from "./helpers/auth.js";
import { startFixtureServer } from "./helpers/fixtureServer.js";
import { hasDb, setupTestDb } from "./helpers/testDb.js";

const hasBrowser = Boolean(process.env.CHROMIUM_EXECUTABLE_PATH) || existsSync(chromium.executablePath());

type Agent = Awaited<ReturnType<typeof loginAs>>["agent"];

async function waitForCrawl(agent: Agent, id: string) {
  for (let i = 0; i < 100; i++) {
    const res = await agent.get(`/api/crawls/${id}`);
    if (res.body.status !== "running") return res.body;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("crawl did not finish in 30s");
}

describe.skipIf(!hasDb)("crawler", () => {
  let db: PoolClient;
  let teardown: () => Promise<void>;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    ({ db, teardown } = await setupTestDb());
      app = createApp(db, { allowPrivateCrawl: false }); // default settings: private addresses blocked
  });
  afterAll(() => teardown());

  it("requires login", async () => {
    const { default: request } = await import("supertest");
    expect((await request(app).post("/api/crawls").send({ url: "https://example.com" })).status).toBe(401);
  });

  it("rejects bad and private URLs with 400 by default", async () => {
    const { agent } = await loginAs(app, db, "ssrf@example.com");
    for (const url of ["not a url", "http://localhost:3000/", "http://127.0.0.1/", "http://169.254.169.254/", "file:///etc/passwd"]) {
      expect((await agent.post("/api/crawls").send({ url })).status, url).toBe(400);
    }
    const { rows } = await db.query("select count(*)::int as n from crawls");
    expect(rows[0].n).toBe(0);
  });

  it("refuses a second crawl while one is running", async () => {
    const open = createApp(db, { allowPrivateCrawl: true });
    const { agent, userId } = await loginAs(open, db, "busy@example.com");
    await db.query("insert into crawls (user_id, start_url) values ($1, 'http://127.0.0.1:1/')", [userId]);
    expect((await agent.post("/api/crawls").send({ url: "http://127.0.0.1:1/" })).status).toBe(409);
  });

  it("hides a crawl from other users, shows it to its owner and to admins, 404s bad ids", async () => {
    const owner = await loginAs(app, db, "owner@example.com");
    const other = await loginAs(app, db, "other@example.com");
    const admin = await loginAs(app, db, "root@example.com", "admin");
    const { rows } = await db.query(
      "insert into crawls (user_id, start_url, status) values ($1, 'https://example.com/', 'done') returning id",
      [owner.userId],
    );
    const url = `/api/crawls/${rows[0].id}`;
    expect((await owner.agent.get(url)).status).toBe(200);
    expect((await admin.agent.get(url)).status).toBe(200);
    expect((await other.agent.get(url)).status).toBe(404);
    expect((await owner.agent.get("/api/crawls/not-a-uuid")).status).toBe(404);
    expect((await owner.agent.get("/api/crawls/00000000-0000-4000-8000-000000000000")).status).toBe(404);
  });

  describe.skipIf(!hasBrowser)("in a real browser", () => {
    let agent: Agent;
    let fixtures: Awaited<ReturnType<typeof startFixtureServer>>;

    beforeAll(async () => {
      fixtures = await startFixtureServer();
      ({ agent } = await loginAs(createApp(db, { allowPrivateCrawl: true }), db, "crawler@example.com"));
    }, 30_000);
    afterAll(() => fixtures.close());

    it("extracts forms and fields with their attributes", async () => {
      const start = await agent.post("/api/crawls").send({ url: `${fixtures.base}/forms.html` });
      expect(start.status).toBe(202);
      const crawl = await waitForCrawl(agent, start.body.id);

      expect(crawl.status).toBe("done");
      expect(crawl.pages).toHaveLength(1);
      const [page] = crawl.pages;
      expect(page.title).toBe("Fixture forms");
      expect(page.forms).toHaveLength(2); // the input outside any <form> is ignored

      const [login, profile] = page.forms;
      expect(login).toMatchObject({ domId: "login", method: "post", action: `${fixtures.base}/login` });
      expect(login.fields.map((f: { name: string | null }) => f.name)).toEqual(["email", "password", "remember", null]); // hidden csrf excluded
      const [email, password, remember, signIn] = login.fields;
      expect(email).toMatchObject({ type: "email", label: "Email address", placeholder: "you@example.com", required: true });
      expect(password).toMatchObject({ type: "password", label: "Password", required: true, minLength: 8, maxLength: 64 });
      expect(remember).toMatchObject({ type: "checkbox", label: "Remember me", value: "yes", required: false });
      expect(signIn).toMatchObject({ tag: "button", type: "submit", label: "Sign in" });

      expect(profile.fields).toHaveLength(6);
      const [age, country, bio, free, pro, save] = profile.fields;
      expect(age).toMatchObject({ type: "number", min: "18", max: "120", label: "Age" });
      expect(country).toMatchObject({ tag: "select", type: "select", label: "Country" });
      expect(country.options.map((o: { value: string }) => o.value)).toEqual(["", "np", "in"]);
      expect(bio).toMatchObject({ tag: "textarea", label: "Short bio", maxLength: 500 });
      expect([free.value, pro.value]).toEqual(["free", "pro"]);
      expect(save).toMatchObject({ type: "submit", label: "Save" });
    }, 60_000);

    it("finishes with zero forms for a page that has none", async () => {
      const start = await agent.post("/api/crawls").send({ url: `${fixtures.base}/plain.html` });
      const crawl = await waitForCrawl(agent, start.body.id);
      expect(crawl.status).toBe("done");
      expect(crawl.pages[0].forms).toEqual([]);
    }, 60_000);

    it("marks the crawl failed, with a reason, when the site is unreachable", async () => {
      const start = await agent.post("/api/crawls").send({ url: "http://127.0.0.1:1/" });
      const crawl = await waitForCrawl(agent, start.body.id);
      expect(crawl.status).toBe("failed");
      expect(crawl.error).toBeTruthy();
    }, 60_000);
  });
});
