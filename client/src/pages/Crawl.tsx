import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../api/client";
import {
  getCrawl,
  startCrawl,
  type Crawl as CrawlData,
  type CrawledField,
  type Locator,
} from "../api/crawls";
import {
  generateTests,
  listFormTests,
  type GeneratedTestCase,
  type GenerationRun,
} from "../api/tests";

type FormTestsState = {
  loading: boolean;
  generating: "rule" | "llm" | null;
  error: string | null;
  runs: GenerationRun[];
  cases: GeneratedTestCase[];
};

function formatLocator(locator: Locator | null): string {
  if (!locator) return "none";
  switch (locator.by) {
    case "role":
      return `role=${locator.role} "${locator.name}"`;
    case "css":
      return `css: ${locator.value}`;
    default:
      return `${locator.by}: "${locator.value}"`;
  }
}

function confidenceClass(confidence: CrawledField["confidence"]): string {
  if (confidence === "high") return "ws-badge ws-badge-ok";
  if (confidence === "medium") return "ws-badge ws-badge-warn";
  return "ws-badge ws-badge-fail";
}

export default function Crawl() {
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState("");
  const [crawlError, setCrawlError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [crawl, setCrawl] = useState<CrawlData | null>(null);
  const [formTests, setFormTests] = useState<Record<string, FormTestsState>>({});

  // Poll while the crawl is running.
  useEffect(() => {
    if (!crawl || crawl.status !== "running") return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const next = await getCrawl(crawl.id);
        if (!cancelled) setCrawl(next);
      } catch (err) {
        if (!cancelled) {
          setCrawlError(err instanceof ApiError ? err.message : "Failed to fetch crawl status");
        }
      }
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [crawl]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = url.trim();
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        setUrlError("Enter an http:// or https:// URL");
        return;
      }
    } catch {
      setUrlError("Enter a valid http:// or https:// URL");
      return;
    }

    setUrlError("");
    setCrawlError("");
    setSubmitting(true);
    setFormTests({});
    try {
      const started = await startCrawl(trimmed);
      const initial = await getCrawl(started.id);
      setCrawl(initial);
    } catch (err) {
      setCrawlError(err instanceof ApiError ? err.message : "Could not start crawl");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGenerate(formId: string, method: "rule" | "llm") {
    setFormTests((prev) => ({
      ...prev,
      [formId]: {
        loading: false,
        generating: method,
        error: null,
        runs: prev[formId]?.runs ?? [],
        cases: prev[formId]?.cases ?? [],
      },
    }));

    try {
      const gen = await generateTests(formId, method);
      const listed = await listFormTests(formId);
      setFormTests((prev) => ({
        ...prev,
        [formId]: {
          loading: false,
          generating: null,
          error: gen.status === "failed" ? (gen.error ?? "Generation failed") : null,
          runs: listed.runs,
          cases: listed.cases,
        },
      }));
    } catch (err) {
      setFormTests((prev) => ({
        ...prev,
        [formId]: {
          loading: false,
          generating: null,
          error: err instanceof ApiError ? err.message : "Failed to generate tests",
          runs: prev[formId]?.runs ?? [],
          cases: prev[formId]?.cases ?? [],
        },
      }));
    }
  }

  function fillDemoUrl() {
    setUrl(`${window.location.origin}/demo-forms.html`);
    setUrlError("");
    setCrawlError("");
  }

  return (
    <main className="ws-main">
      <div>
        <h1>Crawl &amp; Generate</h1>
        <small className="ws-mono">
          Submit a URL to extract forms and generate rule-based or AI (Groq) Playwright test cases.
        </small>
      </div>

      <section className="ws-card">
        <form className="ws-crawl-form" onSubmit={onSubmit} noValidate>
          <div className="ws-row">
            <label htmlFor="crawl-url" style={{ fontWeight: 600 }}>
              Target URL
            </label>
            <button type="button" className="ws-text-btn ws-mono" onClick={fillDemoUrl}>
              Use demo HTML (/demo-forms.html)
            </button>
          </div>
          <div className="ws-crawl-input-row">
            <input
              id="crawl-url"
              type="url"
              className="ws-input"
              placeholder="https://example.com/login"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={Boolean(urlError)}
            />
            <button type="submit" className="ws-btn" disabled={submitting || crawl?.status === "running"}>
              {submitting ? "Starting…" : crawl?.status === "running" ? "Crawling…" : "Start Crawl"}
            </button>
          </div>
          {urlError && (
            <p className="ws-fail" role="alert" style={{ margin: 0 }}>
              {urlError}
            </p>
          )}
          {crawlError && (
            <p className="ws-fail" role="alert" style={{ margin: 0 }}>
              {crawlError}
            </p>
          )}
        </form>
      </section>

      {crawl && (
        <section className="ws-card" style={{ display: "grid", gap: 16 }}>
          <div className="ws-row">
            <div>
              <h2>Crawl Result</h2>
              <small className="ws-mono">{crawl.startUrl}</small>
            </div>
            <span
              className={
                crawl.status === "done"
                  ? "ws-badge ws-badge-ok"
                  : crawl.status === "failed"
                    ? "ws-badge ws-badge-fail"
                    : "ws-badge ws-badge-warn"
              }
            >
              {crawl.status}
            </span>
          </div>

          {crawl.error && (
            <p className="ws-fail" role="alert" style={{ margin: 0 }}>
              {crawl.error}
            </p>
          )}

          {crawl.status === "done" && crawl.pages.length === 0 && (
            <p className="ws-mono" style={{ margin: 0 }}>
              No pages captured.
            </p>
          )}

          {crawl.pages.map((page) => (
            <div key={page.id} className="ws-page-block">
              <div className="ws-row">
                <b>{page.title || page.url}</b>
                <small className="ws-mono">
                  {page.forms.length} {page.forms.length === 1 ? "form" : "forms"}
                </small>
              </div>

              {page.forms.length === 0 && (
                <p className="ws-mono" style={{ margin: 0 }}>
                  No &lt;form&gt; elements found on this page.
                </p>
              )}

              {page.forms.map((form) => {
                const state = formTests[form.id];
                const isBusy = Boolean(state?.generating);

                return (
                  <div key={form.id} className="ws-form-card">
                    <div className="ws-row">
                      <div>
                        <b>
                          Form #{form.formIndex + 1}
                          {form.domId ? ` (#${form.domId})` : ""}
                        </b>
                        <br />
                        <small className="ws-mono">
                          {(form.method ?? "get").toUpperCase()} {form.action ?? "(same page)"} · {form.fields.length} fields
                        </small>
                      </div>
                      <div className="ws-row" style={{ gap: 8 }}>
                        <button
                          type="button"
                          className="ws-btn ws-btn-secondary"
                          disabled={isBusy}
                          onClick={() => handleGenerate(form.id, "rule")}
                        >
                          {state?.generating === "rule" ? "Generating…" : "Generate Rule-based"}
                        </button>
                        <button
                          type="button"
                          className="ws-btn ws-btn-ai"
                          disabled={isBusy}
                          onClick={() => handleGenerate(form.id, "llm")}
                        >
                          {state?.generating === "llm" ? "Calling Groq…" : "Generate with AI (Groq)"}
                        </button>
                      </div>
                    </div>

                    <details>
                      <summary className="ws-mono" style={{ cursor: "pointer" }}>
                        Extracted fields ({form.fields.length})
                      </summary>
                      <div className="ws-field-list">
                        {form.fields.map((f) => (
                          <div key={f.id} className="ws-field-row">
                            <div>
                              <b>{f.label || f.name || f.placeholder || f.tag}</b>
                              <small className="ws-mono" style={{ marginLeft: 8 }}>
                                {f.type ?? f.tag}
                                {f.required ? " · required" : ""}
                                {f.kind ? ` · ${f.kind}` : ""}
                              </small>
                              <br />
                              <small className="ws-mono">locator: {formatLocator(f.locator)}</small>
                            </div>
                            <span className={confidenceClass(f.confidence)}>
                              {f.confidence ?? "low"} confidence
                            </span>
                          </div>
                        ))}
                      </div>
                    </details>

                    {state?.error && (
                      <p className="ws-fail" role="alert" style={{ margin: 0 }}>
                        {state.error}
                      </p>
                    )}

                    {state && state.runs.length > 0 && (
                      <div className="ws-runs-list">
                        <div className="ws-runs-summary ws-mono">
                          {state.runs.length} {state.runs.length === 1 ? "run" : "runs"} · {state.cases.length} total cases
                        </div>
                        {state.runs.map((run, runIndex) => {
                          const runCases = state.cases.filter((tc) => tc.runId === run.id);
                          const runNumber = state.runs.length - runIndex;
                          const invalidCount = runCases.filter((tc) => !tc.valid).length;
                          return (
                            <details key={run.id} className="ws-run-block" open={runIndex === 0}>
                              <summary className="ws-row" style={{ cursor: "pointer" }}>
                                <span className="ws-row" style={{ gap: 8 }}>
                                  <span className={run.method === "llm" ? "ws-badge ws-badge-ai" : "ws-badge ws-badge-rule"}>
                                    {run.method === "llm" ? "AI · LLM" : "Rule"}
                                  </span>
                                  <b>Run #{runNumber}</b>
                                  <small className="ws-mono">
                                    {runCases.length} {runCases.length === 1 ? "case" : "cases"}
                                    {invalidCount > 0 ? ` · ${invalidCount} invalid` : ""}
                                    {run.model ? ` · ${run.model}` : ""}
                                    {run.durationMs != null ? ` · ${run.durationMs}ms` : ""}
                                  </small>
                                </span>
                                <span className={run.status === "ok" ? "ws-badge ws-badge-ok" : "ws-badge ws-badge-fail"}>
                                  {run.status}
                                </span>
                              </summary>

                              {run.error && (
                                <p className="ws-fail ws-mono" style={{ margin: "8px 0 0" }}>
                                  {run.error}
                                </p>
                              )}

                              {run.skipped.length > 0 && (
                                <p className="ws-warn ws-mono" style={{ margin: "8px 0 0" }}>
                                  Skipped: {run.skipped.join("; ")}
                                </p>
                              )}

                              {runCases.length > 0 && (
                                <div className="ws-cases-list" style={{ marginTop: 10 }}>
                                  {runCases.map((tc) => (
                                    <div key={tc.id} className="ws-case-card">
                                      <div className="ws-row">
                                        <div className="ws-row" style={{ gap: 8 }}>
                                          <span className={tc.source === "llm" ? "ws-badge ws-badge-ai" : "ws-badge ws-badge-rule"}>
                                            {tc.source === "llm" ? "AI · LLM" : "Rule"}
                                          </span>
                                          <span className="ws-badge ws-badge-neutral">{tc.category}</span>
                                          <b>{tc.description}</b>
                                        </div>
                                        <div className="ws-row" style={{ gap: 6 }}>
                                          <span className="ws-badge ws-badge-warn">{tc.status}</span>
                                          <span className={tc.valid ? "ws-badge ws-badge-ok" : "ws-badge ws-badge-fail"}>
                                            {tc.valid ? "Valid" : "Invalid locator"}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="ws-case-steps ws-mono">
                                        {tc.steps.map((s, idx) => (
                                          <div key={`${tc.id}-step-${idx}`}>
                                            {idx + 1}. {s.action}({formatLocator(s.locator)}
                                            {s.input !== undefined ? `, ${JSON.stringify(s.input)}` : ""})
                                          </div>
                                        ))}
                                        <div className="ws-acc">
                                          Expect: {tc.expected.type}
                                          {tc.expected.not ? " (not)" : ""}
                                          {tc.expected.locator ? ` on ${formatLocator(tc.expected.locator)}` : ""}
                                          {tc.expected.value ? ` = ${tc.expected.value}` : ""}
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </details>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
