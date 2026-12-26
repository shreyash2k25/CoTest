import { useState } from "react";
import { Link } from "react-router-dom";
import cotestLogo from "../assets/cotest-logo.jpg";
import { useAuth } from "../hooks/useAuth";
import "./Landing.css";

export default function Landing() {
  const { user } = useAuth();
  const [isDark, setIsDark] = useState(false);

  const appPath = user ? "/overview" : "/login";

  return (
    <div className={isDark ? "ct-landing ct-dark" : "ct-landing"}>
      {/* Top Site Navigation */}
      <header className="ct-header">
        <div className="ct-container ct-header-inner">
          <a href="#pipeline" className="ct-brand">
            <img src={cotestLogo} alt="CoTest logo" className="ct-brand-logo" />
            <span className="ct-brand-name">CoTest</span>
          </a>

          <nav className="ct-nav" aria-label="Primary">
            <a href="#pipeline" className="ct-nav-link">
              Pipeline
            </a>
            <a href="#runner" className="ct-nav-link">
              Review Gate
            </a>
            <a href="#metrics" className="ct-nav-link">
              Playwright
            </a>
            <a href="#runner" className="ct-nav-link">
              GitHub
            </a>
          </nav>

          <div className="ct-header-actions">
            <button
              type="button"
              aria-label="Switch color theme"
              aria-pressed={isDark}
              className="ct-theme-toggle"
              onClick={() => setIsDark((prev) => !prev)}
            >
              <span className="material-symbols-outlined ct-theme-toggle-icon">
                {isDark ? "light_mode" : "dark_mode"}
              </span>
              <span>{isDark ? "Light" : "Dark"}</span>
            </button>
            {user ? (
              <Link to="/overview" className="ct-cta-primary">
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="ct-login-link">
                  Log In
                </Link>
                <Link to="/login" className="ct-cta-primary">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="ct-main">
        {/* Hero: Architectural Hub & Trace Diagram */}
        <section id="pipeline" className="ct-container ct-hero">
          <div className="ct-diagram">
            {/* Subtle Architectural Trace Lines (Desktop) */}
            <svg
              className="ct-trace-svg"
              viewBox="0 0 1152 380"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {/* Top-left trace */}
              <path
                d="M 40 72 L 420 72 L 496 144"
                className="ct-stroke-outline-variant"
                strokeWidth="1.25"
              />
              <path
                d="M 420 72 L 496 144"
                className="ct-stroke-primary"
                strokeWidth="1.5"
              />
              <circle cx="92" cy="72" r="3.5" className="ct-fill-outline" />
              <circle cx="348" cy="72" r="3.5" className="ct-fill-outline" />

              {/* Top-right trace */}
              <path
                d="M 1112 72 L 732 72 L 656 144"
                className="ct-stroke-outline-variant"
                strokeWidth="1.25"
              />
              <path
                d="M 732 72 L 656 144"
                className="ct-stroke-primary"
                strokeWidth="1.5"
              />
              <circle cx="1016" cy="72" r="3.5" className="ct-fill-outline" />
              <circle cx="792" cy="72" r="3.5" className="ct-fill-secondary" />

              {/* Bottom-left trace */}
              <path
                d="M 40 308 L 420 308 L 496 236"
                className="ct-stroke-outline-variant"
                strokeWidth="1.25"
              />
              <path
                d="M 420 308 L 496 236"
                className="ct-stroke-primary"
                strokeWidth="1.5"
              />
              <circle cx="348" cy="308" r="3.5" className="ct-fill-outline" />

              {/* Bottom-right trace */}
              <path
                d="M 1112 308 L 732 308 L 656 236"
                className="ct-stroke-outline-variant"
                strokeWidth="1.25"
              />
              <path
                d="M 732 308 L 656 236"
                className="ct-stroke-primary"
                strokeWidth="1.5"
              />
              <circle cx="792" cy="308" r="3.5" className="ct-fill-outline" />
            </svg>

            {/* Top Trace Schematic Nodes */}
            <div className="ct-nodes-row ct-nodes-top">
              <div className="ct-nodes-group ct-nodes-group-top-left">
                <span className="ct-node">
                  <span className="ct-dot ct-dot-primary" aria-hidden="true" />
                  <span>App Crawl</span>
                  <span className="ct-corner-tr" aria-hidden="true" />
                  <span className="ct-corner-bl" aria-hidden="true" />
                </span>
              </div>
              <div className="ct-nodes-group ct-nodes-group-top-right">
                <span className="ct-node">
                  <span className="ct-dot ct-dot-secondary" aria-hidden="true" />
                  <span>Playwright Spec</span>
                  <span className="ct-corner-tr" aria-hidden="true" />
                  <span className="ct-corner-bl" aria-hidden="true" />
                </span>
              </div>
            </div>

            {/* Center Symmetrical Hub Row */}
            <div className="ct-hub-grid">
              <div className="ct-hub-left">
                <h1 className="ct-pixel-heading">CRAWL. DRAFT.</h1>
              </div>

              <div className="ct-hub-center">
                <div className="ct-hub-frame">
                  <div className="ct-hub-core">
                    <img src={cotestLogo} alt="CoTest central agent hub" className="ct-hub-logo" />
                  </div>
                </div>
              </div>

              <div className="ct-hub-right">
                <p className="ct-pixel-heading">VERIFY.</p>
              </div>
            </div>

            {/* Bottom Trace Schematic Nodes */}
            <div className="ct-nodes-row ct-nodes-bottom">
              <div className="ct-nodes-group ct-nodes-group-bottom-left">
                <span className="ct-node ct-node-muted">
                  <span className="ct-dot ct-dot-outline" aria-hidden="true" />
                  <span>Routes</span>
                </span>
                <span className="ct-node ct-node-muted">
                  <span className="ct-dot ct-dot-outline" aria-hidden="true" />
                  <span>Forms</span>
                </span>
              </div>
              <div className="ct-nodes-group ct-nodes-group-bottom-right">
                <span className="ct-node">
                  <span className="ct-dot ct-dot-primary" aria-hidden="true" />
                  <span>Human Gate</span>
                </span>
                <span className="ct-node ct-node-muted">
                  <span className="ct-dot ct-dot-tertiary" aria-hidden="true" />
                  <span>Run</span>
                </span>
                <span className="ct-node ct-node-muted">
                  <span className="ct-dot ct-dot-outline" aria-hidden="true" />
                  <span>GitHub</span>
                </span>
              </div>
            </div>
          </div>

          {/* Centered Subhead & Primary Action */}
          <div className="ct-hero-sub">
            <p className="ct-hero-copy">
              CoTest crawls your web app, drafts Playwright tests, and gates every run on human sign-off.
            </p>

            <Link to={appPath} className="ct-play-cta">
              <span className="ct-play-badge">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  play_arrow
                </span>
              </span>
              <span>Start Free Run</span>
            </Link>
          </div>
        </section>

        {/* 3-Column Proof & Workflow Strip */}
        <section id="metrics" className="ct-container ct-metrics">
          <div className="ct-metrics-card">
            <div className="ct-metric-item">
              <h3 className="ct-metric-title">Crawl and draft</h3>
              <p className="ct-metric-desc">
                CoTest maps your routes and drafts Playwright tests.
              </p>
            </div>
            <div className="ct-metric-item">
              <h3 className="ct-metric-title">You review</h3>
              <p className="ct-metric-desc">
                Accept, edit or reject each case. Only approved cases run.
              </p>
            </div>
            <div className="ct-metric-item">
              <h3 className="ct-metric-title">Export issues</h3>
              <p className="ct-metric-desc">
                Send reviewed bug reports to GitHub Issues.
              </p>
            </div>
          </div>
        </section>

        {/* Asymmetric Feature Section with Dot-Matrix Visual */}
        <section id="runner" className="ct-container ct-runner">
          <div className="ct-runner-grid">
            <div className="ct-runner-copy">
              <h2 className="ct-runner-heading">
                Meet CoTest Runner
                <span>Deterministic rules paired with LLM edge assertions</span>
              </h2>

              <p className="ct-runner-desc">
                Built to crawl authenticated views, validate form contracts, and isolate real regressions before your team merges.
              </p>

              <div>
                <Link to={appPath} className="ct-secondary-cta">
                  <span className="ct-secondary-badge">
                    <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                      grid_view
                    </span>
                  </span>
                  <span>Explore Pipeline</span>
                </Link>
              </div>
            </div>

            <div className="ct-runner-visual">
              {/* Dot-matrix / Halftone Signal Cloud */}
              <div className="ct-dot-matrix" aria-hidden="true">
                <svg viewBox="0 0 400 300" fill="none">
                  {/* Background sparse grid dots */}
                  <g className="ct-fill-outline-variant">
                    <circle cx="48" cy="44" r="2" />
                    <circle cx="112" cy="36" r="1.5" />
                    <circle cx="188" cy="28" r="2" />
                    <circle cx="292" cy="40" r="1.5" />
                    <circle cx="348" cy="64" r="2" />
                    <circle cx="64" cy="112" r="1.5" />
                    <circle cx="96" cy="240" r="2" />
                    <circle cx="164" cy="268" r="1.5" />
                    <circle cx="364" cy="224" r="2" />
                  </g>
                  {/* Dense cluster silhouette */}
                  <g className="ct-fill-outline">
                    <rect x="204" y="64" width="4" height="4" rx="1" />
                    <rect x="216" y="64" width="4" height="4" rx="1" />
                    <rect x="192" y="76" width="4" height="4" rx="1" />
                    <rect x="204" y="76" width="4" height="4" rx="1" />
                    <rect x="216" y="76" width="4" height="4" rx="1" />
                    <rect x="228" y="76" width="4" height="4" rx="1" />
                    <rect x="180" y="88" width="4" height="4" rx="1" />
                    <rect x="192" y="88" width="4" height="4" rx="1" />
                    <rect x="204" y="88" width="4" height="4" rx="1" />
                    <rect x="216" y="88" width="4" height="4" rx="1" />
                    <rect x="228" y="88" width="4" height="4" rx="1" />
                    <rect x="240" y="88" width="4" height="4" rx="1" />
                    <rect x="168" y="100" width="4" height="4" rx="1" />
                    <rect x="180" y="100" width="4" height="4" rx="1" />
                    <rect x="192" y="100" width="4" height="4" rx="1" />
                    <rect x="216" y="100" width="4" height="4" rx="1" />
                    <rect x="228" y="100" width="4" height="4" rx="1" />
                    <rect x="240" y="100" width="4" height="4" rx="1" />
                    <rect x="252" y="100" width="4" height="4" rx="1" />
                    <rect x="156" y="112" width="4" height="4" rx="1" />
                    <rect x="168" y="112" width="4" height="4" rx="1" />
                    <rect x="180" y="112" width="4" height="4" rx="1" />
                    <rect x="228" y="112" width="4" height="4" rx="1" />
                    <rect x="240" y="112" width="4" height="4" rx="1" />
                    <rect x="252" y="112" width="4" height="4" rx="1" />
                    <rect x="264" y="112" width="4" height="4" rx="1" />
                    <rect x="144" y="124" width="4" height="4" rx="1" />
                    <rect x="156" y="124" width="4" height="4" rx="1" />
                    <rect x="168" y="124" width="4" height="4" rx="1" />
                    <rect x="180" y="124" width="4" height="4" rx="1" />
                    <rect x="240" y="124" width="4" height="4" rx="1" />
                    <rect x="252" y="124" width="4" height="4" rx="1" />
                    <rect x="264" y="124" width="4" height="4" rx="1" />
                    <rect x="276" y="124" width="4" height="4" rx="1" />
                    <rect x="144" y="136" width="4" height="4" rx="1" />
                    <rect x="156" y="136" width="4" height="4" rx="1" />
                    <rect x="168" y="136" width="4" height="4" rx="1" />
                    <rect x="252" y="136" width="4" height="4" rx="1" />
                    <rect x="264" y="136" width="4" height="4" rx="1" />
                    <rect x="276" y="136" width="4" height="4" rx="1" />
                    <rect x="288" y="136" width="4" height="4" rx="1" />
                    <rect x="156" y="148" width="4" height="4" rx="1" />
                    <rect x="168" y="148" width="4" height="4" rx="1" />
                    <rect x="180" y="148" width="4" height="4" rx="1" />
                    <rect x="252" y="148" width="4" height="4" rx="1" />
                    <rect x="264" y="148" width="4" height="4" rx="1" />
                    <rect x="276" y="148" width="4" height="4" rx="1" />
                    <rect x="288" y="148" width="4" height="4" rx="1" />
                    <rect x="300" y="148" width="4" height="4" rx="1" />
                    <rect x="168" y="160" width="4" height="4" rx="1" />
                    <rect x="180" y="160" width="4" height="4" rx="1" />
                    <rect x="192" y="160" width="4" height="4" rx="1" />
                    <rect x="240" y="160" width="4" height="4" rx="1" />
                    <rect x="252" y="160" width="4" height="4" rx="1" />
                    <rect x="264" y="160" width="4" height="4" rx="1" />
                    <rect x="276" y="160" width="4" height="4" rx="1" />
                    <rect x="288" y="160" width="4" height="4" rx="1" />
                    <rect x="180" y="172" width="4" height="4" rx="1" />
                    <rect x="192" y="172" width="4" height="4" rx="1" />
                    <rect x="204" y="172" width="4" height="4" rx="1" />
                    <rect x="228" y="172" width="4" height="4" rx="1" />
                    <rect x="240" y="172" width="4" height="4" rx="1" />
                    <rect x="252" y="172" width="4" height="4" rx="1" />
                    <rect x="264" y="172" width="4" height="4" rx="1" />
                    <rect x="192" y="184" width="4" height="4" rx="1" />
                    <rect x="204" y="184" width="4" height="4" rx="1" />
                    <rect x="216" y="184" width="4" height="4" rx="1" />
                    <rect x="228" y="184" width="4" height="4" rx="1" />
                    <rect x="240" y="184" width="4" height="4" rx="1" />
                    <rect x="204" y="196" width="4" height="4" rx="1" />
                    <rect x="216" y="196" width="4" height="4" rx="1" />
                    <rect x="228" y="196" width="4" height="4" rx="1" />
                    <rect x="216" y="208" width="4" height="4" rx="1" />
                    <rect x="228" y="208" width="4" height="4" rx="1" />
                    {/* Secondary cluster */}
                    <rect x="108" y="156" width="4" height="4" rx="1" />
                    <rect x="120" y="156" width="4" height="4" rx="1" />
                    <rect x="96" y="168" width="4" height="4" rx="1" />
                    <rect x="108" y="168" width="4" height="4" rx="1" />
                    <rect x="120" y="168" width="4" height="4" rx="1" />
                    <rect x="108" y="180" width="4" height="4" rx="1" />
                    <rect x="120" y="180" width="4" height="4" rx="1" />
                  </g>
                  {/* Coral Crimson & Amber active inspection core */}
                  <g className="ct-fill-primary">
                    <rect x="204" y="100" width="4" height="4" rx="1" />
                    <rect x="192" y="112" width="4" height="4" rx="1" />
                    <rect x="204" y="112" width="4" height="4" rx="1" />
                    <rect x="216" y="112" width="4" height="4" rx="1" />
                    <rect x="192" y="124" width="4" height="4" rx="1" />
                    <rect x="204" y="124" width="4" height="4" rx="1" />
                    <rect x="216" y="124" width="4" height="4" rx="1" />
                    <rect x="228" y="124" width="4" height="4" rx="1" />
                    <rect x="180" y="136" width="4" height="4" rx="1" />
                    <rect x="192" y="136" width="4" height="4" rx="1" />
                    <rect x="228" y="136" width="4" height="4" rx="1" />
                    <rect x="240" y="136" width="4" height="4" rx="1" />
                    <rect x="192" y="148" width="4" height="4" rx="1" />
                    <rect x="204" y="148" width="4" height="4" rx="1" />
                    <rect x="216" y="148" width="4" height="4" rx="1" />
                    <rect x="228" y="148" width="4" height="4" rx="1" />
                  </g>
                  <g className="ct-fill-secondary">
                    <rect x="204" y="136" width="4" height="4" rx="1" />
                    <rect x="216" y="136" width="4" height="4" rx="1" />
                    <rect x="204" y="160" width="4" height="4" rx="1" />
                    <rect x="216" y="160" width="4" height="4" rx="1" />
                  </g>
                </svg>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="ct-footer">
        <div className="ct-container ct-footer-inner">
          <span className="ct-footer-copy">CoTest · Human-approved Playwright QA</span>
          <Link to={appPath} className="ct-footer-link">
            {user ? "Dashboard" : "Sign In"}
          </Link>
        </div>
      </footer>
    </div>
  );
}
