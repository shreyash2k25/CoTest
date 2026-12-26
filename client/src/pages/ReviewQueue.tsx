import { useState } from "react";

type CaseStatus = "Needs Review" | "Approved" | "Rejected";

type ReviewCase = {
  id: string;
  name: string;
  src: string;
  route: string;
  why: string;
  steps: string[];
  code: string;
  status: CaseStatus;
};

const INITIAL_CASES: ReviewCase[] = [
  {
    id: "TC-104",
    name: "Checkout coupon validation",
    src: "Rules + LLM",
    route: "POST /api/checkout/coupon",
    why: "Expired promo codes return inline validation without clearing the cart.",
    steps: [
      "Open /checkout with 2 items.",
      "Apply the code EXPIRED25.",
      "Check the error shows and subtotal stays $148.00.",
    ],
    code: `test('TC-104: Checkout coupon validation', async ({ page }) => {\n  await page.goto('/checkout');\n  await page.getByLabel('Promo code').fill('EXPIRED25');\n  await page.getByRole('button', { name: 'Apply' }).click();\n  await expect(page.getByRole('alert')).toBeVisible();\n  await expect(page.getByTestId('subtotal')).toHaveText('$148.00');\n});`,
    status: "Needs Review",
  },
  {
    id: "TC-105",
    name: "OAuth callback state check",
    src: "Deterministic",
    route: "GET /auth/github/callback",
    why: "A tampered state value must be refused.",
    steps: [
      "Call the callback with a wrong state.",
      "Check the response is 403.",
    ],
    code: `test('TC-105: OAuth callback state check', async ({ page }) => {\n  const res = await page.request.get('/auth/github/callback?code=x&state=bad');\n  expect(res.status()).toBe(403);\n});`,
    status: "Needs Review",
  },
  {
    id: "TC-106",
    name: "Team invite role permissions",
    src: "Rules + LLM",
    route: "POST /api/org/invites",
    why: "Viewers must not be able to invite members.",
    steps: [
      "Sign in as a viewer.",
      "Post an invite.",
      "Check the response is 403.",
    ],
    code: `test('TC-106: Team invite role permissions', async ({ page }) => {\n  const res = await page.request.post('/api/org/invites', { data: { email: 'a@acme.dev' } });\n  expect(res.status()).toBe(403);\n});`,
    status: "Needs Review",
  },
  {
    id: "TC-107",
    name: "Billing invoice PDF download",
    src: "Deterministic",
    route: "GET /api/invoices/inv_902.pdf",
    why: "The invoice downloads as a PDF.",
    steps: [
      "Request the invoice.",
      "Check status and content type.",
    ],
    code: `test('TC-107: Billing invoice PDF download', async ({ page }) => {\n  const res = await page.request.get('/api/invoices/inv_902.pdf');\n  expect(res.headers()['content-type']).toContain('application/pdf');\n});`,
    status: "Needs Review",
  },
  {
    id: "TC-108",
    name: "Password reset rate-limit",
    src: "Rules + LLM",
    route: "POST /api/auth/reset",
    why: "Repeated reset requests are throttled.",
    steps: [
      "Send 6 reset requests.",
      "Check the last returns 429.",
    ],
    code: `test('TC-108: Password reset rate-limit', async ({ page }) => {\n  let res;\n  for (let i = 0; i < 6; i++) res = await page.request.post('/api/auth/reset', { data: { email: 'a@acme.dev' } });\n  expect(res.status()).toBe(429);\n});`,
    status: "Needs Review",
  },
];

const STATUS_CLASS: Record<CaseStatus, string> = {
  "Needs Review": "ws-warn",
  Approved: "ws-ok",
  Rejected: "ws-fail",
};

const TABS: Array<"All" | CaseStatus> = [
  "All",
  "Needs Review",
  "Approved",
  "Rejected",
];

export default function ReviewQueue() {
  const [cases, setCases] = useState<ReviewCase[]>(INITIAL_CASES);
  const [tab, setTab] = useState<"All" | CaseStatus>("All");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftCode, setDraftCode] = useState("");

  const countFor = (target: "All" | CaseStatus) =>
    cases.filter((c) => target === "All" || c.status === target).length;

  const approvedCount = countFor("Approved");
  const loweredQuery = query.trim().toLowerCase();
  const visible = cases.filter(
    (c) =>
      (tab === "All" || c.status === tab) &&
      `${c.id} ${c.name} ${c.route}`.toLowerCase().includes(loweredQuery),
  );

  const selected = cases.find((c) => c.id === selectedId) ?? null;

  function setCaseStatus(id: string, status: CaseStatus) {
    setCases((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status } : c)),
    );
  }

  function startEdit(c: ReviewCase) {
    setDraftCode(c.code);
    setEditing(true);
  }

  function saveEdit(id: string) {
    setCases((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, code: draftCode, status: "Needs Review" } : c,
      ),
    );
    setEditing(false);
  }

  return (
    <div className={selected ? "ws-review ws-open" : "ws-review"}>
      <main className="ws-main">
        <div className="ws-row">
          <div>
            <h1>Review &amp; Run</h1>
            <small className="ws-mono">
              staging.acme.dev · {cases.length} generated test cases
            </small>
          </div>
          <button
            type="button"
            className="ws-btn"
            disabled={approvedCount === 0}
          >
            ▷ Run Approved ({approvedCount})
          </button>
        </div>

        <div className="ws-row">
          <div className="ws-tabs" role="tablist" aria-label="Filter test cases">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={tab === t ? "on" : undefined}
                onClick={() => setTab(t)}
              >
                {t} ({countFor(t)})
              </button>
            ))}
          </div>
          <input
            className="ws-input"
            placeholder="Search cases"
            aria-label="Search cases"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <section
          className="ws-card"
          style={{ padding: 0, overflow: "hidden" }}
        >
          {visible.length === 0 ? (
            <div className="ws-tr">No matching cases</div>
          ) : (
            visible.map((c) => (
              <div
                key={c.id}
                className={selected?.id === c.id ? "ws-tr sel" : "ws-tr"}
              >
                <div>
                  <b>
                    {c.id} · {c.name}
                  </b>
                  <br />
                  <small className="ws-mono">
                    {c.src} · {c.route}
                  </small>
                </div>
                <span className={STATUS_CLASS[c.status]}>{c.status}</span>
                <button
                  type="button"
                  className="ws-text-btn"
                  onClick={() => {
                    setSelectedId(c.id);
                    setEditing(false);
                  }}
                >
                  View
                </button>
              </div>
            ))
          )}
        </section>

        <small className="ws-mono">
          Showing {visible.length} of {cases.length} cases
        </small>
      </main>

      {selected && (
        <aside className="ws-drawer" aria-label={`Details for ${selected.id}`}>
          <div className="ws-row">
            <small className="ws-mono">
              {selected.id} · {selected.src} ·{" "}
              <span className={STATUS_CLASS[selected.status]}>
                {selected.status}
              </span>
            </small>
            <button
              type="button"
              className="ws-text-btn"
              aria-label="Close"
              onClick={() => {
                setSelectedId(null);
                setEditing(false);
              }}
            >
              ✕
            </button>
          </div>

          <div>
            <h2>{selected.name}</h2>
            <small className="ws-mono">{selected.route}</small>
          </div>

          <div className="ws-row" style={{ justifyContent: "start" }}>
            {editing ? (
              <>
                <button
                  type="button"
                  className="ws-btn"
                  onClick={() => saveEdit(selected.id)}
                >
                  Save changes
                </button>
                <button
                  type="button"
                  className="ws-text-btn"
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="ws-btn ws-btn-ok"
                  onClick={() => setCaseStatus(selected.id, "Approved")}
                >
                  ✓ Approve
                </button>
                <button
                  type="button"
                  className="ws-text-btn"
                  onClick={() => startEdit(selected)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="ws-text-btn ws-fail"
                  onClick={() => setCaseStatus(selected.id, "Rejected")}
                >
                  ✕ Reject
                </button>
              </>
            )}
          </div>

          <small className="ws-mono">ASSERTION RATIONALE</small>
          <div>{selected.why}</div>

          <small className="ws-mono">PLAYWRIGHT STEPS</small>
          {selected.steps.map((step, index) => (
            <div className="ws-step-card" key={step}>
              <span className="ws-acc">0{index + 1}</span> {step}
            </div>
          ))}

          <small className="ws-mono">SPEC PREVIEW</small>
          {editing ? (
            <textarea
              className="ws-textarea"
              aria-label="Spec code"
              value={draftCode}
              onChange={(e) => setDraftCode(e.target.value)}
            />
          ) : (
            <pre className="ws-card ws-code-preview">{selected.code}</pre>
          )}
        </aside>
      )}
    </div>
  );
}
