# CoTest: Project Context (handoff file)

Last updated: 5 Dec 2026. Use this as the source of truth when continuing in a new chat or Project.

## Who / where
- Student: Shreyash K.C. (goes by Yash), group L6CG7, module 6CS007 Project and Professionalism, Herald College Kathmandu / University of Wolverhampton.
- Supervisor: Mr. Nishant Bhurtel (also acts as client). Reader: Mrs. Nerisha Shrestha.
- Proposal submitted 02-10-26 and approved ("green light").
- Style preferences: direct, honest assessments; no fluff; push back on imprecise claims. Casual tone is fine.

## Project in one paragraph
CoTest crawls a web application, generates functional test cases (rule-based baseline + LLM enhancement), forces a human review step (accept / edit / reject), executes only approved cases with Playwright, drafts bug reports from failures, and exports reviewed reports to GitHub Issues. The research contribution is measuring how much human correction AI-generated tests need and how much effort the hybrid approach saves versus fully manual testing. A decision tree gives a quantified trust estimate (requested by the supervisor).

## Title
CoTest : Bridging Manual and Automated Testing: A Human-Reviewed AI Approach to Functional Test Automation

## Academic question (single question; the earlier second question was dropped)
Can a human-reviewed, AI-assisted approach to functional test case generation reduce the manual effort required for software quality assurance while maintaining accuracy comparable to fully manual testing?

## Key decisions (latest)
- Prompt-strategy comparison (zero-shot / few-shot / chain-of-thought) is DROPPED, cleared with supervisor. Use ONE fixed prompting strategy (chain-of-thought, chosen because it supports cross-field reasoning; cite Yang et al. 2024 for "prompting matters"). Do not re-add a strategy comparison.
- Rule-based baseline generator is kept (non-AI floor). Supervisor said keep it lightweight (simple attribute rules: type, required, min/max length), not a full engine. The system must still run end-to-end without the LLM ("not a wrapper" requirement). Confirm exact scope with supervisor if unsure.
- Research mode (not "real-world product"): a low accuracy result is still a valid finding.
- Single reviewer (Yash) for the effort study so timing data stays valid. No concurrent multi-user claim. Public URL + login credentials shared with others is sufficient for the deployment requirement.
- Roles: User (tester) and Admin. Admin = LLM/provider config + view evaluation run history, enough to show role-based authorization. No user-monitoring dashboard.
- Added: basic UI-state checks (element visible/hidden, enabled/disabled) alongside functional assertions. Explicitly NOT full visual regression testing.
- "Out of scope" was rewritten as "Future Scope" in the proposal: native mobile, real-time/map/gesture apps, performance/load testing, reduced-supervision review, multi-user concurrent use by a QA team, complex multi-role permission systems.

## Evaluation metrics (proposed; define precisely before logging data)
- A Generation validity = valid tests / generated tests (valid = references a field that exists in the crawled DOM map).
- B Human acceptance = accepted unchanged / generated.
- C Execution success = correctly executed / approved. Define "correctly executed" as pipeline reliability (no locator-not-found/timeout), separate from bug-finding. "Approved" includes edited-then-accepted cases.
- D Human-effort reduction = (manual time - AI-assisted time) / manual time x 100. Log manual_creation_time, ai_generation_time, human_review_time. Use matched but different forms for manual vs AI-assisted, alternate order, same checklist depth, minutes per test case.
- Compute A/B/C per generation method (rule-based vs LLM). Repeat runs (3 to 5) before reporting percentages. Report as single-reviewer case study.
- Validation: KTM Bites (real app, 96 manual test cases across 13 modules, real defects) plus a custom demo site with seeded bugs (planned) for recall. Generalisation check on 1 to 2 other sites the student owns or has permission to test.
- Decision tree (scikit-learn): leading plan is label = accepted unchanged vs not; features = generation_method, field_type, validity, edge_coverage (NOT review time/edited output = leakage). Confirm label with supervisor. Watch class imbalance; limit tree depth; hold-out test set.

## Architecture
Six subsystems: Web Crawler, Rule-Based Generator, LLM-Assisted Generation Module, Human Review Interface, Test Execution Engine, Reporting and Export Module.
- Crawler: plain Playwright (no Crawlee). Depth-limited, same-origin, visited-set. Stores pages / forms / fields in the database.
- Field identification fallback: type attribute -> Playwright semantic locators (getByLabel/getByRole/getByPlaceholder) -> name/id keywords -> placeholder -> low-confidence flag (generic tests or ask for human context). XPath/CSS only as precise fallback. Misclassification is expected and is measured by validity rate.
- Test case contract: structured JSON (id, source, description, locator, action, input, expected). One generic executor interprets it. Action vocabulary: fill, click, select, check, uncheck; assertions: validation_error, redirect, visible, hidden, enabled, disabled. See `server/src/schemas/testCase.ts`.
- LLM providers behind a swappable interface (`server/src/providers/llm.ts`): Groq (Llama 3.3 70B, free tier, text only) as default; Gemini 2.5 Flash when a screenshot is supplied. Generate per form (not per field) to save quota and enable cross-field reasoning. Use official provider keys only. Do not use repos that pool or rotate other people's keys.
- Data: PostgreSQL (client-server DB; SQLite acceptable only for quick local dev). Tables planned: pages, forms, fields, generation_runs, test_case_scores, manual_baseline, execution_results; plus users/roles. Hash passwords, keep secrets in env vars, parameterised queries/ORM. Screenshots on disk or storage bucket, path in DB. Analysis: export via pandas read_sql to CSV.
- Stack: React + TypeScript (Vite), Node.js + Express + TypeScript, Playwright, PostgreSQL, Python (pandas, scikit-learn), GitHub Actions CI/CD, Vercel (frontend) + Render/Railway (backend).
- UI: dashboard mockup exists (`dashboard-mockup.html`): Overview pipeline strip, Review Queue, Execution, Reports and Export. Colour language: purple AI-generated, amber pending, green/red pass/fail.

## Department requirements to satisfy (Herald FYP rubric)
At least 5 subsystems; one focused academic question; Git history from the start with frequent, descriptive Conventional Commits and feature branches; deployed public URL with automated build on every push; auth and authorization enforced on API and frontend; server-side validation on EVERY endpoint; injection-safe queries; passwords hashed; documented ER diagram; modular frontend with client-side validation and graceful error handling; consistent responsive UI with hover/focus/disabled states; secrets out of the repo; OWASP Top 10 / ASVS and Twelve-Factor as reference standards.

## Timeline
Gantt in proposal: 5 Oct 2026 to 6 Jun 2027 (36 weeks). Sprint 2 crawler (weeks 5 to 9), CI/CD set-up weeks 7 to 12, Sprint 3 rule-based + LLM (weeks 9 to 14), Sprint 4 review UI + auth (weeks 14 to 18), Sprint 5 execution + reporting (weeks 18 to 22), Sprint 6 evaluation (weeks 22 to 26), Sprint 7 buffer/deploy/report, Sprint 8 viva prep. As of 5 Dec 2026 it is week 9, so the crawler should be nearly done: start now.

## Proposal file status (docs/proposal/CoTest_Proposal.docx)
Done in the latest copy: Future Scope section, UI-state check in Should-have and in the Execution Engine description, single-question framing in Section 2, legitimate references with working links (Mathews & Nagappan 2024, Myers et al. 2011, Quinlan 1986, Tasarsu et al. 2026, Yang et al. 2024, plus Katalon/mabl/testRigor sites).
Still to fix in the document (it still contains the old three-strategy wording):
- Aims paragraph, Justification of the Artefact ("run with three prompting strategies"), LLM module bullet ("zero-shot, few-shot and chain-of-thought"), Yang et al. paragraph, Quinlan paragraph ("prompting strategy or field type"), decision tree paragraph ("prompting-strategy study"), Methodology ("prompt engineering comparison"), Month 6 table row and Gantt figure ("Prompting-Strategy Comparison", "LLM Integration (3 Prompting Strategies)"), existing-systems text about comparing prompting strategies, and the Introduction mention of prompting strategy.
- Database inconsistency: Artefact says SQLite, Resources says PostgreSQL ("Postgreysql" typo). Pick PostgreSQL.
- Typos: "during the last semester , with which I am familiar from." (broken sentence in Methodology), "overall success rate ." (stray space), O6 and O7 are intentional (real app vs demo app) but share duplicated wording.
- Decision tree Must-have says "predicting the overall success rate": align with the label decision above.

## Defense slides (CoTest.pptx, Slidesgo template)
The uploaded deck has FABRICATED pilot results (10 sites, 480 tests, 65%/45% acceptance, 12 vs 5.8 min, 88% pass, 76% CV accuracy, 2 reviewers). None of that exists yet. Rewrite slides 6 to 11 as planned methodology, not results; reviewer count is 1. Keep the Slidesgo credit text (lives in the slide layout). The rewrite was started but not saved. Defense: 5 to 10 minutes; emphasise USP (measured trust and effort, non-AI baseline, human-in-the-loop), artefact, decision tree and why, tech and why, difference from Katalon/mabl/testRigor/QA Capture/Lighthouse, and be ready to name the exact models/APIs used.

## Pitch lines
- One-liner: it bridges slow-but-trusted manual test writing and fast-but-unverified full automation by keeping the human as the checkpoint, and measures what that costs and saves.
- Wrapper objection: crawler, field classification, rule-based generation, execution, review and export all work without the LLM; the contribution is the measurement, not the API call.
- Competitors (Katalon, mabl, testRigor, KaneAI, Testsigma): feature-rich, but vendor material found does not publish human-correction data or a non-AI baseline comparison. Phrase as "I found no published measurements", not "none exist". QA Capture is a screenshot/session logger for manual testers; Lighthouse audits page quality (speed/accessibility/SEO), not functional behaviour.
- Honest scope: works best on form-based transactional sites; accuracy will drop on badly labelled sites and that gap is itself a finding.
