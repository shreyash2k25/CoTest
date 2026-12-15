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

describe("route guard", () => {
  it("redirects a signed-out visitor to the login page", async () => {
    mockApi(signedOut);
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
  });

  it("sends a non-admin away from /admin without calling the admin API", async () => {
    const fetchMock = mockApi({ ...health, "GET /api/auth/me": { body: user } });
    renderApp("/admin");
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/admin"))).toBe(false);
  });
});

describe("role-aware nav", () => {
  it("hides the Admin link from a user", async () => {
    mockApi({ ...health, "GET /api/auth/me": { body: user } });
    renderApp("/");
    await screen.findByText("tester@x.com");
    expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
  });

  it("shows the Admin link to an admin", async () => {
    mockApi({ ...health, "GET /api/auth/me": { body: admin } });
    renderApp("/");
    expect(await screen.findByRole("link", { name: "Admin" })).toBeTruthy();
  });
});

describe("login form", () => {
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

  it("signs in, lands on Overview, and logs out back to the login page", async () => {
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
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
  });
});
