# Implementation Plan: CoTest (v0 → evaluation-ready)

Source spec: `CoTest_PROJECT_CONTEXT.md` (handoff file, 5 Dec 2026)
Task detail and checkboxes: `tasks/todo.md`

## Overview

Build CoTest as vertical slices, in pipeline order: crawl → generate → review → execute → report/export, with auth and CI from day one. Each task is one feature branch, one PR, Conventional Commits, and leaves `main` deployable. v0 is the smallest version that runs the full pipeline end to end on one form-based site without the LLM; the LLM, admin config, GitHub export and metrics layer on top.

## Architecture decisions (ponytail: smallest thing that works)

| Decision | Choice | Why / what was skipped |
|---|---|---|
| Repo layout | One repo, two independent packages: `client/`, `server/` (+ `analysis/` for Python) | No npm workspaces or Turborepo; root scripts only. |
| DB access | `pg` + plain `.sql` migration files + a ~30-line runner | No ORM. Parameterised queries satisfy the injection requirement. `shortcut:` add an ORM only if queries sprawl. |
| Validation | Zod on every endpoint via one `validate()` middleware | Department rule: server-side validation on EVERY endpoint. Also reused for the test-case JSON contract. |
| Auth | bcrypt + JWT in httpOnly cookie, roles `user` / `admin`, `requireRole()` middleware | No OAuth, no refresh tokens, no password reset. |
| Crawl/execute jobs | Run in-process, status column + client polling | No Redis/BullMQ. `shortcut:` single-reviewer case study, upgrade if concurrency is ever needed. |
| LLM | `LlmProvider` interface, Groq only in v0 | Gemini/screenshot path deferred until a task needs it. |
| Frontend | React + Vite + TS + React Router + `fetch` wrapper, plain CSS | No UI kit, no Redux, no React Query. Port colour language from `dashboard-mockup.html`. |
| Tests | Vitest (both packages) + supertest (API) + local HTML fixtures for crawler/executor | Crawler tests never hit the internet. |
| Local DB | `docker-compose.yml` with Postgres | Fallback if Docker is unavailable: free hosted Postgres (Neon/Supabase). |

## Folder structure (the long-run base)

```
cotest/
├── .github/workflows/ci.yml        # lint + build + test on every push/PR
├── .env.example                    # every env var, no secrets
├── .gitignore
├── docker-compose.yml              # local Postgres
├── README.md
├── package.json                    # root scripts only (dev, test, build)
├── client/
│   ├── index.html
│   └── src/
│       ├── api/                    # fetch wrapper + one file per module
│       ├── components/             # shared UI (Button, Table, StatusBadge)
│       ├── pages/                  # Login, Overview, Crawl, ReviewQueue, Execution, Reports, Admin
│       ├── hooks/
│       ├── types/
│       └── main.tsx
├── server/
│   ├── src/
│   │   ├── index.ts                # boot only
│   │   ├── app.ts                  # express app, routes mounted (testable without listen)
│   │   ├── config/env.ts           # zod-parsed env, fails fast
│   │   ├── db/
│   │   │   ├── client.ts
│   │   │   ├── migrate.ts
│   │   │   └── migrations/         # 001_users.sql, 002_crawl.sql, ...
│   │   ├── middleware/             # auth.ts, validate.ts, error.ts
│   │   ├── modules/                # one folder per subsystem, each: routes.ts / service.ts / schema.ts
│   │   │   ├── auth/
│   │   │   ├── crawler/            # subsystem 1
│   │   │   ├── generation/         # subsystems 2 + 3 (rule-based/, llm/)
│   │   │   ├── review/             # subsystem 4
│   │   │   ├── execution/          # subsystem 5
│   │   │   ├── reporting/          # subsystem 6
│   │   │   └── admin/
│   │   ├── providers/llm.ts        # swappable provider interface
│   │   └── schemas/testCase.ts     # test-case JSON contract (shared source of truth)
│   └── tests/
│       └── fixtures/               # static HTML pages used by crawler/executor tests
├── analysis/                       # Python: export CSV, decision tree (Sprint 6)
├── docs/
│   ├── proposal/
│   ├── er-diagram.md               # updated whenever a migration lands
│   └── adr/                        # short decision records
└── tasks/                          # plan.md, todo.md
```

Rule: a subsystem's code lives only in its `modules/<name>/`. Cross-module calls go through that module's `service.ts`, never into its routes or SQL.

**Already exists on your machine** (per the handoff): `server/src/schemas/testCase.ts`, `server/src/providers/llm.ts`, `dashboard-mockup.html`. T1 adopts them in place instead of recreating them.

## Git workflow

- `main` always green and deployable; branch protection requiring CI.
- Branch per task: `feat/crawler-single-page`, `chore/scaffold`. One PR per task, squash-merge, Conventional Commit title (`feat(crawler): extract forms from a single page`).
- Commit at least per acceptance-criteria group, not one dump at the end. The department rubric grades history.

## Task index (order = build order; detail in `tasks/todo.md`)

### Phase 0: Foundation
- [x] T1 Scaffold + CI + health endpoint
- [x] T2 Database + migration runner + users table
- [x] T3 Auth API (register/login/logout/me, roles)
- [x] T4 Login UI + protected routes
### Checkpoint A: log in on a CI-green app

### Phase 1: Crawler
- [x] T5 Crawl one URL → forms/fields stored (depth 0, SSRF guard)
- [ ] T6 Depth-limited same-origin crawl (deferred)
- [x] T7 Field classification fallback chain
- [ ] T8 Crawl UI (deferred; will be built with T11 as one frontend slice)
### Checkpoint B: crawl a real site from the UI

### Phase 2: Generation
- [x] T9 Rule-based generator + test-case contract + validity flag
- [ ] T10 LLM provider (Groq) + chain-of-thought per-form generation
- [ ] T11 Generated test list API + UI
### Checkpoint C: both generators produce stored, schema-valid cases

### Phase 3: Review
- [ ] T12 Review queue (accept / edit / reject) with timing

### Phase 4: Execution
- [ ] T13 Executor (Playwright, approved cases only)
- [ ] T14 Execution UI + failure screenshots
### Checkpoint D: v0 pipeline works end to end with no LLM

### Phase 5: Reporting
- [ ] T15 Draft bug report from failure + edit
- [ ] T16 GitHub Issues export

### Phase 6: Admin, evaluation, deploy
- [ ] T17 Admin: LLM config + run history
- [ ] T18 Metrics A–D logging + CSV export
- [ ] T19 Deploy + CI/CD
### Checkpoint E: evaluation-ready

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Schedule: it is week 9 and the crawler (due weeks 5–9) is not started; CI/CD was due weeks 7–12 | High | T1 puts CI in the first PR. Auth is front-loaded as 3 small tasks (≈2–3 days) because retrofitting auth + validation across every endpoint later costs more. If behind after Checkpoint B, drop T17 (admin config UI) to env-only and keep it for the end. |
| SSRF: the crawl endpoint fetches user-supplied URLs (OWASP Top 10) | High | T5 rejects non-http(s) and private/loopback/link-local IPs after DNS resolution; also required for the "secure by design" marks. |
| Playwright on free hosting (browser binary size, RAM, cold starts) | High | Prove it in T19 early with the Playwright Docker base image; do not leave deployment to the last sprint. I do not have enough specific data on current free-tier RAM limits to say whether Chromium fits; test it. |
| LLM output fails schema (bad JSON, invented fields) | Med | Zod-validate every response; invalid cases are stored with `valid=false`. That is metric A, not an error to hide. |
| Groq free-tier rate limits | Med | One call per form; retry with backoff; cap forms per run. |
| Tests reference fields not in DOM map (validity) | Med | Validity check lives in one function (T9) used by both generators. |
| Metric definitions drift after data exists | High | Define A–D as SQL in T18 before any evaluation run; do not change afterwards. |

## Open questions (need your answer before T1)

1. What is actually in the repo today? Run `git log --oneline | head` and `ls`; I only know about three files from the handoff.
2. Docker available on your machine? If not, T2 uses Neon/Supabase instead.
3. Node version and package manager (assuming Node 20+, npm)?
4. GitHub repo URL and visibility (private is fine; add supervisor as collaborator for the Git-history check).
5. Is the rule-based generator scope (type, required, min/max length only) confirmed with the supervisor? The plan assumes yes.
