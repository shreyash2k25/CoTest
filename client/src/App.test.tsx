import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

type Route = { status?: number; body?: unknown };

// Fake backend: unmocked requests fail loudly instead of silently passing.
function mockApi(routes: Record<string, Route>) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const r = routes[key];
    if (!r) throw new Error(`unmocked request: ${key}`);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status ?? 200 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const renderApp = (path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const user = { id: "1", email: "tester@x.com", role: "user" };
const admin = { id: "2", email: "boss@x.com", role: "admin" };
const health = { "GET /api/health": { body: { status: "ok" } } };
const signedOut = { "GET /api/auth/me": { status: 401, body: { error: "Not authenticated" } } };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("landing page", () => {
  it("renders the public landing page at / for signed-out visitors and toggles theme", async () => {
    mockApi(signedOut);
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "CRAWL. DRAFT." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log In" }).getAttribute("href")).toBe("/login");

    const toggle = screen.getByRole("button", { name: "Switch color theme" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
  });

  it("shows Open Dashboard link when signed in", async () => {
    mockApi({ "GET /api/auth/me": { body: user } });
    renderApp("/");
    expect((await screen.findByRole("link", { name: "Open Dashboard" })).getAttribute("href")).toBe("/overview");
  });
});

describe("route guard", () => {
  it("redirects a signed-out visitor from /overview to the login page", async () => {
    mockApi(signedOut);
    renderApp("/overview");
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByText("Pull the cord to hide your password. Access is invite-only.")).toBeTruthy();
  });

  it("sends a non-admin away from /admin without calling the admin API", async () => {
    const fetchMock = mockApi({ ...health, "GET /api/auth/me": { body: user } });
    renderApp("/admin");
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/admin"))).toBe(false);
  });
});

describe("crawl and generate", () => {
  it("validates URL on client before calling the API", async () => {
    const fetchMock = mockApi({ "GET /api/auth/me": { body: user } });
    renderApp("/crawl");
    await screen.findByRole("heading", { name: "Crawl & Generate" });

    fireEvent.change(screen.getByLabelText("Target URL"), { target: { value: "not-a-url" } });
    fireEvent.click(screen.getByRole("button", { name: "Start Crawl" }));
    expect(screen.getByRole("alert").textContent).toBe("Enter a valid http:// or https:// URL");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/crawls"))).toBe(false);
  });

  it("crawls a URL, shows fields, and generates AI test cases", async () => {
    mockApi({
      "GET /api/auth/me": { body: user },
      "POST /api/crawls": { status: 202, body: { id: "c1", status: "running" } },
      "GET /api/crawls/c1": {
        body: {
          id: "c1",
          userId: "1",
          startUrl: "http://localhost:5173/demo-forms.html",
          status: "done",
          error: null,
          createdAt: "2026-12-26T00:00:00Z",
          finishedAt: "2026-12-26T00:00:01Z",
          pages: [
            {
              id: "p1",
              url: "http://localhost:5173/demo-forms.html",
              title: "CoTest Demo Application",
              depth: 0,
              forms: [
                {
                  id: "form-1",
                  pageId: "p1",
                  formIndex: 0,
                  domId: "login",
                  action: "/login",
                  method: "post",
                  fields: [
                    {
                      id: "f1",
                      position: 0,
                      tag: "input",
                      type: "email",
                      name: "email",
                      domId: "email",
                      label: "Email address",
                      placeholder: "you@example.com",
                      value: null,
                      required: true,
                      minLength: null,
                      maxLength: null,
                      min: null,
                      max: null,
                      pattern: null,
                      options: null,
                      kind: "email",
                      locator: { by: "label", value: "Email address", exact: true },
                      confidence: "low",
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
      "POST /api/forms/form-1/generate": {
        status: 201,
        body: { runId: "r1", method: "llm", status: "ok", created: 1, invalid: 0, skipped: [], model: "openai/gpt-oss-120b", durationMs: 1200 },
      },
      "GET /api/forms/form-1/tests": {
        body: {
          runs: [{ id: "r1", method: "llm", status: "ok", error: null, model: "openai/gpt-oss-120b", durationMs: 1200, skipped: [], createdAt: "2026-12-26T00:00:02Z" }],
          cases: [
            {
              id: "tc1",
              runId: "r1",
              position: 0,
              source: "llm",
              category: "required",
              description: "Rejects empty email",
              steps: [{ locator: { by: "label", value: "Email address", exact: true }, action: "fill", input: "" }],
              expected: { type: "validation_error" },
              valid: true,
              status: "pending",
            },
          ],
        },
      },
    });

    renderApp("/crawl");
    await screen.findByRole("heading", { name: "Crawl & Generate" });

    fireEvent.click(screen.getByRole("button", { name: "Use demo HTML (/demo-forms.html)" }));
    fireEvent.click(screen.getByRole("button", { name: "Start Crawl" }));

    expect(await screen.findByText("CoTest Demo Application")).toBeTruthy();
    expect(screen.getByText("low confidence")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Generate with AI (Groq)" }));
    expect(await screen.findByText("Rejects empty email")).toBeTruthy();
    expect(screen.getAllByText("AI · LLM").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("pending")).toBeTruthy();
    expect(screen.getByText("Valid")).toBeTruthy();
    expect(screen.getByText("Run #1")).toBeTruthy();
  });
});

describe("review queue", () => {
  const sampleQueue = [
    {
      id: "tc-1",
      runId: "r1",
      formId: "form-1",
      formDomId: "login",
      pageUrl: "http://localhost:5173/demo-forms.html",
      position: 0,
      source: "llm",
      category: "required",
      description: "Rejects empty email",
      steps: [{ locator: { by: "label", value: "Email", exact: true }, action: "fill", input: "" }],
      expected: { type: "validation_error" },
      valid: true,
      status: "pending",
      reviewedAt: null,
      reviewMs: null,
      model: "openai/gpt-oss-120b",
      createdAt: "2026-12-26T00:00:00Z",
    },
    {
      id: "tc-2",
      runId: "r1",
      formId: "form-1",
      formDomId: "profile",
      pageUrl: "http://localhost:5173/demo-forms.html",
      position: 1,
      source: "rule",
      category: "range",
      description: "Rejects age below 18",
      steps: [{ locator: { by: "label", value: "Age", exact: true }, action: "fill", input: "10" }],
      expected: { type: "validation_error" },
      valid: true,
      status: "pending",
      reviewedAt: null,
      reviewMs: null,
      model: null,
      createdAt: "2026-12-26T00:00:00Z",
    },
  ];

  it("loads cases from API, approves one with reviewMs, and enables Run Approved", async () => {
    const fetchMock = mockApi({
      "GET /api/auth/me": { body: user },
      "GET /api/review": { body: { cases: sampleQueue } },
      "POST /api/review/tc-1/decision": {
        body: {
          ...sampleQueue[0],
          status: "accepted_unchanged",
          reviewedAt: "2026-12-26T00:01:00Z",
          reviewMs: 1200,
        },
      },
    });
    renderApp("/review");
    expect(await screen.findByText("Rejects empty email")).toBeTruthy();

    const runButton = screen.getByRole("button", { name: "▷ Run Approved (0)" }) as HTMLButtonElement;
    expect(runButton.disabled).toBe(true);

    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    expect(await screen.findByText("STEPS")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "✓ Approve" }));
    const updatedRun = (await screen.findByRole("button", { name: "▷ Run Approved (1)" })) as HTMLButtonElement;
    expect(updatedRun.disabled).toBe(false);

    const decisionCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/review/tc-1/decision"));
    expect(decisionCall).toBeTruthy();
    const body = JSON.parse(String(decisionCall?.[1]?.body));
    expect(body.decision).toBe("accept");
    expect(typeof body.reviewMs).toBe("number");
  });

  it("filters cases by search query", async () => {
    mockApi({
      "GET /api/auth/me": { body: user },
      "GET /api/review": { body: { cases: sampleQueue } },
    });
    renderApp("/review");
    await screen.findByText("Rejects empty email");

    fireEvent.change(screen.getByLabelText("Search cases"), { target: { value: "age" } });
    expect(screen.getByText("Showing 1 of 2 cases")).toBeTruthy();
  });
});

describe("role-aware nav", () => {
  it("hides the Admin link from a user", async () => {
    mockApi({ ...health, "GET /api/auth/me": { body: user } });
    renderApp("/overview");
    await screen.findByText("tester@x.com");
    expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
  });

  it("shows the Admin link to an admin", async () => {
    mockApi({ ...health, "GET /api/auth/me": { body: admin } });
    renderApp("/overview");
    expect(await screen.findByRole("link", { name: "Admin" })).toBeTruthy();
  });
});

describe("login form", () => {
  it("toggles password visibility when pulling the lamp cord", async () => {
    mockApi(signedOut);
    renderApp("/login");
    const passwordInput = (await screen.findByLabelText("Password")) as HTMLInputElement;
    const cord = screen.getByRole("button", { name: "Hide password" });

    expect(passwordInput.type).toBe("text");
    expect(cord.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(cord);
    expect(passwordInput.type).toBe("password");
    expect(cord.getAttribute("aria-pressed")).toBe("true");
    expect(cord.getAttribute("aria-label")).toBe("Show password");

    fireEvent.click(cord);
    expect(passwordInput.type).toBe("text");
    expect(cord.getAttribute("aria-pressed")).toBe("false");
  });

  it("validates on the client and does not call the API", async () => {
    const fetchMock = mockApi(signedOut);
    renderApp("/login");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Enter a valid email address")).toBeTruthy();
    expect(screen.getByText("Password is required")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/auth/login"))).toBe(false);
  });

  it("shows an error for bad credentials and disables submit while pending", async () => {
    mockApi({ ...signedOut, "POST /api/auth/login": { status: 401, body: { error: "Invalid email or password" } } });
    renderApp("/login");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-pass" } });
    const button = screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement;
    fireEvent.click(button);
    expect(button.disabled).toBe(true);
    expect((await screen.findByRole("alert")).textContent).toBe("Invalid email or password");
    expect(button.disabled).toBe(false);
  });

  it("signs in, lands on Overview, and logs out back to the landing page", async () => {
    mockApi({
      ...signedOut,
      ...health,
      "POST /api/auth/login": { body: user },
      "POST /api/auth/logout": { status: 204 },
    });
    renderApp("/login");
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "tester@x.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("heading", { name: "CRAWL. DRAFT." })).toBeTruthy();
  });
});
