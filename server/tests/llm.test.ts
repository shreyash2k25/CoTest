import type { PoolClient } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { StoredForm } from "../src/modules/crawler/service.js";
import { generateLlmBased } from "../src/modules/generation/llm/generate.js";
import { createGroqProvider, type LlmProvider } from "../src/providers/llm.js";
import { loginAs } from "./helpers/auth.js";
import { field, seedForm } from "./helpers/seed.js";
import { hasDb, setupTestDb } from "./helpers/testDb.js";

const sampleForm: StoredForm = {
  id: "00000000-0000-4000-8000-000000000001",
  domId: "login-form",
  pageId: "00000000-0000-4000-8000-000000000002",
  fields: [
    {
      id: "f1",
      position: 0,
      tag: "input",
      type: "email",
      name: "email",
      label: "Email",
      value: null,
      required: true,
      minLength: null,
      maxLength: null,
      min: null,
      max: null,
      pattern: null,
      options: null,
      kind: "email",
      locator: { by: "label", value: "Email", exact: true },
      confidence: "high",
    },
    {
      id: "f2",
      position: 1,
      tag: "button",
      type: "submit",
      name: null,
      label: "Sign in",
      value: null,
      required: false,
      minLength: null,
      maxLength: null,
      min: null,
      max: null,
      pattern: null,
      options: null,
      kind: "submit",
      locator: { by: "role", role: "button", name: "Sign in", exact: true },
      confidence: "high",
    },
  ],
};

function fakeProvider(response: string | Error, model = "fake-groq-model"): LlmProvider {
  return {
    model,
    async complete() {
      if (response instanceof Error) throw response;
      return { text: response, model };
    },
  };
}

const goodPayload = JSON.stringify({
  reasoning: "1. Login form with required email and Sign in button.",
  cases: [
    {
      source: "llm",
      category: "required",
      description: "Rejects empty email submission",
      steps: [
        { locator: { by: "label", value: "Email", exact: true }, action: "fill", input: "" },
        { locator: { by: "role", role: "button", name: "Sign in", exact: true }, action: "click" },
      ],
      expected: { type: "validation_error", locator: { by: "label", value: "Email", exact: true } },
    },
  ],
});

const inventedFieldPayload = JSON.stringify({
  reasoning: "Tests a field that does not exist in the crawled form.",
  cases: [
    {
      source: "llm",
      category: "other",
      description: "Fills nonexistent coupon field",
      steps: [
        { locator: { by: "label", value: "Coupon code", exact: true }, action: "fill", input: "SAVE10" },
        { locator: { by: "role", role: "button", name: "Sign in", exact: true }, action: "click" },
      ],
      expected: { type: "validation_error" },
    },
  ],
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("generateLlmBased (unit)", () => {
  it("parses valid JSON including markdown code fences", async () => {
    const result = await generateLlmBased(sampleForm, fakeProvider(`\`\`\`json\n${goodPayload}\n\`\`\``));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.cases).toHaveLength(1);
    expect(result.cases[0].source).toBe("llm");
    expect(result.model).toBe("fake-groq-model");
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("returns ok=false on malformed JSON", async () => {
    const result = await generateLlmBased(sampleForm, fakeProvider("{ not valid json"));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/Invalid JSON/i);
  });

  it("returns ok=false when JSON fails test-case schema validation", async () => {
    const result = await generateLlmBased(sampleForm, fakeProvider(JSON.stringify({ cases: [{ description: "missing fields" }] })));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/schema validation/i);
  });

  it("returns ok=false when provider throws", async () => {
    const result = await generateLlmBased(sampleForm, fakeProvider(new Error("rate limit exceeded")));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe("rate limit exceeded");
  });
});

describe("createGroqProvider", () => {
  it("sends chat completion request with Bearer auth and json_object format", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          model: "llama-3.3-70b-versatile",
          choices: [{ message: { content: goodPayload } }],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const provider = createGroqProvider("test-key", "llama-3.3-70b-versatile");
    const res = await provider.complete("hello");
    expect(res).toEqual({ text: goodPayload, model: "llama-3.3-70b-versatile" });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    const sent = JSON.parse(String(init.body));
    expect(sent.response_format).toEqual({ type: "json_object" });
  });

  it("throws a readable error when Groq returns non-OK", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { message: "Invalid API key" } }), { status: 401 })),
    );
    const provider = createGroqProvider("bad-key");
    await expect(provider.complete("hello")).rejects.toThrow("Invalid API key");
  });
});

describe.skipIf(!hasDb)("LLM generation API", () => {
  let db: PoolClient;
  let teardown: () => Promise<void>;

  beforeAll(async () => {
    ({ db, teardown } = await setupTestDb());
  });
  afterAll(() => teardown());

  const loginFields = () => [
    field({ type: "email", label: "Email", name: "email", required: true }),
    field({ tag: "button", type: "submit", label: "Sign in" }),
  ];

  it("stores valid LLM cases with source='llm' and valid=true", async () => {
    const app = createApp(db, { llmProvider: fakeProvider(goodPayload) });
    const { agent, userId } = await loginAs(app, db, "llm-good@example.com");
    const formId = await seedForm(db, userId, loginFields());

    const res = await agent.post(`/api/forms/${formId}/generate`).send({ method: "llm" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ method: "llm", status: "ok", created: 1, invalid: 0, model: "fake-groq-model" });

    const list = await agent.get(`/api/forms/${formId}/tests`);
    expect(list.body.runs[0]).toMatchObject({ method: "llm", status: "ok", error: null, model: "fake-groq-model" });
    expect(list.body.cases[0]).toMatchObject({ source: "llm", valid: true, status: "pending" });
  });

  it("stores zero cases and a failed run when LLM returns bad JSON", async () => {
    const app = createApp(db, { llmProvider: fakeProvider("not json at all") });
    const { agent, userId } = await loginAs(app, db, "llm-bad@example.com");
    const formId = await seedForm(db, userId, loginFields());

    const res = await agent.post(`/api/forms/${formId}/generate`).send({ method: "llm" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ method: "llm", status: "failed", created: 0, invalid: 0 });
    expect(res.body.error).toMatch(/Invalid JSON/i);

    const list = await agent.get(`/api/forms/${formId}/tests`);
    expect(list.body.runs[0]).toMatchObject({ method: "llm", status: "failed" });
    expect(list.body.runs[0].error).toMatch(/Invalid JSON/i);
    expect(list.body.cases).toHaveLength(0);
  });

  it("stores invented-field cases with valid=false", async () => {
    const app = createApp(db, { llmProvider: fakeProvider(inventedFieldPayload) });
    const { agent, userId } = await loginAs(app, db, "llm-inv@example.com");
    const formId = await seedForm(db, userId, loginFields());

    const res = await agent.post(`/api/forms/${formId}/generate`).send({ method: "llm" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ method: "llm", status: "ok", created: 1, invalid: 1 });

    const list = await agent.get(`/api/forms/${formId}/tests`);
    expect(list.body.cases[0]).toMatchObject({ source: "llm", valid: false, status: "pending" });
  });

  it("returns 503 when GROQ_API_KEY is missing, leaving rule-based generation unaffected", async () => {
    const app = createApp(db, { llmProvider: null });
    const { agent, userId } = await loginAs(app, db, "llm-nokey@example.com");
    const formId = await seedForm(db, userId, loginFields());

    const llmRes = await agent.post(`/api/forms/${formId}/generate`).send({ method: "llm" });
    expect(llmRes.status).toBe(503);
    expect(llmRes.body.error).toMatch(/GROQ_API_KEY/i);

    const ruleRes = await agent.post(`/api/forms/${formId}/generate`).send({ method: "rule" });
    expect(ruleRes.status).toBe(201);
    expect(ruleRes.body).toMatchObject({ method: "rule", status: "ok" });
  });
});
