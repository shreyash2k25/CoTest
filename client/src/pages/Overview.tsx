import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../hooks/useAuth";

const FAILING_ROUTES = [
  {
    route: "/checkout/coupon",
    detail: "Expected subtotal $148.00, got $0.00",
    fails: 2,
    action: "Trace",
  },
  {
    route: "/auth/callback",
    detail: "Expected HTTP 403 on tampered state",
    fails: 1,
    action: "Trace",
  },
  {
    route: "/settings/team",
    detail: "Viewer role enabled Invite button",
    fails: 1,
    action: "Screenshot",
  },
];

const BUG_REPORTS = [
  {
    title: "Coupon stacks to $0.00",
    route: "/checkout/coupon",
    severity: "High",
    tone: "ws-high",
  },
  {
    title: "Tampered state returns 200",
    route: "/auth/callback",
    severity: "Critical",
    tone: "ws-fail",
  },
  {
    title: "Viewer can open Invite",
    route: "/settings/team",
    severity: "Medium",
    tone: "ws-acc",
  },
];

export default function Overview() {
  const { user } = useAuth();
  const [status, setStatus] = useState("checking...");

  useEffect(() => {
    api<{ status: string }>("/health")
      .then((d) => setStatus(d.status))
      .catch((e: Error) => setStatus(`unreachable: ${e.message}`));
  }, []);

  const rawName = user?.email?.split("@")[0] ?? "User";
  const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className="ws-dash">
      <main className="ws-main">
        <div>
          <h1>Overview</h1>
          <small className="ws-mono">
            Signed in as {user?.email} ({user?.role}) · API status: {status}
          </small>
        </div>

        <section className="ws-card">
          <div className="ws-row">
            <div>
              <small className="ws-mono ws-warn">JOB #419 · WAITING ON HUMAN REVIEW</small>
              <h2 style={{ margin: "6px 0 12px" }}>
                12 drafted specs need sign-off before Run
              </h2>
              <Link to="/review" className="ws-btn">
                Review 12 Pending →
              </Link>
            </div>
            <div className="ws-job-badge" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <rect x="6" y="8" width="36" height="32" rx="8" stroke="#272b34" strokeWidth="2" />
                <path d="M15 24l6 6 12-12" stroke="#e8c47c" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>

          <div className="ws-steps ws-mono">
            <span style={{ borderColor: "var(--ws-ok)" }}>1. Crawl</span>
            <span style={{ borderColor: "var(--ws-ok)" }}>2. Draft</span>
            <span className="ws-warn" style={{ borderColor: "var(--ws-warn)" }}>
              3. Review
            </span>
            <span>4. Run</span>
            <span>5. Export</span>
          </div>
        </section>

        <div className="ws-two">
          <section className="ws-card">
            <div className="ws-row">
              <h2>Failing Routes</h2>
              <small className="ws-mono ws-fail">4 failures</small>
            </div>

            {FAILING_ROUTES.map((item) => (
              <div className="ws-li" key={item.route}>
                <div className="ws-row">
                  <b>{item.route}</b>
                  <span className="ws-fail">{item.fails} fail</span>
                </div>
                <div className="ws-row">
                  <small className="ws-mono">{item.detail}</small>
                  <Link to="/review" className="ws-link">
                    {item.action} ›
                  </Link>
                </div>
              </div>
            ))}

            <div className="ws-row" style={{ paddingTop: 12 }}>
              <small className="ws-mono">3 routes affected</small>
              <Link to="/review" className="ws-link">
                Inspect traces →
              </Link>
            </div>
          </section>

          <div style={{ display: "grid", gap: 16 }}>
            <section className="ws-card">
              <div className="ws-row">
                <h2>Latest Run</h2>
                <small className="ws-mono">Run #418 · 12m ago</small>
              </div>
              <div
                className="ws-row"
                style={{ justifyContent: "start", gap: 36, marginTop: 10 }}
              >
                <div className="ws-ok">
                  <span className="ws-big">62</span>Passed
                </div>
                <div className="ws-fail">
                  <span className="ws-big">4</span>Failed
                </div>
                <div className="ws-mono">
                  <span className="ws-big">2</span>Skipped
                </div>
              </div>
              <div className="ws-bar">
                <i style={{ flex: 62, background: "var(--ws-ok)" }} />
                <i style={{ flex: 4, background: "var(--ws-fail)" }} />
                <i style={{ flex: 2, background: "var(--ws-mut)" }} />
              </div>
              <small className="ws-mono">1m 42s · Chromium 131 · staging.acme.dev</small>
            </section>

            <section className="ws-card" id="bugs">
              <h2>Bug Reports</h2>
              <small className="ws-mono">12 total · 4 on GitHub · 8 to review</small>
              {BUG_REPORTS.map((report) => (
                <div className="ws-li" key={report.title}>
                  <b>{report.title}</b>
                  <div className="ws-row">
                    <small className="ws-mono">{report.route}</small>
                    <span>
                      <span className={report.tone}>{report.severity}</span>
                      {" · "}
                      <span className="ws-warn">Draft</span>
                    </span>
                  </div>
                </div>
              ))}
            </section>
          </div>
        </div>
      </main>

      <aside className="ws-right">
        <div className="ws-row">
          <b>{displayName}</b>
          <span className="ws-avatar">{initials}</span>
        </div>

        <div className="ws-row">
          <h2>Pass Rate</h2>
          <small className="ws-mono">Last 6 runs</small>
        </div>
        <div className="ws-card">
          <div className="ws-row">
            <small className="ws-mono">Run #418</small>
            <small className="ws-mono ws-acc">91.2%</small>
          </div>
          <svg
            viewBox="0 0 200 70"
            width="100%"
            role="img"
            aria-label="Pass rate trend, runs 413 to 418"
          >
            <polyline
              fill="none"
              stroke="#96a8f8"
              strokeWidth="2"
              points="8,27 45,22 82,34 119,16 156,19 192,23"
            />
          </svg>
          <div className="ws-row ws-mono">
            <span>413</span>
            <span>414</span>
            <span>415</span>
            <span>416</span>
            <span>417</span>
            <span>418</span>
          </div>
        </div>

        <div className="ws-row">
          <h2>Approval Progress</h2>
          <small className="ws-mono">68 / 80</small>
        </div>
        <div className="ws-donut">
          <b>85%</b>
        </div>
        <div className="ws-row">
          <span className="ws-acc">● Rules + LLM</span>
          <small className="ws-mono">40 specs</small>
        </div>
        <div className="ws-row">
          <span className="ws-ok">● Deterministic</span>
          <small className="ws-mono">28 specs</small>
        </div>
        <div className="ws-row">
          <span className="ws-warn">● Needs Review</span>
          <small className="ws-mono">12 specs</small>
        </div>
      </aside>
    </div>
  );
}
