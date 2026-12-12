# CoTest Task List

Order = build order. One branch + one PR per task. Commands assumed: `npm test`, `npm run build`, `npm run lint` in `client/` and `server/` (set up in T1).
Sizes: XS 1 file, S 1-2, M 3-5.

---

## Phase 0: Foundation

## T1: Scaffold + CI + health endpoint
**Description:** Create the folder structure from `plan.md`, adopt existing `testCase.ts`, `llm.ts` and `dashboard-mockup.html` in place, add one `GET /api/health` and a client page that calls it, and a CI workflow.
**Acceptance criteria:**
- [ ] Folder tree matches `plan.md`; `.env.example`, `.gitignore` (excludes `.env`, `node_modules`, screenshots) committed; `config/env.ts` fails fast on missing vars
- [ ] `GET /api/health` returns `{ status: "ok" }`; client shows it
- [ ] GitHub Actions runs lint + build + test for both packages on push and PR
**Verification:**
- [ ] `cd server && npm test && npm run build`
- [ ] `cd client && npm run lint && npm run build`
- [ ] Push branch, CI is green on GitHub
**Dependencies:** None
**Files likely touched:** `.github/workflows/ci.yml`, `server/src/app.ts`, `server/src/config/env.ts`, `client/src/App.tsx`, `README.md`
**Scope:** M
**Branch:** `chore/scaffold`

## T2: Database + migration runner + users table
**Description:** Local Postgres via docker-compose, `pg` client, a minimal migration runner that applies `migrations/*.sql` in order and records them, and `001_users.sql`.
**Acceptance criteria:**
- [ ] `docker compose up -d` + `npm run migrate` creates `users(id, email unique, password_hash, role check in ('user','admin'), created_at)`
- [ ] Re-running migrate is a no-op
- [ ] `docs/er-diagram.md` started with the users table
**Verification:**
- [ ] `npm test` (runner test against a test DB or transaction)
- [ ] Manual: `psql` shows the table; second migrate prints "nothing to apply"
**Dependencies:** T1
**Files likely touched:** `docker-compose.yml`, `server/src/db/client.ts`, `server/src/db/migrate.ts`, `server/src/db/migrations/001_users.sql`, `docs/er-diagram.md`
**Scope:** M
**Branch:** `feat/db-migrations`

## T3: Auth API
**Description:** Register, login, logout, `me`. bcrypt hashing, JWT in httpOnly + SameSite cookie, `requireAuth` and `requireRole('admin')` middleware, shared `validate(zodSchema)` middleware and central error handler. Admin seeded from env.
**Acceptance criteria:**
- [ ] Password stored only as a bcrypt hash; wrong password and unknown email return the same 401 message
- [ ] Protected route returns 401 without cookie; admin-only route returns 403 for role `user`
- [ ] Invalid body returns 400 with field errors from Zod, on every auth endpoint
**Verification:**
- [ ] `npm test` (supertest: register, login, me, 401, 403, 400, duplicate email)
- [ ] Manual: DB row shows hash, not plaintext
**Dependencies:** T2
**Files likely touched:** `server/src/modules/auth/{routes,service,schema}.ts`, `server/src/middleware/{auth,validate,error}.ts`, `server/tests/auth.test.ts`
**Scope:** M
**Branch:** `feat/auth-api`

## T4: Login UI + protected routes
**Description:** Login page with client-side validation and error display, auth context from `GET /api/auth/me`, route guard, logout button, role-aware nav (Admin link only for admins).
**Acceptance criteria:**
- [ ] Unauthenticated visit to any page except `/login` redirects to `/login`
- [ ] Bad credentials show an error message; submit button disabled while pending
- [ ] Non-admin never sees the Admin link
**Verification:**
- [ ] `npm run lint && npm run build` in `client/`
- [ ] Manual: log in as user and as admin, refresh keeps session, logout clears it
**Dependencies:** T3
**Files likely touched:** `client/src/pages/Login.tsx`, `client/src/api/client.ts`, `client/src/hooks/useAuth.tsx`, `client/src/App.tsx`
**Scope:** M
**Branch:** `feat/login-ui`

## Checkpoint A: After T1-T4
- [ ] CI green on `main`
- [ ] Log in/out works locally against Postgres
- [ ] README has run instructions a stranger could follow
- [ ] Review with human before proceeding

---

## Phase 1: Crawler

## T5: Crawl one URL, store forms and fields
**Description:** `POST /api/crawls {url}` validates the URL, blocks SSRF targets, loads the page with Playwright, extracts every `<form>` and its fields (tag, type, name, id, label, placeholder, required, minlength, maxlength, min, max, pattern), stores them. Runs in-process; `GET /api/crawls/:id` returns status + pages/forms/fields. Depth 0 only.
**Acceptance criteria:**
- [ ] Fixture page with 2 forms returns 2 forms with all fields and attributes populated
- [ ] URLs with non-http(s) scheme, `localhost`, private/loopback/link-local IPs (checked after DNS resolution) are rejected with 400
- [ ] Endpoints require auth; queries parameterised
**Verification:**
- [ ] `npm test` (fixture served from a local static server in the test)
- [ ] Manual: crawl the KTM Bites login page and compare fields to what you see
**Dependencies:** T3
**Files likely touched:** `migrations/002_crawl.sql`, `modules/crawler/{routes,service,extract,schema}.ts`, `tests/fixtures/forms.html`, `tests/crawler.test.ts`
**Scope:** M
**Branch:** `feat/crawler-single-page`

## T6: Depth-limited same-origin crawl
**Description:** Follow same-origin links breadth-first with a visited set, `maxDepth` (default 2) and `maxPages` (default 20) caps, normalised URLs (strip fragments).
**Acceptance criteria:**
- [ ] Fixture site with a cycle (A→B→A) terminates; each page stored once
- [ ] Cross-origin links are never visited
- [ ] `maxDepth` and `maxPages` are enforced and validated server-side (upper bounds)
**Verification:**
- [ ] `npm test` (3-page fixture site)
- [ ] Manual: crawl your demo site, page count matches expectation
**Dependencies:** T5
**Files likely touched:** `modules/crawler/crawl.ts`, `tests/fixtures/site/*.html`, `tests/crawl.test.ts`
**Scope:** S
**Branch:** `feat/crawler-depth`

## T7: Field classification fallback chain
**Description:** One pure function `classifyField(field)` returning `{kind, locator, confidence}`: type attribute → semantic locator (label/role/placeholder) → name/id keywords → placeholder → `low` confidence. Stored per field.
**Acceptance criteria:**
- [ ] Table-driven test covers email, password, text, number, select, checkbox, radio, and an unlabeled input (→ `low`)
- [ ] Locator output is a Playwright-usable descriptor (e.g. `{by:'label', value:'Email'}`), CSS/XPath only as last resort
- [ ] Misclassification is allowed; nothing is silently dropped
**Verification:**
- [ ] `npm test`
**Dependencies:** T5
**Files likely touched:** `modules/crawler/classify.ts`, `tests/classify.test.ts`
**Scope:** S
**Branch:** `feat/field-classification`

## T8: Crawl UI
**Description:** Crawl page: URL input (client validation), start button, status polling, collapsible list of pages → forms → fields with confidence badges.
**Acceptance criteria:**
- [ ] Start crawl, see status change running → done, see forms/fields
- [ ] Server error (e.g. blocked URL) shown as a readable message, not a crash
- [ ] Low-confidence fields visibly flagged
**Verification:**
- [ ] `npm run lint && npm run build`
- [ ] Manual: crawl fixture site and a real one
**Dependencies:** T6, T7
**Files likely touched:** `client/src/pages/Crawl.tsx`, `client/src/api/crawls.ts`, `client/src/components/StatusBadge.tsx`
**Scope:** S
**Branch:** `feat/crawl-ui`

## Checkpoint B: After T5-T8
- [ ] CI green; crawl a real site from the UI and see sensible forms
- [ ] ER diagram updated for pages/forms/fields
- [ ] Review with human before proceeding

---

## Phase 2: Generation

## T9: Rule-based generator + test-case contract + validity
**Description:** Finalise `schemas/testCase.ts` (id, source, description, locator, action, input, expected). `generateRuleBased(form)` emits simple attribute-rule cases: required empty, type mismatch, below minlength, above maxlength, valid input. One `isValid(testCase, form)` checks every referenced field exists in the crawled DOM map. Stored in `generation_runs` + `test_cases` with `source='rule'`, `valid`.
**Acceptance criteria:**
- [ ] Form with required email + password(min 8) yields expected cases (golden test)
- [ ] A case referencing a nonexistent field is stored with `valid=false`
- [ ] `POST /api/forms/:id/generate {method:'rule'}` works without any LLM key set
**Verification:**
- [ ] `npm test`
**Dependencies:** T7
**Files likely touched:** `schemas/testCase.ts`, `migrations/003_generation.sql`, `modules/generation/rule/generate.ts`, `modules/generation/validity.ts`, `tests/rule.test.ts`
**Scope:** M
**Branch:** `feat/rule-generator`

## T10: LLM provider (Groq) + chain-of-thought generation per form
**Description:** `LlmProvider` interface, Groq implementation using the official key from env, one fixed chain-of-thought prompt, one call per form, response parsed and Zod-validated against the test-case schema, stored with `source='llm'` and the same `isValid`. No prompt-strategy comparison.
**Acceptance criteria:**
- [ ] Provider is mockable; tests run with a fake provider returning good JSON, bad JSON, and an invented field
- [ ] Bad JSON stores zero cases and a failed run with the error; invented field stores `valid=false`
- [ ] Missing key returns a clear 503, rule-based path unaffected
**Verification:**
- [ ] `npm test` (fake provider)
- [ ] Manual: one real Groq call on one form; record model name and prompt in `docs/adr/`
**Dependencies:** T9
**Files likely touched:** `providers/llm.ts`, `modules/generation/llm/{generate,prompt}.ts`, `tests/llm.test.ts`
**Scope:** M
**Branch:** `feat/llm-generation`

## T11: Generated test list API + UI
**Description:** List test cases per form with source (purple badge for AI), validity, status `pending`. Generate buttons for rule and LLM.
**Acceptance criteria:**
- [ ] Both generators triggerable from UI; results listed with source and validity
- [ ] Re-generating creates a new run; old runs are kept (needed for repeat-run metrics)
**Verification:**
- [ ] `npm run build` both packages; manual run on a crawled form
**Dependencies:** T10, T8
**Files likely touched:** `client/src/pages/Generate.tsx`, `client/src/api/tests.ts`, `modules/generation/routes.ts`
**Scope:** S
**Branch:** `feat/generation-ui`

## Checkpoint C: After T9-T11
- [ ] Both generators store schema-valid cases for the same form
- [ ] Validity rate (metric A) computable by one SQL query
- [ ] Review with human before proceeding

---

## Phase 3: Review

## T12: Review queue (accept / edit / reject) with timing
**Description:** Queue of `pending` cases. Accept, reject, or edit (JSON fields editable, re-validated against schema) then accept. Records `status` (`accepted_unchanged`, `accepted_edited`, `rejected`), `reviewed_at`, and `review_ms` (time from item shown to decision).
**Acceptance criteria:**
- [ ] Status transitions enforced server-side (cannot execute a non-approved case; cannot re-review silently)
- [ ] Edited case failing schema validation is rejected with field errors
- [ ] `review_ms` stored for every decision
**Verification:**
- [ ] `npm test` (status transitions, edit validation)
- [ ] Manual: review 5 cases, check DB rows
**Dependencies:** T11
**Files likely touched:** `migrations/004_review.sql`, `modules/review/{routes,service,schema}.ts`, `client/src/pages/ReviewQueue.tsx`, `tests/review.test.ts`
**Scope:** M
**Branch:** `feat/review-queue`

---

## Phase 4: Execution

## T13: Executor (approved cases only)
**Description:** One generic executor interprets the JSON contract: actions `fill, click, select, check, uncheck`; assertions `validation_error, redirect, visible, hidden, enabled, disabled`. Stores per-case result: `pass | fail | error`, where `error` = pipeline failure (locator not found, timeout), kept distinct from `fail` (assertion mismatch) for metric C.
**Acceptance criteria:**
- [ ] Only `accepted_*` cases run; others are ignored
- [ ] Fixture form with a known-broken validation produces `fail`; a case with a bad locator produces `error`, not `fail`
- [ ] Per-case timeout; one case crashing does not abort the run
**Verification:**
- [ ] `npm test` (fixture pages with passing, failing, and missing-locator cases)
**Dependencies:** T12
**Files likely touched:** `migrations/005_execution.sql`, `modules/execution/{run,assertions,routes}.ts`, `tests/executor.test.ts`
**Scope:** M
**Branch:** `feat/executor`

## T14: Execution UI + failure screenshots
**Description:** Run button, results table, screenshot captured on `fail`/`error` saved to disk with path in DB, served via authenticated endpoint.
**Acceptance criteria:**
- [ ] Results show pass/fail/error with colour language (green/red/amber)
- [ ] Screenshot visible for failures; path traversal impossible on the serving endpoint
**Verification:**
- [ ] `npm run build`; manual run on fixture and KTM Bites
**Dependencies:** T13
**Files likely touched:** `client/src/pages/Execution.tsx`, `modules/execution/screenshots.ts`
**Scope:** S
**Branch:** `feat/execution-ui`

## Checkpoint D: v0 works end to end
- [ ] Crawl → rule-based generate → review → execute → see results, with no LLM key configured
- [ ] CI green, README demo steps work from a clean clone
- [ ] Review with human before proceeding

---

## Phase 5: Reporting

## T15: Draft bug report from failure + edit
**Description:** Template-based draft (title, steps from the test case, expected vs actual, screenshot link) from a `fail` result; user edits and marks reviewed. LLM-written drafts are a later option, not v0.
**Acceptance criteria:**
- [ ] Only `fail` results (not `error`) can produce a bug report
- [ ] Draft editable; `reviewed` flag set only by the user
**Verification:**
- [ ] `npm test` (draft content from a known failure)
**Dependencies:** T14
**Files likely touched:** `migrations/006_reports.sql`, `modules/reporting/{draft,routes}.ts`, `client/src/pages/Reports.tsx`
**Scope:** M
**Branch:** `feat/bug-reports`

## T16: GitHub Issues export
**Description:** Export reviewed reports to GitHub Issues via REST API using a token and target repo from env. Store the issue URL on the report.
**Acceptance criteria:**
- [ ] Unreviewed reports cannot be exported (server-enforced)
- [ ] Token never returned to the client or logged; failure shows a readable error and keeps the report
**Verification:**
- [ ] `npm test` (GitHub call mocked)
- [ ] Manual: export one real issue to a scratch repo
**Dependencies:** T15
**Files likely touched:** `modules/reporting/github.ts`, `tests/github.test.ts`
**Scope:** S
**Branch:** `feat/github-export`

---

## Phase 6: Admin, evaluation, deploy

## T17: Admin: LLM config + run history
**Description:** Admin-only page: choose provider/model, see generation and execution run history. Shows role-based authorization is real.
**Acceptance criteria:**
- [ ] `user` role gets 403 on every admin endpoint and no Admin nav
- [ ] Config change affects the next generation run
**Verification:**
- [ ] `npm test` (403 for user, 200 for admin)
**Dependencies:** T10, T14
**Files likely touched:** `modules/admin/*`, `client/src/pages/Admin.tsx`
**Scope:** M
**Branch:** `feat/admin`

## T18: Metrics A–D logging + CSV export
**Description:** `manual_baseline` table (manual_creation_time, per form/test). Log `ai_generation_time` and `human_review_time` (from `review_ms`). One SQL view per metric A–D with the definitions from the handoff, per generation method. Admin CSV export for pandas.
**Acceptance criteria:**
- [ ] Metric definitions written in `docs/metrics.md` and implemented exactly as written, before any evaluation run
- [ ] CSV has one row per test case with method, field type, validity, status, edge category, timings
- [ ] Metric C counts `error` separately from `fail`
**Verification:**
- [ ] `npm test` (seeded rows, expected A/B/C/D values)
**Dependencies:** T12, T13
**Files likely touched:** `migrations/007_metrics.sql`, `modules/admin/export.ts`, `docs/metrics.md`, `tests/metrics.test.ts`
**Scope:** M
**Branch:** `feat/metrics-export`

## T19: Deploy + CI/CD
**Description:** Frontend on Vercel, backend (Docker, Playwright base image) on Render/Railway, hosted Postgres, auto-deploy from `main`, secrets in platform env vars.
**Acceptance criteria:**
- [ ] Public URL; login works; a crawl of a small site completes in production
- [ ] Build triggers automatically on push to `main`
- [ ] No secrets in repo history (`git log -p` grep for keys)
**Verification:**
- [ ] Manual: full pipeline on the deployed URL
**Dependencies:** T14 (start a spike right after Checkpoint B to de-risk Playwright hosting)
**Files likely touched:** `server/Dockerfile`, `.github/workflows/deploy.yml`, `README.md`
**Scope:** M
**Branch:** `chore/deploy`

## Checkpoint E: Evaluation-ready
- [ ] All acceptance criteria met; metrics export works
- [ ] Deployed and reachable; README, ER diagram, metrics doc current
- [ ] Decision tree work (`analysis/`) can start from the CSV
