import { useEffect, useState } from "react";
import { ApiError } from "../api/client";
import {
  listReviewQueue,
  submitReviewDecision,
  type ReviewQueueItem,
  type ReviewStatus,
} from "../api/review";

type TabFilter = "All" | "Needs Review" | "Approved" | "Rejected";

const TABS: TabFilter[] = ["All", "Needs Review", "Approved", "Rejected"];

const STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: "Needs Review",
  accepted_unchanged: "Approved",
  accepted_edited: "Approved (Edited)",
  rejected: "Rejected",
};

const STATUS_CLASS: Record<ReviewStatus, string> = {
  pending: "ws-warn",
  accepted_unchanged: "ws-ok",
  accepted_edited: "ws-ok",
  rejected: "ws-fail",
};

function matchesTab(status: ReviewStatus, tab: TabFilter): boolean {
  if (tab === "All") return true;
  if (tab === "Needs Review") return status === "pending";
  if (tab === "Approved") return status === "accepted_unchanged" || status === "accepted_edited";
  return status === "rejected";
}

function formatEditableJson(c: ReviewQueueItem): string {
  return JSON.stringify(
    {
      category: c.category,
      description: c.description,
      steps: c.steps,
      expected: c.expected,
    },
    null,
    2,
  );
}

export default function ReviewQueue() {
  const [cases, setCases] = useState<ReviewQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<TabFilter>("All");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openedAt, setOpenedAt] = useState<number>(Date.now());
  const [editing, setEditing] = useState(false);
  const [draftJson, setDraftJson] = useState("");
  const [actionError, setActionError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    listReviewQueue()
      .then((res) => {
        if (!cancelled) setCases(res.cases);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof ApiError ? err.message : "Failed to load review queue");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const countFor = (target: TabFilter) => cases.filter((c) => matchesTab(c.status, target)).length;
  const approvedCount = countFor("Approved");
  const loweredQuery = query.trim().toLowerCase();
  const visible = cases.filter(
    (c) =>
      matchesTab(c.status, tab) &&
      `${c.id} ${c.description} ${c.category} ${c.formDomId ?? ""} ${c.pageUrl}`.toLowerCase().includes(loweredQuery),
  );

  const selected = cases.find((c) => c.id === selectedId) ?? null;

  function openCase(c: ReviewQueueItem) {
    setSelectedId(c.id);
    setOpenedAt(Date.now());
    setEditing(false);
    setActionError("");
  }

  function closeDrawer() {
    setSelectedId(null);
    setEditing(false);
    setActionError("");
  }

  function applyUpdated(updated: {
    id: string;
    status: ReviewStatus;
    valid: boolean;
    category: string;
    description: string;
    steps: ReviewQueueItem["steps"];
    expected: ReviewQueueItem["expected"];
    reviewedAt: string;
    reviewMs: number;
  }) {
    setCases((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
  }

  async function decide(id: string, decision: "accept" | "reject") {
    const reviewMs = Math.max(0, Date.now() - openedAt);
    setSubmitting(true);
    setActionError("");
    try {
      const updated = await submitReviewDecision(id, { decision, reviewMs });
      applyUpdated(updated);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to save decision");
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(c: ReviewQueueItem) {
    setDraftJson(formatEditableJson(c));
    setEditing(true);
    setActionError("");
  }

  async function saveEditAndApprove(id: string) {
    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(draftJson);
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        setActionError("Edited JSON must be an object with category, description, steps, and expected.");
        return;
      }
      parsed = raw as Record<string, unknown>;
    } catch (err) {
      setActionError(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }

    const reviewMs = Math.max(0, Date.now() - openedAt);
    setSubmitting(true);
    setActionError("");
    try {
      const updated = await submitReviewDecision(id, {
        decision: "edit",
        reviewMs,
        category: parsed.category as string,
        description: parsed.description as string,
        steps: parsed.steps as ReviewQueueItem["steps"],
        expected: parsed.expected as ReviewQueueItem["expected"],
      });
      applyUpdated(updated);
      setEditing(false);
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldDetail = err.fields
          ? ` (${Object.entries(err.fields)
              .map(([k, msgs]) => `${k}: ${msgs.join(", ")}`)
              .join("; ")})`
          : "";
        setActionError(`${err.message}${fieldDetail}`);
      } else {
        setActionError("Failed to save edited test case");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={selected ? "ws-review ws-open" : "ws-review"}>
      <main className="ws-main">
        <div className="ws-row">
          <div>
            <h1>Review &amp; Run</h1>
            <small className="ws-mono">
              {cases.length} generated test {cases.length === 1 ? "case" : "cases"}
            </small>
          </div>
          <button
            type="button"
            className="ws-btn"
            disabled={approvedCount === 0}
            title="Execution runner lands in T13"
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

        {loadError && (
          <p className="ws-fail" role="alert" style={{ margin: 0 }}>
            {loadError}
          </p>
        )}

        <section className="ws-card" style={{ padding: 0, overflow: "hidden" }}>
          {loading ? (
            <div className="ws-tr ws-mono">Loading review queue…</div>
          ) : visible.length === 0 ? (
            <div className="ws-tr">No matching cases</div>
          ) : (
            visible.map((c) => (
              <div
                key={c.id}
                className={selected?.id === c.id ? "ws-tr sel" : "ws-tr"}
              >
                <div>
                  <div className="ws-row" style={{ justifyContent: "start", gap: 8 }}>
                    <span className={c.source === "llm" ? "ws-badge ws-badge-ai" : "ws-badge ws-badge-rule"}>
                      {c.source === "llm" ? "AI · LLM" : "Rule"}
                    </span>
                    <span className={c.valid ? "ws-badge ws-badge-ok" : "ws-badge ws-badge-fail"}>
                      {c.valid ? "Valid" : "Invalid locator"}
                    </span>
                    <b>{c.description}</b>
                  </div>
                  <small className="ws-mono">
                    {c.category} · {c.formDomId ? `#${c.formDomId}` : "form"} · {c.pageUrl}
                  </small>
                </div>
                <span className={STATUS_CLASS[c.status]}>{STATUS_LABEL[c.status]}</span>
                <button
                  type="button"
                  className="ws-text-btn"
                  onClick={() => openCase(c)}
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
              {selected.source === "llm" ? "AI · LLM" : "Rule"} ·{" "}
              <span className={STATUS_CLASS[selected.status]}>
                {STATUS_LABEL[selected.status]}
              </span>
            </small>
            <button
              type="button"
              className="ws-text-btn"
              aria-label="Close"
              onClick={closeDrawer}
            >
              ✕
            </button>
          </div>

          <div>
            <h2>{selected.description}</h2>
            <small className="ws-mono">
              {selected.category} · {selected.formDomId ? `#${selected.formDomId}` : "form"} · {selected.pageUrl}
            </small>
          </div>

          {selected.status === "pending" ? (
            <div className="ws-row" style={{ justifyContent: "start" }}>
              {editing ? (
                <>
                  <button
                    type="button"
                    className="ws-btn ws-btn-ok"
                    disabled={submitting}
                    onClick={() => saveEditAndApprove(selected.id)}
                  >
                    {submitting ? "Saving…" : "Save & Approve"}
                  </button>
                  <button
                    type="button"
                    className="ws-text-btn"
                    disabled={submitting}
                    onClick={() => {
                      setEditing(false);
                      setActionError("");
                    }}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="ws-btn ws-btn-ok"
                    disabled={submitting}
                    onClick={() => decide(selected.id, "accept")}
                  >
                    ✓ Approve
                  </button>
                  <button
                    type="button"
                    className="ws-text-btn"
                    disabled={submitting}
                    onClick={() => startEdit(selected)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="ws-text-btn ws-fail"
                    disabled={submitting}
                    onClick={() => decide(selected.id, "reject")}
                  >
                    ✕ Reject
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="ws-mono">
              Reviewed
              {selected.reviewMs != null ? ` in ${(selected.reviewMs / 1000).toFixed(1)}s` : ""}
              {selected.reviewedAt ? ` · ${new Date(selected.reviewedAt).toLocaleString()}` : ""}
            </div>
          )}

          {actionError && (
            <p className="ws-fail" role="alert" style={{ margin: 0 }}>
              {actionError}
            </p>
          )}

          <small className="ws-mono">STEPS</small>
          {selected.steps.map((step, index) => (
            <div className="ws-step-card ws-mono" key={`${selected.id}-${index}`}>
              <span className="ws-acc">0{index + 1}</span> {step.action} ({JSON.stringify(step.locator)}
              {step.input !== undefined ? `, ${JSON.stringify(step.input)}` : ""})
            </div>
          ))}

          <small className="ws-mono">EXPECTED</small>
          <div className="ws-step-card ws-mono">{JSON.stringify(selected.expected)}</div>

          <small className="ws-mono">{editing ? "EDIT TEST CASE JSON" : "TEST CASE JSON"}</small>
          {editing ? (
            <textarea
              className="ws-textarea"
              aria-label="Test case JSON"
              value={draftJson}
              onChange={(e) => setDraftJson(e.target.value)}
            />
          ) : (
            <pre className="ws-card ws-code-preview">{formatEditableJson(selected)}</pre>
          )}
        </aside>
      )}
    </div>
  );
}
